import { createJsonBodyEndpoint } from './_serverless.ts'
import { handleChatProxy } from './_chatProxy.ts'

/**
 * /api/chat - the AI assistant endpoint.
 *
 * As with api/weather.ts, this file is deliberately one line of logic: the HTTP concerns live in
 * _serverless.ts and the assistant's logic in _chatProxy.ts (SRP). POST only, because a request
 * carries a conversation and must never be cached or bookmarked.
 */
export default createJsonBodyEndpoint(handleChatProxy, ['POST'])
