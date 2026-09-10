/**
 * ChatMessage: one turn in the assistant conversation.
 *
 * This is a Domain type, so it describes the conversation in the app's own terms and imports no LLM
 * SDK. An adapter translates between this and whatever shape a vendor happens to use, exactly as
 * WeatherForecast sits between the app and a weather vendor.
 */
export interface ChatMessage {
  /** Who produced this turn. Tool traffic never appears here - see the note below. */
  role: 'user' | 'assistant';
  text: string;
  /** When the turn was created (epoch ms), used for ordering and for the transcript */
  at: number;
}

/**
 * Why tool calls are not part of ChatMessage
 * -----------------------------------------
 * A model answering "what should I wear in Melbourne tomorrow?" will typically call a tool, read the
 * result, and only then write its reply. That exchange is real conversation state for the *model*,
 * but it is not something a person said, and the UI never renders it.
 *
 * Keeping it out of this type means the Domain describes the human-visible conversation, and the
 * adapter owns the vendor-specific bookkeeping of tool_use and tool_result blocks. If a later
 * feature wants to show "the assistant looked up Melbourne's forecast", that becomes a deliberate
 * addition here rather than something that leaked in by accident.
 */

/**
 * Everything the assistant is allowed to know about the user's app state.
 *
 * The model does not get free rein over the store. It gets this, plus the tools declared in
 * AnswerWeatherQuestion - which is what makes the assistant's reach reviewable in one place.
 */
export interface ChatContext {
  /** The saved cities, so the model can resolve "Melbourne" or "my second city" to a real id */
  cities: { id: string; nameEn: string; countryEn: string }[];
  /** The city currently on screen, if any, so "here" and "this city" have a referent */
  activeCityId: string | null;
}
