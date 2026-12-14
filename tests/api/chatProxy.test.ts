import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleChatProxy } from '../../api/_chatProxy';
import { runTool } from '../../api/_chatTools';

/**
 * Tests for the AI assistant endpoint.
 *
 * Two things here are worth real coverage:
 *
 * - **The abuse layers.** This endpoint costs money per request, so a regression that quietly
 *   disables a guard is a regression that quietly costs money. Each layer is asserted separately.
 * - **The tool loop.** It is the part of the design that is easy to get subtly wrong: tool results
 *   must all come back in one message, the assistant's own turn has to be echoed verbatim, and the
 *   loop must terminate.
 *
 * The Anthropic client is injected, so none of this makes a network call or needs an API key - the
 * same dependency-inversion trick the weather proxy uses for fetch.
 */

const ENV = { ANTHROPIC_API_KEY: 'test-key', WEATHER_API_KEY: 'weather-key' };

const CITIES = [
  { id: '-37.81,144.96', nameEn: 'Melbourne', countryEn: 'Australia', latitude: -37.8136, longitude: 144.9631 },
];

function request(body: unknown, headers: Record<string, string> = {}) {
  return { body, headers };
}

function askMelbourne() {
  return { messages: [{ role: 'user', text: 'What should I wear?' }], cities: CITIES, activeCityId: null };
}

/** A fake Anthropic client whose `messages.create` returns the queued responses in order. */
function fakeClient(responses: unknown[]) {
  const calls: unknown[] = [];
  const create = vi.fn(async (params: unknown) => {
    calls.push(params);
    return responses.shift() ?? { stop_reason: 'end_turn', content: [{ type: 'text', text: 'done' }] };
  });
  return { client: { messages: { create } } as never, calls, create };
}

function textReply(text: string) {
  return { stop_reason: 'end_turn', content: [{ type: 'text', text }] };
}

function toolRequest(name: string, input: Record<string, unknown>, id = 'tool-1') {
  return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input }] };
}

describe('handleChatProxy - cost and abuse protection', () => {
  it('refuses to run at all without a configured key', async () => {
    const result = await handleChatProxy(request(askMelbourne()), {});
    expect(result.status).toBe(503);
    expect((result.body as { code: string }).code).toBe('not_configured');
  });

  it('rejects a request from another origin', async () => {
    // Cheapest layer: stops a script curling the endpoint. It cannot stop a forged header, which is
    // why it is the outermost guard and not the only one.
    const { client } = fakeClient([textReply('hi')]);
    const result = await handleChatProxy(
      request(askMelbourne(), { origin: 'https://evil.example.com', host: 'wearcast.example.com' }),
      ENV,
      () => client,
    );

    expect(result.status).toBe(403);
    expect((result.body as { code: string }).code).toBe('forbidden_origin');
  });

  it('allows a request from our own origin', async () => {
    const { client } = fakeClient([textReply('hi')]);
    const result = await handleChatProxy(
      request(askMelbourne(), { origin: 'https://wearcast.example.com', host: 'wearcast.example.com' }),
      ENV,
      () => client,
    );

    expect(result.status).toBe(200);
  });

  it('allows a missing Origin header', async () => {
    // Same-origin navigations and some browsers omit it. Rejecting those would break the app for
    // real users while inconveniencing nobody.
    const { client } = fakeClient([textReply('hi')]);
    const result = await handleChatProxy(request(askMelbourne()), ENV, () => client);
    expect(result.status).toBe(200);
  });

  it('rate limits one caller without affecting another', async () => {
    const { client } = fakeClient(Array.from({ length: 40 }, () => textReply('hi')));
    const ask = (ip: string) =>
      handleChatProxy(request(askMelbourne(), { 'x-forwarded-for': ip }), ENV, () => client);

    let lastStatus = 200;
    for (let i = 0; i < 20; i += 1) {
      lastStatus = (await ask('203.0.113.1')).status;
    }
    expect(lastStatus).toBe(429);

    // A different visitor is unaffected
    expect((await ask('203.0.113.2')).status).toBe(200);
  });

  it('rejects an empty conversation before spending anything', async () => {
    const { client, create } = fakeClient([textReply('hi')]);
    const result = await handleChatProxy(request({ messages: [], cities: CITIES }), ENV, () => client);

    expect(result.status).toBe(400);
    // The important half: no upstream call was made, so nothing was billed
    expect(create).not.toHaveBeenCalled();
  });

  it('caps max_tokens on every request', async () => {
    // Bounds the cost of a single reply, whatever the prompt asks for.
    const { client, calls } = fakeClient([textReply('hi')]);
    await handleChatProxy(request(askMelbourne(), { 'x-forwarded-for': '203.0.113.9' }), ENV, () => client);

    expect((calls[0] as { max_tokens: number }).max_tokens).toBeLessThanOrEqual(2000);
  });
});

