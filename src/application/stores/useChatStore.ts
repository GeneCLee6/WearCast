import { create } from 'zustand';
import type { ChatMessage } from '../../domain/entities/ChatMessage';
import { createServerChatAdapter } from '../../data/adapters/ServerChatAdapter';
import { useFavoriteCitiesStore } from './useFavoriteCitiesStore';

/**
 * useChatStore: the assistant's conversation state.
 *
 * Application-layer, like every other store here: it owns the transcript and the request lifecycle,
 * and reaches the outside world only through a Domain interface (ChatCompletionClient). The adapter
 * is chosen here, once, which is the same dependency-injection point useWeatherStore uses to pick a
 * weather provider (DIP, RULES.md 1.5).
 *
 * ---- What "memory" means here ----
 *
 * The Anthropic API is stateless. It has no notion of a session and remembers nothing between
 * requests. The conversation exists because the client resends it every time - so the transcript in
 * this store *is* the memory, and how much of it gets sent is a decision the adapter makes
 * (HISTORY_LIMIT there).
 *
 * That also makes the cost model easy to reason about: a long conversation is not free, because
 * every earlier turn is re-read on every new question.
 */

const chatClient = createServerChatAdapter();

export interface ChatState {
  messages: ChatMessage[];
  status: 'idle' | 'thinking' | 'error';
  error: string | null;
  /** True once the panel has been opened, so it can start collapsed without losing the transcript */
  isOpen: boolean;
  toggleOpen: () => void;
  ask: (question: string, activeCityId: string | null) => Promise<void>;
  reset: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  status: 'idle',
  error: null,
  isOpen: false,

  toggleOpen: () => set((state) => ({ isOpen: !state.isOpen })),

  ask: async (question, activeCityId) => {
    const trimmed = question.trim();
    if (!trimmed || get().status === 'thinking') return;

    const userMessage: ChatMessage = { role: 'user', text: trimmed, at: Date.now() };
    // The question appears immediately; waiting for the round trip to show it makes the app feel
    // broken on a slow connection
    const history = [...get().messages, userMessage];
    set({ messages: history, status: 'thinking', error: null });

    // The city list comes from its own store rather than being passed down through props, so the
    // assistant always sees the same cities the sidebar shows
    const cities = useFavoriteCitiesStore.getState().cities.map((city) => ({
      id: city.id,
      nameEn: city.nameEn,
      countryEn: city.countryEn,
      latitude: city.latitude,
      longitude: city.longitude,
    }));

    try {
      const reply = await chatClient.ask(history, { cities, activeCityId });
      set({
        messages: [...history, { role: 'assistant', text: reply, at: Date.now() }],
        status: 'idle',
      });
    } catch (error) {
      // The failed question stays in the transcript so the user can see what was asked and retry,
      // rather than having their message vanish along with the error
      set({
        status: 'error',
        error: error instanceof Error ? error.message : 'The assistant could not answer that.',
      });
    }
  },

  reset: () => set({ messages: [], status: 'idle', error: null }),
}));
