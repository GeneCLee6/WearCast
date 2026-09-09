import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDragReorder } from '../../src/presentation/hooks/useDragReorder';

/**
 * 拖曳排序的互動邏輯測試。
 * 真正的指標拖曳難以在 jsdom 中忠實模擬（沒有版面配置，getBoundingClientRect 全是 0），
 * 因此這裡聚焦在可測且對使用者最重要的部分：鍵盤替代操作、邊界情況、外部資料是唯一真實來源。
 */

/** 鍵盤重排需要 Alt（見 useDragReorder：否則會吃掉方向鍵移動焦點的一般行為） */
function keyEvent(key: string, altKey = true) {
  return { key, altKey, preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLElement>;
}

/**
 * 建立一個有「版面位置」的假 DOM 節點。
 * jsdom 沒有排版引擎，offsetTop / getBoundingClientRect 預設全為 0，
 * 因此手動賦值來模擬「每張卡片高 100px、由 offsetParent 往下排列」。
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
 * 假的指標事件。監聽器掛在 window 上（不使用 pointer capture），
 * 因此測試用 window.dispatchEvent 就能忠實模擬移動與放開。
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
  it('沒有拖曳時，顯示順序就是外部傳入的順序', () => {
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], vi.fn()));
    expect(result.current.orderedIds).toEqual(['a', 'b', 'c']);
    expect(result.current.draggingId).toBeNull();
  });

  it('按 ↓ 會提交「往後移一位」的新順序', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], onCommit));

    act(() => result.current.onCardKeyDown('a', keyEvent('ArrowDown')));

    expect(onCommit).toHaveBeenCalledWith(['b', 'a', 'c']);
  });

  it('按 ↑ 會提交「往前移一位」的新順序', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], onCommit));

    act(() => result.current.onCardKeyDown('c', keyEvent('ArrowUp')));

    expect(onCommit).toHaveBeenCalledWith(['a', 'c', 'b']);
  });

  it('已在最前/最後時再按方向鍵不會提交任何變更', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onCommit));

    act(() => result.current.onCardKeyDown('a', keyEvent('ArrowUp')));
    act(() => result.current.onCardKeyDown('b', keyEvent('ArrowDown')));

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('忽略方向鍵以外的按鍵，以及不在清單中的 id', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onCommit));

    act(() => result.current.onCardKeyDown('a', keyEvent('Enter')));
    act(() => result.current.onCardKeyDown('zzz', keyEvent('ArrowDown')));

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('拖曳時被拿起的卡片會跟著指標移動（--drag-y 等於指標位移）', () => {
    // 迴歸測試：早期版本只做換位，卡片留在原格子不動，
    // 使用者要的是「抓起來跟著游標走」的手感。
    const items = { a: makeItem(0), b: makeItem(100), c: makeItem(200) };
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], vi.fn()));

    act(() => {
      for (const [id, element] of Object.entries(items)) result.current.registerItem(id, element);
    });

    // 在卡片 a 的正中間（y=50）按下，再移動超過門檻以啟動拖曳
    act(() => result.current.onCardPointerDown('a', pointerDownEvent(50)));
    act(() => firePointer('pointermove', 80));

    // 卡片要精確跟在指標下方
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('30px');

    // 再往下到 170：已進入卡片 b 的格子，順序要換，且卡片仍跟著指標
    act(() => firePointer('pointermove', 170));
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('120px');
    expect(result.current.orderedIds).toEqual(['b', 'a', 'c']);

    act(() => firePointer('pointerup', 170));
  });

  it('只是輕點（沒有移動也沒有長按）不算拖曳，不會改變順序', () => {
    // 這是「點卡片看詳細、按住才拖曳」的關鍵：一次乾淨的點擊必須完全不動到排序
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

  it('拖曳期間關閉 transition，卡片才不會延遲追不上游標', () => {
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

  it('外部清單變動（新增/刪除城市）時立即反映，不會被本地狀態覆蓋', () => {
    const { result, rerender } = renderHook(({ ids }) => useDragReorder(ids, vi.fn()), {
      initialProps: { ids: ['a', 'b'] },
    });

    rerender({ ids: ['b', 'a', 'c'] });
    expect(result.current.orderedIds).toEqual(['b', 'a', 'c']);

    rerender({ ids: ['c'] });
    expect(result.current.orderedIds).toEqual(['c']);
  });

  it('每次 render 傳入新的陣列實例不會造成無限重繪', () => {
    let renderCount = 0;
    const { rerender } = renderHook(() => {
      renderCount += 1;
      return useDragReorder(['a', 'b'], vi.fn());
    });

    rerender();
    expect(renderCount).toBe(2);
  });
});
