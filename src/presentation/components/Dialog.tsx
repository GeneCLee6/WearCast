import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { focusableWithin, trapTabKey } from '../focusTrap';
import { useStrings } from '../hooks/useLocale';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Dialog: a small modal for content that does not fit its module on screen - the full outfit advice
 * list and earlier assistant messages (DESIGN.md 3.0.1). Expanding into a dialog keeps every module
 * free of scrollbars while nothing becomes unreachable.
 *
 * Rendered into document.body so no ancestor's overflow or transform can clip it. Focus moves to the
 * close button on open, Tab stays inside, Escape or a click on the backdrop closes it, and focus
 * returns to whatever opened it.
 */
export function Dialog({ title, onClose, children }: DialogProps) {
  const strings = useStrings();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    if (panel) focusableWithin(panel)[0]?.focus();
    return () => opener?.focus();
  }, []);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      // Stop here, or an enclosing modal (the assistant sheet) would close as well
      event.stopPropagation();
      onClose();
      return;
    }
    if (panelRef.current) trapTabKey(panelRef.current, event);
  }

  return createPortal(
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={handleKeyDown}
      >
        <header className="dialog__header">
          <h2 className="dialog__title" id={titleId}>
            {title}
          </h2>
          <button type="button" className="btn btn--icon dialog__close" onClick={onClose} aria-label={strings.dialog.close}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="dialog__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
