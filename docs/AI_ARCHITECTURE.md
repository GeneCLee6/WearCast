# How the AI assistant works

A walkthrough of the assistant in WearCast, written to be read start to finish. It covers what
happens on one request, which techniques are used, and - just as importantly - which well-known
techniques are deliberately **not** used and why.

Nothing here is theory: every file mentioned exists in the repository.

---

## 1. One request, end to end

You type "What should I wear in Melbourne tomorrow?" and press send. This is everything that
happens.

```
  Browser                          Our server (/api/chat)                    Anthropic
     |                                      |                                    |
 1.  | question + saved cities ------------>|                                    |
     |                                      | 2. system prompt + tools + msgs -->|
     |                                      |                                    |
     |                                      | 3. <-- "call get_forecast(...)"    |
     |                                      |                                    |
     |                                      | 4. runs the tool locally           |
     |                                      |    (fetches the real forecast)     |
     |                                      |                                    |
     |                                      | 5. tool result -------------------> |
     |                                      |                                    |
     |                                      | 6. <-- "Wear a light jacket..."    |
 7.  | <----------------- answer text       |                                    |
```

The single most important thing to understand: **the model never runs code and never touches the
network.** At step 3 it does not fetch anything - it replies with a structured request saying "I
would like you to call this function with these arguments". Our code decides whether and how to run
it. That is what makes the assistant's reach reviewable: everything it can reach is the list in
`api/_chatTools.ts`, and nothing else.

### The files involved

| Step | File | What it does |
|---|---|---|
| 1 | `src/presentation/components/ChatPanel.tsx` | The input box and transcript. No logic. |
| 1 | `src/application/stores/useChatStore.ts` | Holds the conversation, calls the Domain interface. |
| 1 | `src/data/adapters/ServerChatAdapter.ts` | POSTs to `/api/chat`. Knows nothing about models. |
| 2-6 | `api/_chatProxy.ts` | The loop, the system prompt, and every abuse guard. |
| 4 | `api/_chatTools.ts` | The tool definitions and what happens when one is called. |

---

## 2. Tools (also called function calling)

A tool is a function you describe to the model in JSON Schema. From `api/_chatTools.ts`:

```ts
{
  name: 'get_forecast',
  description: 'Get the weather forecast for one of the user\'s saved cities...',
  input_schema: {
    type: 'object',
    properties: {
      cityId: { type: 'string', description: 'The id of a saved city...' },
      days:   { type: 'integer', description: 'How many days, 1 to 10. Defaults to 7.' },
    },
    required: ['cityId'],
  },
}
```

The `description` fields are the model's only documentation. They are prompt engineering, not
comments - vague wording there produces wrong tool calls just as surely as a bug would.

When the model wants one, the response comes back with `stop_reason: 'tool_use'` and a block
containing the tool name and arguments. Your code runs it, then sends the answer back as a
`tool_result` block. Two rules that are easy to get wrong:

- **Every `tool_use` must be answered.** Leaving one unanswered is a protocol error.
- **All results go back in one user message.** Splitting them across messages teaches the model to
  stop making parallel calls. It is not an error - it just quietly gets slower and worse.

Both are asserted in `tests/api/chatProxy.test.ts`.

---

## 3. Agents

"Agent" sounds mystical. It is the loop in `api/_chatProxy.ts`:

```ts
for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
  const response = await client.messages.create({ model, system, tools, messages })

  if (response.stop_reason !== 'tool_use') return response   // done
  messages.push({ role: 'assistant', content: response.content })
  messages.push({ role: 'user', content: await runTools(response) })
}
```

That is the whole thing. Three tiers are worth distinguishing:

| Tier | Who decides the next step | WearCast |
|---|---|---|
| Single call | Nobody - one question, one answer | Not enough: answers would be invented |
| Workflow | Your code, in a fixed sequence | Would work, but can't handle "compare these two cities" |
| **Agent** | The model, per turn | **What this uses** |

The loop is bounded at `MAX_TOOL_ROUNDS = 3`. An unbounded agent loop is an unbounded bill.

---

## 4. Memory and context

**The API is stateless.** It stores nothing between requests and has no concept of a session. A
conversation exists only because the client resends it every time.

So "memory" here is a decision, in two places:

- `useChatStore` keeps the transcript in the browser.
- `ServerChatAdapter` sends the last `HISTORY_LIMIT = 12` turns.

Everything sent is re-read - and re-billed - on every turn. A long conversation is not free.

Three techniques exist for when that becomes a problem. None is needed at this size, but they are
worth knowing:

| Technique | What it does | When you need it |
|---|---|---|
| **Prompt caching** | Marks a stable prefix as cacheable; repeats cost ~10% | System prompt and tool definitions are identical every turn - the first thing to add if this gets chatty |
| **Context editing** | Clears old tool results from the history | Long agent runs where old tool output is dead weight |
| **Compaction** | The server summarises earlier turns automatically | Conversations approaching the context window |

Caching has a catch worth remembering: it is a **prefix** match. The order is `tools` → `system` →
`messages`, and any byte change invalidates everything after it. Putting a timestamp in your system
prompt silently disables it.

---

## 5. RAG and vector databases - and why they are not here

You will see RAG recommended for almost any "AI over your data" problem. It is genuinely the wrong
choice for this one, and understanding why is more useful than using it anyway.

### What RAG actually is

```
documents → split into chunks → embed each chunk as a vector → store in a vector database
                                                                        ↓
question → embed the question → find the nearest chunks → paste into the prompt → answer
```

