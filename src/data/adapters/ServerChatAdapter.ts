import type { ChatContext, ChatMessage } from '../../domain/entities/ChatMessage';
import type { ChatCompletionClient } from '../../domain/interfaces/ChatCompletionClient';

/**
 * ServerChatAdapter: the browser-side half of the assistant.
 *
 * It implements the Domain's ChatCompletionClient by calling our own /api/chat, exactly as the
 * weather adapters call /api/weather. The LLM key, the model choice, the tool definitions and the
 * tool loop all live on the server; this file knows none of them.
 *
 * That is the whole point of the split. Swapping Claude for another vendor, changing the model, or
 * rewriting how tools work is a server-side change - nothing here, in the Domain, or in the UI moves.
 */

interface ChatApiResponse {
  reply?: string;
  code?: string;
  message?: string;
}

/**
 * How much conversation to send.
 *
 * The API is stateless: it remembers nothing between requests, so "memory" is simply how much
 * history the client chooses to resend. Every message sent is billed again on every turn, so this is
 * a direct cost lever as well as a context one. Twelve turns is enough for a follow-up like "what
 * about tomorrow?" to make sense, without carrying an entire session forever.
 */
const HISTORY_LIMIT = 12;

export function createServerChatAdapter(): ChatCompletionClient {
  return {
    async ask(messages: ChatMessage[], context: ChatContext): Promise<string> {
      let response: Response;
      try {
        response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            messages: messages.slice(-HISTORY_LIMIT).map((message) => ({
              role: message.role,
              text: message.text,
            })),
            cities: context.cities,
            activeCityId: context.activeCityId,
          }),
        });
      } catch {
        throw new Error('Could not reach the assistant. Check your connection and try again.');
      }

      const body = (await response.json().catch(() => ({}))) as ChatApiResponse;

      if (!response.ok) {
        // The server already phrases its errors for a reader, so they pass straight through
        throw new Error(body.message ?? 'The assistant could not answer that.');
      }

      return body.reply ?? '';
    },
  };
}
