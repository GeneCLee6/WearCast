import { useCallback, useRef, useState } from 'react';

/**
 * useDragReorder：清單拖曳排序的互動邏輯（Presentation 層的 UI 關注點）。
 *
 * 為什麼自己寫而不裝 dnd 套件（KISS，見 RULES.md 第 3 節）：
 * 需求只有「單一垂直清單、最多十幾筆」，用 Pointer Events + FLIP 就能完成，
 * 不值得為此引入 dnd-kit / react-beautiful-dnd 這類數十 KB 的相依套件。
 *
 * 為什麼用 Pointer Events 而不是 HTML5 Drag and Drop（DESIGN.md 要求觸控友善）：
 * HTML5 的 dragstart/dragover 在行動裝置的觸控上完全不會觸發，而 Pointer Events
 * 在滑鼠與觸控上行為一致（搭配拖曳把手的 `touch-action: none` 避免與頁面捲動打架）。
 *
 * 動態回饋（DESIGN.md 第 7 節）：
 *   1. 拿起：被拖曳的卡片放大、加深陰影、微傾（樣式由 .city-row--dragging 負責）。
 *   2. 位移：其他卡片用 FLIP 技巧「滑」到新位置，而不是瞬間跳位。
 *      FLIP = First（記錄舊位置）→ Last（DOM 更新後量新位置）→ Invert（先用 transform 拉回舊位置）
 *      → Play（移除 transform 讓它動畫到新位置）。只動 transform，不觸發版面重排，效能好。
 *   3. 放下：短暫的高亮（.city-row--landed）提示「這張卡片剛剛被移動」。
 * 以上動畫全部包在 prefers-reduced-motion 的判斷內，使用者要求減少動態時不會播放。
 *
 * 狀態設計：唯一的真實來源是呼叫端傳進來的 `ids`（最終來自 Domain 的 ManageFavoriteCities）。
 * 只有「拖曳進行中」才會有一份暫時的本地順序（dragOrder），放手後即清空並交回呼叫端提交。
 */

const FLIP_DURATION_MS = 260;
const LANDED_HIGHLIGHT_MS = 520;

export interface DragReorderApi {
  /** 目前畫面上要呈現的順序（拖曳過程中會即時變動） */
  orderedIds: string[];
  /** 正在被拖曳的項目 id，供樣式使用 */
  draggingId: string | null;
  /** 剛放下的項目 id，用來播放短暫的落地高亮 */
  landedId: string | null;
  /** 綁在「拖曳把手」上的 onPointerDown */
  onHandlePointerDown: (id: string, event: React.PointerEvent<HTMLElement>) => void;
  /** 綁在拖曳把手上的鍵盤操作（↑/↓ 移動），提供不能拖曳時的替代方式 */
  onHandleKeyDown: (id: string, event: React.KeyboardEvent<HTMLElement>) => void;
  /** 每個項目的容器要註冊 ref，才能量測位置決定要插到哪裡、以及播放 FLIP 動畫 */
  registerItem: (id: string, element: HTMLElement | null) => void;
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
  /** 只在拖曳進行中才有值；平常為 null，畫面直接用外部傳進來的 ids */
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);
  const itemRefs = useRef(new Map<string, HTMLElement>());
  // 用 ref 保存拖曳過程的最新順序，避免 pointermove 的 closure 讀到過期的 state
  const liveOrder = useRef<string[]>(ids);

  const orderedIds = dragOrder ?? ids;

  const registerItem = useCallback((id: string, element: HTMLElement | null) => {
    if (element) itemRefs.current.set(id, element);
    else itemRefs.current.delete(id);
  }, []);

  /**
   * FLIP：在重新排序「之前」記下每個項目的位置，回傳一個函式；
   * 在 DOM 更新「之後」呼叫它，就會把每個項目從舊位置動畫到新位置。
   */
  const captureAndPlayFlip = useCallback((exceptId: string | null) => {
    if (prefersReducedMotion()) return () => {};

    const first = new Map<string, number>();
    itemRefs.current.forEach((element, id) => {
      first.set(id, element.getBoundingClientRect().top);
    });

    return () => {
      itemRefs.current.forEach((element, id) => {
        if (id === exceptId) return; // 被拖曳的那張跟著手指走，不需要 FLIP
        const previousTop = first.get(id);
        if (previousTop === undefined) return;

        const delta = previousTop - element.getBoundingClientRect().top;
        if (Math.abs(delta) < 1) return;

        // Invert：先瞬間拉回舊位置
        element.style.transition = 'none';
        element.style.transform = `translateY(${delta}px)`;

        // Play：下一個影格移除位移，讓它動畫滑到新位置
        requestAnimationFrame(() => {
          element.style.transition = `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
          element.style.transform = '';
        });
      });
    };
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
      setLandedId(null);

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
          const playFlip = captureAndPlayFlip(id);
          const next = moveItem(current, fromIndex, targetIndex);
          liveOrder.current = next;
          setDragOrder(next);
          // React 在 setState 後同步更新 DOM（此處為事件處理器外的非同步更新），
          // 因此排在下一個微任務播放 FLIP，確保量到的是更新後的位置
          requestAnimationFrame(playFlip);
        }
      };

      const handleUp = () => {
        handle.removeEventListener('pointermove', handleMove);
        handle.removeEventListener('pointerup', handleUp);
        handle.removeEventListener('pointercancel', handleUp);
        setDraggingId(null);
        setDragOrder(null);
        setLandedId(id);
        window.setTimeout(() => setLandedId((current) => (current === id ? null : current)), LANDED_HIGHLIGHT_MS);
        onCommit(liveOrder.current);
      };

      handle.addEventListener('pointermove', handleMove);
      handle.addEventListener('pointerup', handleUp);
      handle.addEventListener('pointercancel', handleUp);
    },
    [ids, onCommit, captureAndPlayFlip],
  );

  const onHandleKeyDown = useCallback(
    (id: string, event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      const fromIndex = ids.indexOf(id);
      const toIndex = event.key === 'ArrowUp' ? fromIndex - 1 : fromIndex + 1;
      if (fromIndex < 0 || toIndex < 0 || toIndex >= ids.length) return;

      // 鍵盤操作也套用同一套 FLIP 動畫，兩種操作方式的回饋才一致
      const playFlip = captureAndPlayFlip(null);
      setLandedId(id);
      window.setTimeout(() => setLandedId((current) => (current === id ? null : current)), LANDED_HIGHLIGHT_MS);
      onCommit(moveItem(ids, fromIndex, toIndex));
      requestAnimationFrame(playFlip);
    },
    [ids, onCommit, captureAndPlayFlip],
  );

  return { orderedIds, draggingId, landedId, onHandlePointerDown, onHandleKeyDown, registerItem };
}
