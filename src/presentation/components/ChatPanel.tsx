import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { useChatStore } from '../../application/stores/useChatStore';
import { strings } from '../strings';

interface ChatPanelProps {
  /** The city on screen, so "here" and "this city" have a referent in the conversation */
  activeCityId: string | null;
}

/**
 * ChatPanel: the assistant's interface.
 *
 * A pure presentation component (SRP, RULES.md 1.1). It renders the transcript and an input box; it
 * builds no prompt, calls no API, and knows nothing about tools or models. Everything it does goes
 * through useChatStore.
 *
 * The panel occupies the third grid column reserved in DESIGN.md 3.0, which is why adding it needed
 * no layout rewrite: the CSS switches from two columns to three as soon as `.app__chat` exists.
 */
export function ChatPanel({ activeCityId }: ChatPanelProps) {
  const messages = useChatStore((s) => s.messages);
  const status = useChatStore((s) => s.status);
  const error = useChatStore((s) => s.error);
  const isOpen = useChatStore((s) => s.isOpen);
  const toggleOpen = useChatStore((s) => s.toggleOpen);
  const ask = useChatStore((s) => s.ask);

  const [draft, setDraft] = useState('');
  const transcriptRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view as the conversation grows
  useEffect(() => {
    const element = transcriptRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, status]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const question = draft;
    setDraft('');
    void ask(question, activeCityId);
  }

  if (!isOpen) {
    return (
      <button type="button" className="chat-launcher" onClick={toggleOpen}>
        <Sparkles size={16} aria-hidden="true" />
        {strings.chat.open}
      </button>
    );
  }

  return (
    <aside className="app__chat chat" aria-label={strings.chat.title}>
      <header className="chat__header">
        <h2 className="chat__title">
          <Sparkles size={16} aria-hidden="true" />
          {strings.chat.title}
        </h2>
        <button type="button" className="btn btn--icon" onClick={toggleOpen} aria-label={strings.chat.close}>
          <X size={16} aria-hidden="true" />
        </button>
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
    </aside>
  );
}
