import type { ChatContext, ChatMessage } from '../entities/ChatMessage';

/**
 * ChatCompletionClient: the abstraction for "ask a language model a question and get an answer".
 *
 * This sits in exactly the same place as WeatherApiClient: a Domain-declared contract, implemented
 * in the Data layer, so no Domain or Presentation file ever imports an LLM SDK (DIP, RULES.md 1.5).
 * Swapping vendors means adding an adapter, not editing a use case (OCP).
 *
 * It is a separate interface from WeatherApiClient rather than a method on it (ISP, RULES.md 1.4) -
 * a weather adapter has no business implementing chat, and vice versa.
 */
export interface ChatCompletionClient {
  /**
   * Answer the latest question in `messages`, given what the app knows in `context`.
   *
   * Returns the assistant's reply text. Any failure - no key configured, rate limited, network down
   * - is thrown as an Error carrying a message safe to show the user, matching how the weather
   * adapters behave. The caller decides how to degrade.
   */
  ask(messages: ChatMessage[], context: ChatContext): Promise<string>;
}
