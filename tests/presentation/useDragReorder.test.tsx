import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDragReorder } from '../../src/presentation/hooks/useDragReorder';

/**
 * 拖曳排序的互動邏輯測試。
 * 真正的指標拖曳難以在 jsdom 中忠實模擬（沒有版面配置，getBoundingClientRect 全是 0），
 * 因此這裡聚焦在可測且對使用者最重要的部分：鍵盤替代操作、邊界情況、外部資料是唯一真實來源。
 */

function keyEvent(key: string) {
  return { key, preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLElement>;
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
 * 假的拖曳把手：把 hook 註冊的 pointermove / pointerup listener 收集起來，
 * 測試才能像瀏覽器那樣真的「觸發移動」，而不是重複呼叫 onHandlePointerDown
 * （那等於重新開始一次拖曳，位移永遠是 0，測不到跟隨行為）。
 */
function makeHandle() {
  const listeners = new Map<string, (event: PointerEvent) => void>();
  const handle = {
    setPointerCapture: vi.fn(),
    addEventListener: (type: string, fn: (event: PointerEvent) => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
  };
  return {
    handle,
    move: (clientY: number) => listeners.get('pointermove')?.({ clientY } as PointerEvent),
    up: () => listeners.get('pointerup')?.({} as PointerEvent),
  };
}

function pointerEvent(clientY: number, handle: ReturnType<typeof makeHandle>['handle']) {
  return {
    button: 0,
    clientY,
    pointerId: 1,
    preventDefault: vi.fn(),
    currentTarget: handle,
  } as unknown as React.PointerEvent<HTMLElement>;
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

    act(() => result.current.onHandleKeyDown('a', keyEvent('ArrowDown')));

    expect(onCommit).toHaveBeenCalledWith(['b', 'a', 'c']);
  });

  it('按 ↑ 會提交「往前移一位」的新順序', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], onCommit));

    act(() => result.current.onHandleKeyDown('c', keyEvent('ArrowUp')));

    expect(onCommit).toHaveBeenCalledWith(['a', 'c', 'b']);
  });

  it('已在最前/最後時再按方向鍵不會提交任何變更', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onCommit));

    act(() => result.current.onHandleKeyDown('a', keyEvent('ArrowUp')));
    act(() => result.current.onHandleKeyDown('b', keyEvent('ArrowDown')));

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('忽略方向鍵以外的按鍵，以及不在清單中的 id', () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDragReorder(['a', 'b'], onCommit));

    act(() => result.current.onHandleKeyDown('a', keyEvent('Enter')));
    act(() => result.current.onHandleKeyDown('zzz', keyEvent('ArrowDown')));

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('拖曳時被拿起的卡片會跟著指標移動（--drag-y 等於指標位移）', () => {
    // 迴歸測試：早期版本只做換位，卡片留在原格子不動，
    // 使用者要的是 Jira 那種「抓起來跟著游標走」的手感。
    const items = { a: makeItem(0), b: makeItem(100), c: makeItem(200) };
    const { result } = renderHook(() => useDragReorder(['a', 'b', 'c'], vi.fn()));

    act(() => {
      for (const [id, element] of Object.entries(items)) result.current.registerItem(id, element);
    });

    const handle = makeHandle();
    // 在卡片 a 的正中間（y=50）按下
    act(() => result.current.onHandlePointerDown('a', pointerEvent(50, handle.handle)));

    // 按下當下還沒移動，位移應為 0（卡片不可以一被抓起就跳位）
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('0px');

    // 指標往下 30px，卡片就要跟著往下 30px
    act(() => handle.move(80));
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('30px');

    // 再往下到 170：已越過卡片 b 的中線，順序要換，但卡片仍精確跟在指標下方
    act(() => handle.move(170));
    expect(items.a.style.getPropertyValue('--drag-y')).toBe('120px');
    expect(result.current.orderedIds).toEqual(['b', 'a', 'c']);
  });

  it('拖曳期間關閉 transition，卡片才不會延遲追不上游標', () => {
    const items = { a: makeItem(0), b: makeItem(100) };
    const { result } = renderHook(() => useDragReorder(['a', 'b'], vi.fn()));

    act(() => {
      for (const [id, element] of Object.entries(items)) result.current.registerItem(id, element);
    });
    act(() => result.current.onHandlePointerDown('a', pointerEvent(50, makeHandle().handle)));

    expect(items.a.style.transition).toBe('none');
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
