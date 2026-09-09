import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDragReorder } from '../../src/presentation/hooks/useDragReorder';

/**
 * Tests for the drag-to-reorder interaction.
 * jsdom has no layout engine, so getBoundingClientRect returns zeroes and a real pointer drag cannot
 * be reproduced faithfully. The geometry these tests need is therefore stubbed explicitly, and the
 * focus stays on what matters most: the keyboard path, the edge cases, and the external list
 * remaining the single source of truth.
 */

/** Keyboard reordering requires Alt - see useDragReorder, or plain arrows would lose their normal
    focus behaviour */
function keyEvent(key: string, altKey = true) {
  return { key, altKey, preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLElement>;
}

/**
 * Build a fake DOM node that has a layout position.
 * jsdom leaves offsetTop and getBoundingClientRect at zero, so these are assigned by hand to model
 * cards 100px tall stacked below their offsetParent.
 */
function makeItem(top: number, height = 100): HTMLElement {
  const element = document.createElement('div');
  const parent = document.createElement('div');
  parent.getBoundingClientRect = () => ({ top: 0, height: 0 }) as DOMRect;
  Object.defineProperty(element, 'offsetParent', { get: () => parent, configurable: true });
  Object.defineProperty(element, 'offsetTop', { get: () => top, configurable: true });
  element.getBoundingClientRect = () => ({ top, height, bottom: top + height }) as DOMRect;
  return element;
}

/**
 * Fake pointer events. The hook listens on window and uses no pointer capture, so dispatching on
 * window reproduces movement and release faithfully.
 */
function pointerDownEvent(clientY: number, pointerType: 'mouse' | 'touch' = 'mouse') {
  return {
    button: 0,
    clientX: 0,
    clientY,
    pointerType,
    target: document.createElement('div'),
    preventDefault: vi.fn(),
  } as unknown as React.PointerEvent<HTMLElement>;
}

function firePointer(type: 'pointermove' | 'pointerup', clientY: number) {
  const event = new Event(type) as Event & { clientX: number; clientY: number };
  event.clientX = 0;
  event.clientY = clientY;
  window.dispatchEvent(event);
}

describe('useDragReorder', () => {
  it('renders the incoming order when nothing is being dragged', () => {
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], vi.fn()));
    expect(result.current.orderedIds).toEqual(['a', 'b', 'c']);
    expect(result.current.draggingId).toBeNull();
  });

  it('Alt+Down commits the order moved one position later', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], onCommit));

    act(() => result.current.onCardKeyDown('a', keyEvent('ArrowDown')));

    expect(onCommit).toHaveBeenCalledWith(['b', 'a', 'c']);
  });

  it('Alt+Up commits the order moved one position earlier', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], onCommit));

    act(() => result.current.onCardKeyDown('c', keyEvent('ArrowUp')));

    expect(onCommit).toHaveBeenCalledWith(['a', 'c', 'b']);
  });

  it('pressing past either end commits nothing', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onCommit));

    act(() => result.current.onCardKeyDown('a', keyEvent('ArrowUp')));
    act(() => result.current.onCardKeyDown('b', keyEvent('ArrowDown')));

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('ignores keys other than the arrows, and ids not in the list', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onCommit));

    act(() => result.current.onCardKeyDown('a', keyEvent('Enter')));
    act(() => result.current.onCardKeyDown('zzz', keyEvent('ArrowDown')));

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('the picked-up card follows the pointer (--drag-y equals the pointer offset)', () => {
    // Regression test: an earlier version only swapped positions, leaving the card sitting in its
    // original slot. The intended feel is picking the card up and carrying it.
    const items = { a: makeItem(0), b: makeItem(100), c: makeItem(200) };
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], vi.fn()));

    act(() => {
      for (const [id, element] of Object.entries(items)) result.current.registerItem(id, element);
    });

    // Press in the middle of card a (y=50), then move past the threshold to start the drag
    act(() => result.current.onCardPointerDown('a', pointerDownEvent(50)));
    act(() => firePointer('pointermove', 80));

    // The card must track the pointer exactly
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('30px');

    // Continuing to 170 enters card b's slot: the order changes and the card still tracks the pointer
    act(() => firePointer('pointermove', 170));
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('120px');
    expect(result.current.orderedIds).toEqual(['b', 'a', 'c']);

    act(() => firePointer('pointerup', 170));
  });

  it('a plain tap - no movement, no long press - is not a drag and does not reorder', () => {
    // This is what makes "tap to open, hold to drag" work: a clean tap must not touch the order
    const items = { a: makeItem(0), b: makeItem(100) };
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onCommit));

    act(() => {
      for (const [id, element] of Object.entries(items)) result.current.registerItem(id, element);
    });

    act(() => result.current.onCardPointerDown('a', pointerDownEvent(50)));
    act(() => firePointer('pointerup', 50));

    expect(onCommit).not.toHaveBeenCalled();
    expect(result.current.draggingId).toBeNull();
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('');
  });

  it('disables the transition during a drag, so the card does not lag behind the pointer', () => {
    const items = { a: makeItem(0), b: makeItem(100) };
    const { result } = renderHook(() => useDragReorder(['a', 'b'], vi.fn()));

    act(() => {
      for (const [id, element] of Object.entries(items)) result.current.registerItem(id, element);
    });
    act(() => result.current.onCardPointerDown('a', pointerDownEvent(50)));
    act(() => firePointer('pointermove', 80));

    expect(items.a.style.transition).toBe('none');
    act(() => firePointer('pointerup', 80));
  });

  it('reflects external list changes immediately, without local state overriding them', () => {
    const { result, rerender } = renderHook(({ ids }) => useDragReorder(ids, vi.fn()), {
      initialProps: { ids: ['a', 'b'] },
    });

    rerender({ ids: ['b', 'a', 'c'] });
    expect(result.current.orderedIds).toEqual(['b', 'a', 'c']);

    rerender({ ids: ['c'] });
    expect(result.current.orderedIds).toEqual(['c']);
  });

  it('a fresh array instance on every render does not cause an infinite loop', () => {
    let renderCount = 0;
    const { rerender } = renderHook(() => {
      renderCount += 1;
      return useDragReorder(['a', 'b'], vi.fn());
    });

    rerender();
    expect(renderCount).toBe(2);
  });
});
