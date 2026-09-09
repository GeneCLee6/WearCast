import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * useDragReorder: the drag-to-reorder interaction for the city list (a Presentation concern).
 *
 * Interaction model - there is no drag handle; the whole card is the target:
 *   - Tap a card -> open that city's detail view.
 *   - Press and hold, or press and drag -> the card follows the pointer, the others move aside, and
 *     it settles into place on release.
 * This is the most direct model: nothing to aim at, no small handle icon to find first.
 *
 * Why this is hand-written instead of pulling in a dnd library (KISS, RULES.md 3):
 * the requirement is one vertical list of at most a dozen items. Pointer Events plus FLIP covers it,
 * which does not justify tens of kilobytes of dnd-kit or react-beautiful-dnd.
 *
 * ---- Three things that have to be done this way ----
 *
 * 1) No setPointerCapture. Every listener goes on window.
 *    An earlier version captured on the handle element, but React moves that DOM node when the order
 *    changes, so the browser fired lostpointercapture and the drag ended by itself mid-gesture - the
 *    card appeared to drop on its own. Listening on window is immune to DOM reordering.
 *
 * 2) Telling a click apart from a drag.
 *    Pointer-down enters a pending state. Only a movement past the threshold, or a press held past the
 *    long-press delay, starts an actual drag. Releasing before that is an ordinary click, left to the
 *    card's own onClick to open the detail view.
 *    After a real drag the following click must be swallowed, or letting go opens the detail view by
 *    accident.
 *
 * 3) Touch must not use touch-action: none.
 *    That would stop a finger scrolling the list at all on a phone. So on touch only a long press
 *    starts a drag: moving before the press completes is read as scroll intent and cancels the
 *    pending drag. Once the press completes, a non-passive touchmove listener preventDefaults the
 *    scroll - which works precisely because the finger has not moved yet, so scrolling has not begun.
 *
 * Motion feedback (DESIGN.md 7):
 *   pick up = scale, deepen the shadow, tilt slightly; follow = write the pointer offset into the
 *   --drag-y custom property; make way = the other cards FLIP into their new positions; drop = the
 *   offset returns to zero and the card glides home, then briefly highlights.
 *   All of it is gated behind prefers-reduced-motion.
 *
 * Drop targeting uses slot geometry measured once at drag start, not live getBoundingClientRect:
 * while the other cards are mid-FLIP, a live measurement returns an in-between value, which makes
 * the drop target oscillate.
 *
 * State design: the single source of truth is the `ids` prop, which ultimately comes from the Domain
 * use case ManageFavoriteCities. A local order (dragOrder) exists only while a drag is in progress,
 * and is cleared on release so the caller commits the result.
 */

const FLIP_DURATION_MS = 260;
const SETTLE_DURATION_MS = 260;
const LANDED_HIGHLIGHT_MS = 520;
/** How long a press must be held to count as a long press - the only way touch starts a drag */
const LONG_PRESS_MS = 220;
/** How far the mouse must move to mean a drag, so a shaky hand does not turn a click into one */
const ACTIVATE_DISTANCE_PX = 6;
/** Clicks arriving within this window after a drag are swallowed */
const CLICK_SUPPRESS_MS = 320;

export interface DragReorderApi {
  /** The order to render right now; it changes live during a drag */
  orderedIds: string[];
  /** The id currently being dragged, for styling */
  draggingId: string | null;
  /** The id just dropped, used to play the brief landing highlight */
  landedId: string | null;
  /** Bind to the card wrapper's onPointerDown */
  onCardPointerDown: (id: string, event: React.PointerEvent<HTMLElement>) => void;
  /** Bind to the card wrapper's onClickCapture: swallows the stray click after a drag */
  onCardClickCapture: (event: React.MouseEvent<HTMLElement>) => void;
  /** Keyboard alternative: Alt + up/down, for anyone who cannot drag */
  onCardKeyDown: (id: string, event: React.KeyboardEvent<HTMLElement>) => void;
  /** Each row registers its element, so positions can be measured and FLIP can be played */
  registerItem: (id: string, element: HTMLElement | null) => void;
}

/** Slot geometry measured at drag start. The index is the list position and does not change. */
interface Slot {
  top: number;
  bottom: number;
}

