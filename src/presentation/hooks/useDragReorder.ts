import { useCallback, useRef, useState } from 'react';

/**
 * useDragReorder：清單拖曳排序的互動邏輯（Presentation 層的 UI 關注點）。
 *
 * 為什麼自己寫而不裝 dnd 套件（KISS，見 RULES.md 第 3 節）：
 * 需求只有「單一垂直清單、最多十幾筆」，用 Pointer Events 就能完成，
 * 不值得為此引入 dnd-kit / react-beautiful-dnd 這類數十 KB 的相依套件。
 *
 * 為什麼用 Pointer Events 而不是 HTML5 Drag and Drop（DESIGN.md 要求觸控友善）：
 * HTML5 的 dragstart/dragover 在行動裝置的觸控上完全不會觸發，而 Pointer Events
 * 在滑鼠與觸控上行為一致（搭配拖曳把手的 `touch-action: none` 避免與頁面捲動打架）。
 *
 * 狀態設計：唯一的真實來源是呼叫端傳進來的 `ids`（最終來自 Domain 的 ManageFavoriteCities）。
 * 只有「拖曳進行中」才會有一份暫時的本地順序（dragOrder），放手後即清空並交回呼叫端提交，
 * 避免本地狀態與外部資料互相覆蓋（也就不需要用 effect 去同步兩者）。
 * 排序規則與持久化本身仍屬 Domain 層，本 hook 只回答「使用者比劃出來的新順序是什麼」。
 */

export interface DragReorderApi {
  /** 目前畫面上要呈現的順序（拖曳過程中會即時變動） */
  orderedIds: string[];
  /** 正在被拖曳的項目 id，供樣式使用 */
  draggingId: string | null;
  /** 綁在「拖曳把手」上的 onPointerDown */
  onHandlePointerDown: (id: string, event: React.PointerEvent<HTMLElement>) => void;
  /** 綁在拖曳把手上的鍵盤操作（↑/↓ 移動），提供不能拖曳時的替代方式 */
  onHandleKeyDown: (id: string, event: React.KeyboardEvent<HTMLElement>) => void;
  /** 每個項目的容器要註冊 ref，才能量測位置決定要插到哪裡 */
  registerItem: (id: string, element: HTMLElement | null) => void;
}

function moveItem(ids: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function useDragReorder(ids: string[], onCommit: (orderedIds: string[]) => void): DragReorderApi {
  /** 只在拖曳進行中才有值；平常為 null，畫面直接用外部傳進來的 ids */
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const itemRefs = useRef(new Map<string, HTMLElement>());
  // 用 ref 保存拖曳過程的最新順序，避免 pointermove 的 closure 讀到過期的 state
  const liveOrder = useRef<string[]>(ids);

  const orderedIds = dragOrder ?? ids;

  const registerItem = useCallback((id: string, element: HTMLElement | null) => {
    if (element) itemRefs.current.set(id, element);
    else itemRefs.current.delete(id);
  }, []);

  const onHandlePointerDown = useCallback(
    (id: string, event: React.PointerEvent<HTMLElement>) => {
      // 只處理主要按鍵/單指觸控，避免右鍵或多指手勢誤觸
      if (event.button !== 0) return;
      event.preventDefault();

      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      liveOrder.current = ids;
      setDragOrder(ids);
      setDraggingId(id);

      const handleMove = (moveEvent: PointerEvent) => {
        const current = liveOrder.current;
        const fromIndex = current.indexOf(id);
        if (fromIndex < 0) return;

        // 找出指標目前落在哪一個項目的範圍內，落在誰身上就插到誰的位置
        let targetIndex = fromIndex;
        current.forEach((otherId, index) => {
          const element = itemRefs.current.get(otherId);
          if (!element) return;
          const rect = element.getBoundingClientRect();
          if (moveEvent.clientY >= rect.top && moveEvent.clientY <= rect.bottom) {
            targetIndex = index;
          }
        });

        if (targetIndex !== fromIndex) {
          const next = moveItem(current, fromIndex, targetIndex);
          liveOrder.current = next;
          setDragOrder(next);
        }
      };

      const handleUp = () => {
        handle.removeEventListener('pointermove', handleMove);
        handle.removeEventListener('pointerup', handleUp);
        handle.removeEventListener('pointercancel', handleUp);
        setDraggingId(null);
        setDragOrder(null);
        onCommit(liveOrder.current);
      };

      handle.addEventListener('pointermove', handleMove);
      handle.addEventListener('pointerup', handleUp);
      handle.addEventListener('pointercancel', handleUp);
    },
    [ids, onCommit],
  );

  const onHandleKeyDown = useCallback(
    (id: string, event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      const fromIndex = ids.indexOf(id);
      const toIndex = event.key === 'ArrowUp' ? fromIndex - 1 : fromIndex + 1;
      if (fromIndex < 0 || toIndex < 0 || toIndex >= ids.length) return;
      // 鍵盤操作直接提交，順序由外部資料回流，不需要本地暫存狀態
      onCommit(moveItem(ids, fromIndex, toIndex));
    },
    [ids, onCommit],
  );

  return { orderedIds, draggingId, onHandlePointerDown, onHandleKeyDown, registerItem };
}
