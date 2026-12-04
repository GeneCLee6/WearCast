import Anthropic from '@anthropic-ai/sdk'
import { jsonError, type ApiResult, type ServerEnv } from './_serverless.js'
import { runTool, TOOL_DEFINITIONS, type ToolCity } from './_chatTools.js'

/**
 * /api/chat - the AI assistant's server side.
 *
 * ---- The shape of one request ----
 *
 *   browser                    this function                     Anthropic
 *      |  question + cities  ->      |                                |
 *      |                             |  messages + tool definitions -> |
 *      |                             |  <- "call get_forecast(...)"    |
 *      |                             |  runs the tool locally          |
 *      |                             |  tool result ----------------> |
 *      |                             |  <- the answer                  |
 *      |  <- answer text             |                                |
 *
 * The loop below is that middle section. It is written out rather than delegated to the SDK's tool
 * runner so every step is visible: this is the part worth understanding, and hiding it behind a
 * helper would defeat the purpose.
 *
 * ---- Why the key lives here ----
 *
 * Identical reasoning to the weather key (ARCHITECTURE.md section 5), with higher stakes. Exhausting
 * a free weather tier stops the service; an exposed LLM key bills real money until someone notices.
 * ANTHROPIC_API_KEY has no VITE_ prefix, is read only in this file, and never appears in a response.
 *
 * ---- Cost protection ----
 *
 * A public endpoint that costs money per request is an abuse target. The layers here are, in order
 * of how much they actually protect:
 *
 *   1. Anthropic workspace spend limit  - set in the console, outside this code. The real backstop.
 *   2. Global daily budget (below)      - stops the endpoint once the day's allowance is spent.
 *   3. Per-IP rate limit (below)        - stops one visitor monopolising it.
 *   4. Origin check (below)             - rejects requests that did not come from our own page.
 *   5. max_tokens cap (below)           - bounds the cost of any single reply.
 *
 * Layers 2 and 3 keep their counters in module scope, which means they are per serverless instance
 * rather than global. That is a real limitation and is stated plainly rather than glossed over: a
 * burst spread across many cold starts can exceed the nominal limit. Making them exact needs a
 * shared store (Upstash Redis or similar) and is the obvious next step - see docs/AI_ARCHITECTURE.md.
 * Layer 1 is what makes the worst case bounded regardless, which is why it is not optional.
 */

/** Anthropic model id. Exact string - never append a date suffix. */
const MODEL = 'claude-opus-5'

/**
 * Ceiling on one reply. The assistant answers in a few sentences, so this is generous; its job is to
 * stop a crafted prompt turning one request into a very expensive one.
 */
const MAX_TOKENS = 1200

/**
 * How many times the model may call tools before we stop.
 *
 * Two rounds covers everything the app asks for - "compare Melbourne and Hsinchu" is two forecast
 * calls in a single round, and a follow-up round is enough for anything conditional. The cap exists
 * so a confused model cannot loop indefinitely at our expense.
 */
const MAX_TOOL_ROUNDS = 3

/** Per-IP allowance, per window. */
const RATE_LIMIT_REQUESTS = 12
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000

/**
 * Daily ceiling on requests across everyone.
 *
 * Chosen from cost rather than traffic: at roughly two cents a turn, 150 requests is about US$3 a
 * day worst case, which is a number a personal project can absorb if something goes wrong.
 */
const DAILY_REQUEST_BUDGET = 150

interface RateEntry {
  count: number
  resetAt: number
}

const rateLimits = new Map<string, RateEntry>()
let dailyCount = 0
let dailyResetAt = 0

function checkRateLimit(ip: string, now: number): boolean {
  const entry = rateLimits.get(ip)
  if (!entry || now > entry.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return true
  }
  if (entry.count >= RATE_LIMIT_REQUESTS) return false
  entry.count += 1
  return true
}

function checkDailyBudget(now: number): boolean {
  if (now > dailyResetAt) {
    dailyCount = 0
    dailyResetAt = now + 24 * 60 * 60 * 1000
  }
  if (dailyCount >= DAILY_REQUEST_BUDGET) return false
  dailyCount += 1
  return true
}

/**
 * The assistant's instructions.
 *
 * Two rules matter most and are stated first: never invent weather, and keep answers short. Both are
 * about trust - a weather assistant that guesses is worse than no assistant, and a wall of text is
 * not what someone glancing at a forecast wants.
 */
function buildSystemPrompt(cities: ToolCity[], activeCityId: string | null): string {
  const cityLines = cities
    .map((city) => `- id "${city.id}": ${city.nameEn}, ${city.countryEn}`)
    .join('\n')

  return [
    'You are the assistant inside WearCast, a weather app that turns forecasts into advice about what to wear.',
    '',
    'Rules:',
    '- Never state a temperature, chance of rain, or condition without first calling a tool to get it.',
    '  If a tool fails, say so plainly. Do not guess, and do not fall back on general knowledge.',
    '- Keep answers to three sentences or fewer unless the user asks for detail. Lead with the answer.',
    '- Say which city and which day you are describing, so the user can tell you understood them.',
    '- Temperatures are Celsius. The user may switch the display to Fahrenheit, but you always speak in Celsius unless asked otherwise.',
    '- For questions about what to wear, call get_outfit_advice so your answer matches what the app itself shows.',
    '- If the user asks about a city that is not saved, say which cities you can see rather than inventing one.',
    '',
    "The user's saved cities:",
    cityLines || '- (none)',
    activeCityId ? `\nThey are currently looking at the city with id "${activeCityId}".` : '',
  ].join('\n')
}

