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