describe('handleChatProxy - the tool loop', () => {
  // These tests are about the loop, not the weather. A tool call here would otherwise hit the real
  // forecast API, which made them slow and flaky in CI. A failing fetch still exercises the loop:
  // the tool reports an error result and the model is called again.
  beforeEach(() => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('network is disabled in this test');
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the reply directly when no tool is needed', async () => {
    const { client, create } = fakeClient([textReply('Melbourne is cold today.')]);
    const result = await handleChatProxy(
      request(askMelbourne(), { 'x-forwarded-for': '198.51.100.1' }),
      ENV,
      () => client,
    );

    expect(result.status).toBe(200);
    expect((result.body as { reply: string }).reply).toBe('Melbourne is cold today.');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('runs a requested tool and feeds the result back in a single user message', async () => {
    // All tool results must arrive in one message. Splitting them teaches the model to stop making
    // parallel calls, which is a silent quality regression rather than an error.
    const { client, calls } = fakeClient([
      toolRequest('get_forecast', { cityId: CITIES[0].id, days: 2 }),
      textReply('It will be mild.'),
    ]);

    const result = await handleChatProxy(
      request(askMelbourne(), { 'x-forwarded-for': '198.51.100.2' }),
      ENV,
      () => client,
    );

    expect(result.status).toBe(200);
    expect((result.body as { reply: string }).reply).toBe('It will be mild.');

    const secondCall = calls[1] as { messages: { role: string; content: unknown }[] };
    const lastMessage = secondCall.messages[secondCall.messages.length - 1];
    expect(lastMessage.role).toBe('user');
    expect(Array.isArray(lastMessage.content)).toBe(true);
    expect((lastMessage.content as { type: string }[]).every((block) => block.type === 'tool_result')).toBe(true);

    // The assistant's own turn is echoed back unchanged, or the tool results have nothing to pair with
    const assistantTurn = secondCall.messages[secondCall.messages.length - 2];
    expect(assistantTurn.role).toBe('assistant');
  });

  it('stops instead of looping forever when the model keeps asking for tools', async () => {
    const { client } = fakeClient(
      Array.from({ length: 10 }, () => toolRequest('get_forecast', { cityId: CITIES[0].id })),
    );

    const result = await handleChatProxy(
      request(askMelbourne(), { 'x-forwarded-for': '198.51.100.3' }),
      ENV,
      () => client,
    );

    expect(result.status).toBe(502);
    expect((result.body as { code: string }).code).toBe('tool_loop_exhausted');
  });

  it('translates an upstream failure into a message safe to show a user', async () => {
    const create = vi.fn(async () => {
      throw new Error('connect ECONNREFUSED 1.2.3.4:443');
    });
    const client = { messages: { create } } as never;

    const result = await handleChatProxy(
      request(askMelbourne(), { 'x-forwarded-for': '198.51.100.4' }),
      ENV,
      () => client,
    );

    expect(result.status).toBe(502);
    // The raw error must not leak: it can carry hosts, keys or request detail
    expect(JSON.stringify(result.body)).not.toContain('ECONNREFUSED');
  });
});

describe('runTool', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('tells the model which cities exist rather than failing silently on an unknown id', async () => {
    const result = await runTool('get_forecast', { cityId: 'nope' }, CITIES, ENV);

    expect(result.isError).toBe(true);
    expect(result.content).toContain(CITIES[0].id);
  });

  it('returns outfit advice from the app\'s own rules, with reason codes', async () => {
    // This is what keeps the assistant and the interface consistent: the advice is not written by
    // the model, it is the output of the same Domain use case the UI renders.
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        utc_offset_seconds: 36000,
        current: { time: '2026-09-11T09:00', temperature_2m: 6, relative_humidity_2m: 90, is_day: 1 },
        daily: {
          time: ['2026-09-11'],
          weather_code: [3],
          temperature_2m_max: [8],
          temperature_2m_min: [4],
          precipitation_probability_max: [10],
          uv_index_max: [1],
          relative_humidity_2m_mean: [90],
          wind_speed_10m_max: [2],
        },
      }),
    }));

    const result = await runTool('get_outfit_advice', { cityId: CITIES[0].id }, CITIES, ENV);
    const payload = JSON.parse(result.content) as { advice: { text: string; reason: string }[] };

    expect(result.isError).toBe(false);
    // 6 C is below the very-cold threshold, so that rule must be present
    expect(payload.advice.map((item) => item.reason)).toContain('very-cold');
  });

  it('reports an unknown tool name rather than throwing', async () => {
    const result = await runTool('delete_everything', { cityId: CITIES[0].id }, CITIES, ENV);
    expect(result.isError).toBe(true);
  });
});