interface ChatRequestBody {
  messages?: { role?: string; text?: string }[]
  cities?: ToolCity[]
  activeCityId?: string | null
}

/** Extract the caller's IP from the headers a platform proxy sets. */
function clientIp(headers: Record<string, string | string[] | undefined>): string {
  const forwarded = headers['x-forwarded-for']
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded
  return value?.split(',')[0]?.trim() || 'unknown'
}

/**
 * Reject requests that did not come from our own page.
 *
 * This is the cheapest layer and stops casual abuse - someone curling the endpoint from a script.
 * It does not stop a determined attacker, who can forge the header, which is why it is the outermost
 * layer rather than the only one.
 *
 * A missing Origin is allowed: same-origin navigations and some browsers omit it, and rejecting
 * those would break the app for real users to inconvenience nobody.
 */
function isAllowedOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export interface ChatProxyRequest {
  body: unknown
  headers: Record<string, string | string[] | undefined>
}

/**
 * Handle one chat request.
 *
 * `createClient` is injectable so tests can drive the tool loop without a network call or an API
 * key - the same dependency-inversion trick the weather proxy uses for fetch.
 */
export async function handleChatProxy(
  request: ChatProxyRequest,
  env: ServerEnv,
  createClient: (apiKey: string) => Anthropic = (apiKey) => new Anthropic({ apiKey }),
): Promise<ApiResult> {
  const apiKey = (env.ANTHROPIC_API_KEY ?? '').trim()
  if (!apiKey) {
    return jsonError(
      503,
      'not_configured',
      'The assistant is not configured on this server. Set ANTHROPIC_API_KEY and redeploy.',
    )
  }

  const headers = request.headers
  const origin = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin
  const host = Array.isArray(headers.host) ? headers.host[0] : headers.host
  if (!isAllowedOrigin(origin, host)) {
    return jsonError(403, 'forbidden_origin', 'This endpoint only serves the WearCast app.')
  }

  const now = Date.now()
  if (!checkDailyBudget(now)) {
    return jsonError(
      429,
      'daily_budget_spent',
      "The assistant has reached today's usage limit. It will be available again tomorrow.",
    )
  }
  if (!checkRateLimit(clientIp(headers), now)) {
    return jsonError(429, 'rate_limited', 'Too many questions in a short time. Please try again in a little while.')
  }

  const body = (request.body ?? {}) as ChatRequestBody
  const cities = Array.isArray(body.cities) ? body.cities : []
  const incoming = Array.isArray(body.messages) ? body.messages : []
  if (incoming.length === 0) {
    return jsonError(400, 'empty_conversation', 'Ask a question first.')
  }

  // Only the fields the model needs; anything else the client sent is ignored rather than forwarded
  const messages: Anthropic.MessageParam[] = incoming
    .filter((message) => typeof message.text === 'string' && message.text.trim() !== '')
    .map((message) => ({
      role: message.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: (message.text ?? '').slice(0, 2000),
    }))

  const client = createClient(apiKey)
  const system = buildSystemPrompt(cities, body.activeCityId ?? null)

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system,
        tools: TOOL_DEFINITIONS as unknown as Anthropic.Tool[],
        messages,
        // The task is "read this JSON and answer in three sentences". Low effort keeps latency inside
        // the serverless timeout and cost down, without touching the model's ability to do it.
        output_config: { effort: 'low' },
      })

      // The model is done as soon as it stops asking for tools
      if (response.stop_reason !== 'tool_use') {
        const text = response.content
          .filter((block): block is Anthropic.TextBlock => block.type === 'text')
          .map((block) => block.text)
          .join('')
          .trim()

        return {
          status: 200,
          body: { reply: text || 'I could not find an answer to that.' },
          cacheControl: 'no-store',
        }
      }

      // Echo the assistant's turn back verbatim. The tool_use blocks are part of the conversation the
      // model expects to see next time; dropping them breaks the pairing with our tool results.
      messages.push({ role: 'assistant', content: response.content })

      const toolUses = response.content.filter(
        (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
      )

      // Every tool_use must be answered, and all results go back in ONE user message. Splitting them
      // across messages teaches the model to stop making parallel calls.
      const results: Anthropic.ToolResultBlockParam[] = []
      for (const toolUse of toolUses) {
        const outcome = await runTool(
          toolUse.name,
          (toolUse.input ?? {}) as Record<string, unknown>,
          cities,
          env,
        )
        results.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: outcome.content,
          is_error: outcome.isError,
        })
      }

      messages.push({ role: 'user', content: results })
    }

    // Ran out of rounds. Better to say so than to return the model's half-finished thought.
    return jsonError(
      502,
      'tool_loop_exhausted',
      'The assistant could not finish that question. Try asking it more directly.',
    )
  } catch (error) {
    // Never forward the raw error: an SDK error can carry request details
    if (error instanceof Anthropic.RateLimitError) {
      return jsonError(429, 'upstream_rate_limited', 'The assistant is busy right now. Please try again shortly.')
    }
    if (error instanceof Anthropic.AuthenticationError) {
      return jsonError(502, 'upstream_auth_failed', 'The assistant credentials are invalid.')
    }
    return jsonError(502, 'upstream_error', 'The assistant could not answer that. Please try again.')
  }
}
