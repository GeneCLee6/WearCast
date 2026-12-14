import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { useChatStore } from '../../application/stores/useChatStore';
import { useMediaQuery, WIDE_LAYOUT_QUERY } from '../hooks/useMediaQuery';
import { trapTabKey } from '../focusTrap';
import { Dialog } from './Dialog';
import type { ChatMessage } from '../../domain/entities/ChatMessage';
import { useStrings } from '../hooks/useLocale';

interface ChatPanelProps {
  /** The city on screen, so "here" and "this city" have a referent in the conversation */
  activeCityId: string | null;
}

const TITLE_ID = 'chat-title';

/**
 * ChatPanel: the assistant's interface.
 *
 * A pure presentation component (SRP, RULES.md 1.1). It renders the transcript and an input box; it
 * builds no prompt, calls no API, and knows nothing about tools or models. Everything it does goes
 * through useChatStore.
 *
 * Two shapes, chosen by viewport (DESIGN.md 3.5):
 *   - Wide screens (>= 1024px): docked at the foot of the right-hand rail and always visible. The
 *     transcript scrolls inside the panel and the input stays pinned at the bottom, so reaching the
 *     assistant never means scrolling the page. There is no launcher and no close button.
 *   - Narrow screens: a fixed launcher button opens a full-screen modal sheet. Opening it moves focus
 *     to the input, Tab stays inside the sheet, Escape closes it, and focus returns to the launcher.
 *
 * The transcript never scrolls. It is bottom-aligned, so the latest exchange is always in view; any
 * message pushed off the top is marked hidden after layout and offered behind an "Earlier messages
 * (N)" control in the header, which opens them in a dialog (DESIGN.md 3.0.1).
 */

interface MessageBubbleProps {
  message: ChatMessage;
  index?: number;
  /** clipped: pushed off the top, space kept; collapsed: removed from layout; truncated: cut and faded */
  fit?: 'shown' | 'clipped' | 'collapsed' | 'truncated';
}

