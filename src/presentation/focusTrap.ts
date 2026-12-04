/**
 * Keyboard containment for modal surfaces (the assistant sheet and Dialog).
 *
 * A tiny helper rather than a dependency (KISS, RULES.md 3): modal focus handling here needs exactly
 * two things - find the focusable elements, and wrap Tab / Shift+Tab at the ends.
 */
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
}

/** Call from a keydown handler: keeps Tab and Shift+Tab cycling inside `container` */
export function trapTabKey(container: HTMLElement, event: React.KeyboardEvent): void {
  if (event.key !== 'Tab') return;
  const focusable = focusableWithin(container);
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