function moveItem(ids: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export function useDragReorder(ids: string[], onCommit: (orderedIds: string[]) => void): DragReorderApi {
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);

  const itemRefs = useRef(new Map<string, HTMLElement>());
  const liveOrder = useRef<string[]>(ids);
  /** When the last drag ended, used to decide whether the next click is drag fallout */
  const draggedAt = useRef(0);
  /** Cleanup for the current press, called on unmount or at the next pointer-down */
  const cleanupRef = useRef<(() => void) | null>(null);

  const orderedIds = dragOrder ?? ids;

  const registerItem = useCallback((id: string, element: HTMLElement | null) => {
    if (element) itemRefs.current.set(id, element);
    else itemRefs.current.delete(id);
  }, []);

  // Always detach the window listeners on unmount, or they leak and setState on a dead component
  useEffect(() => () => cleanupRef.current?.(), []);

  const captureAndPlayFlip = useCallback((exceptId: string | null) => {
    if (prefersReducedMotion()) return () => {};

    const first = new Map<string, number>();
    itemRefs.current.forEach((element, id) => {
      first.set(id, element.getBoundingClientRect().top);
    });

    return () => {
      itemRefs.current.forEach((element, id) => {
        if (id === exceptId) return; // The dragged card follows the pointer via --drag-y, so no FLIP
        const previousTop = first.get(id);
        if (previousTop === undefined) return;

        const delta = previousTop - element.getBoundingClientRect().top;
        if (Math.abs(delta) < 1) return;

        element.style.transition = 'none';
        element.style.transform = `translateY(${delta}px)`;

        requestAnimationFrame(() => {
          element.style.transition = `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
          element.style.transform = '';
          // Clear the inline transition once the animation ends and hand control back to CSS.
          // Left in place it outranks the stylesheet forever - even .city-row--dragging's
          // transition: none cannot override it.
          window.setTimeout(() => {
            element.style.transition = '';
          }, FLIP_DURATION_MS);
        });
      });
    };
  }, []);

  const onCardPointerDown = useCallback(
    (id: string, event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      // The remove button must not start a drag
      if ((event.target as HTMLElement).closest('.city-card__remove')) return;

      const dragged = itemRefs.current.get(id);
      if (!dragged) return;

      cleanupRef.current?.();

      // Clear any leftover offset, e.g. from a previous drag the system interrupted before pointerup
      itemRefs.current.forEach((element) => {
        element.style.removeProperty('--drag-y');
        element.style.transition = '';
      });

      const startX = event.clientX;
      const startY = event.clientY;
      const isTouch = event.pointerType !== 'mouse';

      let active = false;
      let slots: Slot[] = [];
      let grabOffsetY = 0;
      let longPressTimer = 0;

      const follow = (clientY: number) => {
        const offsetParent = dragged.offsetParent as HTMLElement | null;
        // Measured from the untransformed layout position, so neither the frame where React has not
        // yet moved the DOM node nor the pick-up scale/rotate can skew it (see the header comment)
        const layoutTop = offsetParent
          ? offsetParent.getBoundingClientRect().top + dragged.offsetTop
          : dragged.getBoundingClientRect().top;
        dragged.style.setProperty('--drag-y', `${clientY - grabOffsetY - layoutTop}px`);
      };

      const blockTouchScroll = (touchEvent: TouchEvent) => {
        if (active) touchEvent.preventDefault();
      };

      const activate = (clientY: number) => {
        if (active) return;
        active = true;

        slots = liveOrder.current.map((cid) => {
          const rect = itemRefs.current.get(cid)?.getBoundingClientRect();
          const top = rect?.top ?? 0;
          return { top, bottom: top + (rect?.height ?? 0) };
        });
        grabOffsetY = clientY - dragged.getBoundingClientRect().top;

        // Kill the transition via inline style rather than waiting for React to apply the class,
        // otherwise the first movement is still transitioning and the card starts a beat late
        dragged.style.transition = 'none';
        setDragOrder(liveOrder.current);
        setDraggingId(id);
        setLandedId(null);
        follow(clientY);
      };

      // A const arrow rather than a function declaration: hoisting makes TypeScript discard the
      // narrowing on the outer `dragged` (it could in principle be called before initialisation).
      // onMove does not call it, so nothing needs hoisting.
      const finish = (commit: boolean) => {
        window.clearTimeout(longPressTimer);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('touchmove', blockTouchScroll);
        cleanupRef.current = null;

        if (!active) return; // Never became a drag, so this was a click - nothing to undo

        if (commit) {
          onCommit(liveOrder.current);
          setLandedId(id);
          window.setTimeout(() => setLandedId((c) => (c === id ? null : c)), LANDED_HIGHLIGHT_MS);
        }
        draggedAt.current = Date.now();
        setDragOrder(null);
        setDraggingId(null);

        dragged.style.transition = '';
        if (prefersReducedMotion()) {
          dragged.style.removeProperty('--drag-y');
        } else {
          // Offset back to zero; the card glides home along the CSS spring curve
          dragged.style.setProperty('--drag-y', '0px');
          window.setTimeout(() => dragged.style.removeProperty('--drag-y'), SETTLE_DURATION_MS);
        }
      };

      const onMove = (moveEvent: PointerEvent) => {
        if (!active) {
          const movedFar =
            Math.abs(moveEvent.clientX - startX) > ACTIVATE_DISTANCE_PX ||
            Math.abs(moveEvent.clientY - startY) > ACTIVATE_DISTANCE_PX;
          if (!movedFar) return;
          // Touch: movement before the long press completes means scroll intent - abandon the drag
          if (isTouch) {
            window.clearTimeout(longPressTimer);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onCancel);
            window.removeEventListener('touchmove', blockTouchScroll);
            cleanupRef.current = null;
            return;
          }
          activate(startY);
        }

        follow(moveEvent.clientY);

        const current = liveOrder.current;
        const fromIndex = current.indexOf(id);
        if (fromIndex < 0) return;

        // The target slot is whichever one the card's centre - the pointer - currently sits over.
        // Counting how many midlines have been crossed would include the card's own midline.
        let targetIndex = slots.findIndex((slot) => moveEvent.clientY < slot.bottom);
        if (targetIndex < 0) targetIndex = slots.length - 1;
        targetIndex = Math.min(targetIndex, current.length - 1);

        if (targetIndex !== fromIndex) {
          const playFlip = captureAndPlayFlip(id);
          const next = moveItem(current, fromIndex, targetIndex);
          liveOrder.current = next;
          setDragOrder(next);
          requestAnimationFrame(() => {
            playFlip();
            follow(moveEvent.clientY);
          });
        }
      };

      const onUp = () => finish(true);
      const onCancel = () => finish(false);

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      // Non-passive, which is what allows preventDefault to block scrolling
      window.addEventListener('touchmove', blockTouchScroll, { passive: false });
      cleanupRef.current = () => finish(false);

      longPressTimer = window.setTimeout(() => activate(startY), LONG_PRESS_MS);
    },
    [onCommit, captureAndPlayFlip],
  );

  /** The click right after a drag is a side effect of releasing, not a request to open the city */
  const onCardClickCapture = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (Date.now() - draggedAt.current < CLICK_SUPPRESS_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, []);

  const onCardKeyDown = useCallback(
    (id: string, event: React.KeyboardEvent<HTMLElement>) => {
      // Alt is required, or this would swallow the arrow keys' normal focus movement
      if (!event.altKey) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();

      const fromIndex = ids.indexOf(id);
      const toIndex = event.key === 'ArrowUp' ? fromIndex - 1 : fromIndex + 1;
      if (fromIndex < 0 || toIndex < 0 || toIndex >= ids.length) return;

      const playFlip = captureAndPlayFlip(null);
      setLandedId(id);
      window.setTimeout(() => setLandedId((c) => (c === id ? null : c)), LANDED_HIGHLIGHT_MS);
      onCommit(moveItem(ids, fromIndex, toIndex));
      requestAnimationFrame(playFlip);
    },
    [ids, onCommit, captureAndPlayFlip],
  );

  // Sync liveOrder when the external order changes, or the next drag starts from a stale order
  useEffect(() => {
    if (dragOrder === null) liveOrder.current = ids;
  }, [ids, dragOrder]);

  return { orderedIds, draggingId, landedId, onCardPointerDown, onCardClickCapture, onCardKeyDown, registerItem };
}