function MessageBubble({ message, index, fit = 'shown' }: MessageBubbleProps) {
  const hidden = fit === 'clipped' || fit === 'collapsed';
  return (
    <p
      className={`chat__message chat__message--${message.role}${fit === 'shown' ? '' : ` chat__message--${fit}`}`}
      data-message-index={index}
      aria-hidden={hidden || undefined}
    >
      {message.text}
    </p>
  );
}
export function ChatPanel({ activeCityId }: ChatPanelProps) {
  const strings = useStrings();
  const messages = useChatStore((s) => s.messages);
  const status = useChatStore((s) => s.status);
  const error = useChatStore((s) => s.error);
  const isOpen = useChatStore((s) => s.isOpen);
  const toggleOpen = useChatStore((s) => s.toggleOpen);
  const ask = useChatStore((s) => s.ask);
  const isDocked = useMediaQuery(WIDE_LAYOUT_QUERY);

  const [draft, setDraft] = useState('');
  /** How many of the oldest messages are pushed off the top of the transcript */
  const [hiddenCount, setHiddenCount] = useState(0);
  /** How many example prompts fit below the intro; the rest are clipped rather than scrolled to */
  const [fittingExamples, setFittingExamples] = useState<number>(strings.chat.examples.length);
  /** The newest message alone is taller than the panel (a long answer in a short window) */
  const [latestTooTall, setLatestTooTall] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const isSheetOpen = !isDocked && isOpen;
  const wasSheetOpen = useRef(isSheetOpen);

  // After layout, work out which messages fit, newest first. Heights are summed from the bottom, so
  // the result does not depend on how the transcript is aligned. Messages that do not fit keep their
  // space (visibility only), so marking them moves nothing and the measurement is stable. If even the
  // newest message is taller than the panel, it is shown from its start, faded at the cut, and the
  // full conversation is one click away. Re-measured whenever the panel resizes.
  useLayoutEffect(() => {
    const element = transcriptRef.current;
    if (!element) return;
    const measure = () => {
      const { bottom } = element.getBoundingClientRect();
      let fitting = 0;
      element.querySelectorAll<HTMLElement>('[data-example-index]').forEach((node) => {
        if (node.getBoundingClientRect().bottom <= bottom + 0.5) fitting += 1;
      });
      setFittingExamples(fitting);

      const available = element.clientHeight;
      const gap = parseFloat(getComputedStyle(element).rowGap) || 0;
      let used = 0;
      let hidden = 0;
      let tooTall = false;
      const children = Array.from(element.children) as HTMLElement[];
      for (let i = children.length - 1; i >= 0; i -= 1) {
        const child = children[i];
        // scrollHeight: a truncated answer is measured at its natural height, not its cut height
        const height = Math.max(child.offsetHeight, child.scrollHeight) + (used > 0 ? gap : 0);
        const index = child.dataset.messageIndex;
        if (index !== undefined && used + height > available + 0.5) {
          const messageIndex = Number(index);
          tooTall = messageIndex === messages.length - 1;
          hidden = tooTall ? messageIndex : messageIndex + 1;
          break;
        }
        used += height;
      }
      setHiddenCount(hidden);
      setLatestTooTall(tooTall);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [messages, status, error, isSheetOpen, isDocked]);

  // Sheet focus management: into the input on open, back to the launcher on close
  useEffect(() => {
    if (isSheetOpen) {
      inputRef.current?.focus();
    } else if (wasSheetOpen.current && !isDocked) {
      launcherRef.current?.focus();
    }
    wasSheetOpen.current = isSheetOpen;
  }, [isSheetOpen, isDocked]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const question = draft;
    setDraft('');
    void ask(question, activeCityId);
  }

  function handleSheetKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      toggleOpen();
      return;
    }
    if (panelRef.current) trapTabKey(panelRef.current, event);
  }

  if (!isDocked && !isOpen) {
    return (
      <button type="button" ref={launcherRef} className="chat-launcher" onClick={toggleOpen} aria-haspopup="dialog">
        <Sparkles size={16} aria-hidden="true" />
        {strings.chat.open}
      </button>
    );
  }

  return (
    <section
      ref={panelRef}
      className={`app__chat chat ${isDocked ? 'chat--docked' : 'chat--sheet'}`}
      aria-labelledby={TITLE_ID}
      role={isDocked ? undefined : 'dialog'}
      aria-modal={isDocked ? undefined : true}
      onKeyDown={isDocked ? undefined : handleSheetKeyDown}
    >
      <header className="chat__header">
        <h2 className="chat__title" id={TITLE_ID}>
          <Sparkles size={16} aria-hidden="true" />
          {strings.chat.title}
        </h2>
        {!isDocked && (
          <button type="button" className="btn btn--icon" onClick={toggleOpen} aria-label={strings.chat.close}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </header>

      {(hiddenCount > 0 || latestTooTall) && (
        <div className="chat__earlier-row">
          <button type="button" className="chat__earlier" onClick={() => setShowEarlier(true)} aria-haspopup="dialog">
            {latestTooTall ? strings.chat.fullConversation : strings.chat.earlier(hiddenCount)}
          </button>
        </div>
      )}

      <div
        className={`chat__transcript${messages.length === 0 || latestTooTall ? ' chat__transcript--top' : ''}`}
        ref={transcriptRef}
      >
        {messages.length === 0 && (
          <div className="chat__intro">
            <p className="chat__intro-text">{strings.chat.intro}</p>
            <ul className="chat__examples">
              {strings.chat.examples.map((example, index) => (
                <li
                  key={example}
                  data-example-index={index}
                  className={index >= fittingExamples ? 'chat__example-item--clipped' : undefined}
                  aria-hidden={index >= fittingExamples || undefined}
                >
                  <button
                    type="button"
                    className="chat__example"
                    onClick={() => void ask(example, activeCityId)}
                    disabled={status === 'thinking' || index >= fittingExamples}
                  >
                    {example}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((message, index) => (
          <MessageBubble
            key={`${message.at}-${message.role}`}
            message={message}
            index={index}
            fit={
              index < hiddenCount
                ? latestTooTall
                  ? 'collapsed'
                  : 'clipped'
                : latestTooTall && index === messages.length - 1
                  ? 'truncated'
                  : 'shown'
            }
          />
        ))}

        {status === 'thinking' && (
          <p className="chat__message chat__message--assistant chat__message--thinking" aria-live="polite">
            {strings.chat.thinking}
          </p>
        )}

        {error && (
          <p className="chat__error" role="alert">
            {strings.translate.errorDetail(error, strings.chat.error)}
          </p>
        )}
      </div>

      <form className="chat__form" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          type="text"
          className="chat__input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={strings.chat.placeholder}
          aria-label={strings.chat.placeholder}
          maxLength={500}
        />
        <button
          type="submit"
          className="btn btn--primary chat__send"
          disabled={status === 'thinking' || draft.trim() === ''}
          aria-label={strings.chat.send}
        >
          <Send size={15} aria-hidden="true" />
        </button>
      </form>

      <p className="chat__footnote">{strings.chat.footnote}</p>

      {showEarlier && (
        <Dialog
          title={latestTooTall ? strings.chat.fullConversationTitle : strings.chat.earlierTitle}
          onClose={() => setShowEarlier(false)}
        >
          <div className="chat__earlier-list">
            {(latestTooTall ? messages : messages.slice(0, hiddenCount)).map((message) => (
              <MessageBubble key={`${message.at}-${message.role}`} message={message} />
            ))}
          </div>
        </Dialog>
      )}
    </section>
  );
}