A vector is a list of a few hundred to a few thousand numbers representing meaning. Two texts about
similar things end up close together, so "nearest" means "most semantically similar". The concepts
worth knowing:

- **Embedding dimensions** - the length of that list.
- **Cosine similarity** - the usual distance measure; the angle between vectors, not their length.
- **ANN indexes** (HNSW and friends) - comparing against every vector is too slow at scale, so the
  search is approximate.
- **Chunk size and overlap** - too large and retrieval is imprecise, too small and context is lost;
  chunks usually overlap so a sentence is not cut in half.
- **Hybrid search** - vector similarity combined with keyword search (BM25), which in practice beats
  either alone.
- **Vector stores** - from an in-memory array for a few hundred items, to `pgvector` (a Postgres
  extension, the pragmatic default), to Qdrant or Pinecone.

### Why not here

**RAG solves "my corpus is too big for the context window."** WearCast does not have that problem.
One city's forecast is a few kilobytes. Every saved city together is still a rounding error against
a context window measured in the hundreds of thousands of tokens. There is nothing to retrieve
*from*.

**Worse, retrieval is the wrong shape for this data.** "Which day next week is coldest" is
arithmetic over structured numbers, not a similarity search. Semantic search would return chunks
that *look* relevant, the model would compare partial data, and it would be confidently wrong. A
tool returning exact JSON cannot fail that way.

### Where RAG would earn its place

If WearCast grew a genuine text corpus - clothing and fabric guidance, say ("merino wool keeps
insulating when damp; cotton does not") - then the outfit advice could cite *why*, and that is a
real retrieval problem: many passages, semantic matching, no arithmetic. The design for it already
follows this codebase's conventions: a `KnowledgeRetriever` interface in Domain, an in-memory
implementation in Data, and a `pgvector` one later if it outgrows that - the same DIP swap the
weather providers use.

That would be the right time to build it, and it would sit *alongside* the tools, not replace them.

---

## 6. Grounding: why the assistant cannot invent weather

Grounding means every factual claim traces back to real data. Three things enforce it:

1. **The system prompt is explicit**: never state a temperature, chance of rain or condition without
   calling a tool first; if a tool fails, say so rather than guessing.
2. **The tools return exact JSON**, not prose. There is nothing to misread.
3. **The outfit advice comes from the app's own rules.** `get_outfit_advice` calls
   `generateOutfitSuggestion` - the identical Domain use case the interface renders. The assistant
   and the "What to wear" card cannot disagree, because they are the same function.

That third point is the design's best feature and the reason `tsconfig.node.json` includes
`src/domain`: the Domain layer is framework-free and has no I/O, which is exactly what makes it
usable from both the browser and the server.

You can see it working: ask "do I need an umbrella today?" with the app open, and the wording in the
answer matches the advice card beside it.

---

## 7. Cost and abuse protection

A public endpoint that costs money per request is an abuse target. Exhausting a free weather tier
stops a service; an unprotected LLM endpoint bills real money until somebody notices.

Five layers, in order of how much they actually protect:

| # | Layer | Where | Stops |
|---|---|---|---|
| 1 | **Anthropic workspace spend limit** | The Anthropic console, not this code | Everything, ultimately. Not optional. |
| 2 | Global daily request budget | `_chatProxy.ts` | Sustained abuse across all visitors |
| 3 | Per-IP rate limit | `_chatProxy.ts` | One visitor monopolising it |
| 4 | Origin check | `_chatProxy.ts` | Casual scripted abuse |
| 5 | `max_tokens` cap | `_chatProxy.ts` | One request becoming expensive |

**A known limitation, stated plainly:** layers 2 and 3 keep their counters in module scope, which
means per serverless *instance*, not globally. A burst spread across many cold starts can exceed the
nominal limit. Making them exact needs shared state - Upstash Redis is the usual answer on Vercel -
and that is the next thing to add. Layer 1 is what makes the worst case bounded regardless, which is
why it is listed first and why it is not optional.

Layer 4 is worth being honest about too: an `Origin` header can be forged. It stops someone curling
the endpoint from a script, not someone determined. That is why it is the outermost guard rather
than the only one.

---

## 8. Why the key lives on the server

Identical reasoning to the weather key (`ARCHITECTURE.md` section 5), with more at stake.

Vite compiles every `VITE_`-prefixed variable into the client bundle, where anyone can read it from
DevTools. `ANTHROPIC_API_KEY` has no prefix, is read only in `api/_chatProxy.ts`, and never appears
in a response body.

The browser talks only to `/api/chat` on our own origin. It does not know which model is used, what
the tools are, or what the system prompt says - which is also why swapping vendors is a server-side
change that touches nothing else.

---

## 9. What is deliberately not built yet

- **Streaming.** Replies arrive whole rather than word by word. Streaming through a tool loop is
  considerably more involved, and `writeApiResult` is built for one-shot JSON - it would need a
  sibling writer for SSE. Worth adding once the basics are proven.
- **Conversation persistence.** The transcript lives in memory and is gone on reload. Saving it is
  easy; deciding what that means for privacy is the part worth thinking about first.
- **Shared-state rate limiting.** See section 7.
- **A knowledge corpus and retrieval.** See section 5.

---

## 10. If you want to read the code

In this order:

1. `api/_chatTools.ts` - what the assistant can do, and what happens when it does it.
2. `api/_chatProxy.ts` - the loop and the guards. This is the heart of it.
3. `src/application/stores/useChatStore.ts` - how the conversation is held.
4. `tests/api/chatProxy.test.ts` - the tests double as executable documentation of the protocol
   rules in section 2.
