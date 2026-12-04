import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { useChatStore } from '../../application/stores/useChatStore';
import { useMediaQuery, WIDE_LAYOUT_QUERY } from '../hooks/useMediaQuery';
import { strings } from '../strings';

interface ChatPanelProps {
  /** The city on screen, so "here" and "this city" have a referent in the conversation */
  activeCityId: string | null;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';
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
 */
export function ChatPanel({ activeCityId }: ChatPanelProps) {
  const messages = useChatStore((s) => s.messages);
  const status = useChatStore((s) => s.status);
  const error = useChatStore((s) => s.error);
  const isOpen = useChatStore((s) => s.isOpen);
  const toggleOpen = useChatStore((s) => s.toggleOpen);
  const ask = useChatStore((s) => s.ask);
  const isDocked = useMediaQuery(WIDE_LAYOUT_QUERY);

  const [draft, setDraft] = useState('');
  const transcriptRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const isSheetOpen = !isDocked && isOpen;
  const wasSheetOpen = useRef(isSheetOpen);

  // Keep the newest message in view as the conversation grows
  useEffect(() => {
    const element = transcriptRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, status, isSheetOpen]);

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
    if (event.key !== 'Tab' || !panelRef.current) return;
    // Keep keyboard focus inside the modal sheet
    const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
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

      <div className="chat__transcript" ref={transcriptRef}>
        {messages.length === 0 && (
          <div className="chat__intro">
            <p className="chat__intro-text">{strings.chat.intro}</p>
            <ul className="chat__examples">
              {strings.chat.examples.map((example) => (
                <li key={example}>
                  <button
                    type="button"
                    className="chat__example"
                    onClick={() => void ask(example, activeCityId)}
                    disabled={status === 'thinking'}
                  >
                    {example}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((message) => (
          <p key={`${message.at}-${message.role}`} className={`chat__message chat__message--${message.role}`}>
            {message.text}
          </p>
        ))}

        {status === 'thinking' && (
          <p className="chat__message chat__message--assistant chat__message--thinking" aria-live="polite">
            {strings.chat.thinking}
          </p>
        )}

        {error && (
          <p className="chat__error" role="alert">
            {error}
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
    </section>
  );
}
