import { useCallback, useRef, useState } from 'react';

/**
 * useDragReorder：清單拖曳排序的互動邏輯（Presentation 層的 UI 關注點）。
 *
 * 互動模型是「把卡片抓起來、跟著游標移動、拖到位置再放下」（Jira / Trello 那種），
 * 而不是卡片留在原格子只做換位。被拖曳的卡片會實際跟著指標走，其他卡片讓出空位。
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
 *   1. 拿起：卡片放大、加深陰影、微傾（.city-row--dragging），並脫離文件流的視覺層級。
 *   2. 跟隨：每次 pointermove 都把「指標位置 − 抓取時的手指偏移」換算成位移，
 *      寫進 CSS 變數 --drag-y。卡片因此永遠貼在游標下方，不會飄移。
 *   3. 讓位：其他卡片用 FLIP 技巧「滑」到新位置，而不是瞬間跳位。
 *      FLIP = First（記錄舊位置）→ Last（DOM 更新後量新位置）→ Invert（先用 transform 拉回舊位置）
 *      → Play（移除 transform 讓它動畫到新位置）。只動 transform，不觸發版面重排，效能好。
 *   4. 放下：移除 dragging 樣式並把 --drag-y 歸零，卡片以彈性曲線滑回它的格子，
 *      再加一段短暫高亮（.city-row--landed）提示「這張卡片剛剛被移動」。
 * 以上動畫全部包在 prefers-reduced-motion 的判斷內，使用者要求減少動態時不會播放。
 *
 * 落點判斷為什麼用「拖曳開始時量好的格子座標」而不是即時的 getBoundingClientRect：
 * 其他卡片在 FLIP 動畫進行中，即時量到的是動畫中間值，會造成落點反覆橫跳（抖動）。
 * 格子的幾何在拖曳期間是固定的，用它判斷穩定且不會與動畫互相回饋。
 *
 * 狀態設計：唯一的真實來源是呼叫端傳進來的 `ids`（最終來自 Domain 的 ManageFavoriteCities）。
 * 只有「拖曳進行中」才會有一份暫時的本地順序（dragOrder），放手後即清空並交回呼叫端提交。
 */

const FLIP_DURATION_MS = 260;
const SETTLE_DURATION_MS = 260;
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

/** 拖曳開始時量到的「格子」幾何。索引即為清單位置，拖曳期間不變。 */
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
        if (id === exceptId) return; // 被拖曳的那張由 --drag-y 跟著指標走，不參與 FLIP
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

          // 動畫結束後把 inline transition 清掉，交還給 CSS。
          // 不清的話這條 inline 宣告會一直用較高的優先權蓋過樣式表，
          // 連 .city-row--dragging 的 transition: none 都壓不過它。
          window.setTimeout(() => {
            element.style.transition = '';
          }, FLIP_DURATION_MS);
        });
      });
    };
  }, []);

  const onHandlePointerDown = useCallback(
    (id: string, event: React.PointerEvent<HTMLElement>) => {
      // 只處理主要按鍵/單指觸控，避免右鍵或多指手勢誤觸
      if (event.button !== 0) return;

      const dragged = itemRefs.current.get(id);
      if (!dragged) return;
      event.preventDefault();

      // 量下每個「格子」的位置。拖曳期間卡片會在格子之間移動，但格子本身不動，
      // 因此用它判斷落點不會被 FLIP 動畫干擾。
      const slots: Slot[] = ids.map((cid) => {
        const rect = itemRefs.current.get(cid)?.getBoundingClientRect();
        const top = rect?.top ?? 0;
        const height = rect?.height ?? 0;
        return { top, bottom: top + height };
      });

      // 手指/游標按在卡片內的相對位置。跟隨時要扣掉它，卡片才不會跳到指標正上方。
      const grabOffsetY = event.clientY - dragged.getBoundingClientRect().top;

      // 清掉任何殘留的拖曳位移。若前一次拖曳沒有正常收到 pointerup
      // （指標離開視窗、pointer capture 被系統搶走等），卡片會留著位移永久歪掉。
      itemRefs.current.forEach((element) => {
        element.style.removeProperty('--drag-y');
        element.style.transition = '';
      });

      // 直接以 inline style 關閉 transition，不依賴 .city-row--dragging 類別何時被 React 套上。
      // 否則第一次 pointermove 可能還在 transition 生效期間，卡片起步會慢半拍追不上游標。
      dragged.style.transition = 'none';

      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      liveOrder.current = ids;
      setDragOrder(ids);
      setDraggingId(id);
      setLandedId(null);

      /**
       * 把卡片挪到「指標所在的位置」——這就是 Jira 式拖曳的核心。
       *
       * 位移是相對於卡片「自己目前的版面位置」計算，而不是查 slots 表。
       * 原因：換位之後 liveOrder 是同步更新的，但 React 要到下一次繪製才會把 DOM 節點
       * 搬到新格子。若此時就用新格子的座標換算，卡片會在那一影格往上/下暴衝一整格。
       *
       * offsetTop 取的是「未套用 transform 的版面位置」，因此不會被拿起時的 scale/rotate
       * 或自己正在套用的位移污染，量到多少就是多少，天然自我校正。
       */
      const follow = (clientY: number) => {
        const offsetParent = dragged.offsetParent as HTMLElement | null;
        const layoutTop = offsetParent
          ? offsetParent.getBoundingClientRect().top + dragged.offsetTop
          : (slots[liveOrder.current.indexOf(id)]?.top ?? dragged.getBoundingClientRect().top);
        dragged.style.setProperty('--drag-y', `${clientY - grabOffsetY - layoutTop}px`);
      };

      follow(event.clientY);

      const handleMove = (moveEvent: PointerEvent) => {
        follow(moveEvent.clientY);

        const current = liveOrder.current;
        const fromIndex = current.indexOf(id);
        if (fromIndex < 0) return;

        // 落點 = 卡片中心（也就是指標）目前壓在哪一個格子上。
        // 不用「越過幾條中線」來數，那會把卡片自己的中線也算進去，
        // 造成只在原地微動就提前換位、以及往下拖時多跳一格。
        let targetIndex = slots.findIndex((slot) => moveEvent.clientY < slot.bottom);
        if (targetIndex < 0) targetIndex = slots.length - 1;
        targetIndex = Math.min(targetIndex, current.length - 1);

        if (targetIndex !== fromIndex) {
          const playFlip = captureAndPlayFlip(id);
          const next = moveItem(current, fromIndex, targetIndex);
          liveOrder.current = next;
          setDragOrder(next);
          // React 更新 DOM 後才播放 FLIP，並依新的格子重算跟隨位移，
          // 否則卡片會在換格的那一影格閃一下
          requestAnimationFrame(() => {
            playFlip();
            follow(moveEvent.clientY);
          });
        }
      };

      const handleUp = () => {
        handle.removeEventListener('pointermove', handleMove);
        handle.removeEventListener('pointerup', handleUp);
        handle.removeEventListener('pointercancel', handleUp);
        handle.removeEventListener('lostpointercapture', handleUp);

        // 先提交順序：此時卡片已經在正確的格子上，--drag-y 只是相對該格的偏移，
        // 歸零就會沿著彈性曲線滑回定位。
        onCommit(liveOrder.current);
        setDragOrder(null);
        setDraggingId(null);
        setLandedId(id);

        if (prefersReducedMotion()) {
          dragged.style.transition = '';
          dragged.style.removeProperty('--drag-y');
        } else {
          // 還原 transition（交還給 CSS），再把位移歸零，卡片就會滑回自己的格子
          dragged.style.transition = '';
          dragged.style.setProperty('--drag-y', '0px');
          window.setTimeout(() => {
            dragged.style.removeProperty('--drag-y');
          }, SETTLE_DURATION_MS);
        }

        window.setTimeout(() => setLandedId((current) => (current === id ? null : current)), LANDED_HIGHLIGHT_MS);
      };

      handle.addEventListener('pointermove', handleMove);
      handle.addEventListener('pointerup', handleUp);
      handle.addEventListener('pointercancel', handleUp);
      // 保險：pointer capture 若被系統收走（切換視窗、觸控被手勢接管），
      // pointerup 不會送達，沒有這一條就會留下孤兒狀態。
      handle.addEventListener('lostpointercapture', handleUp);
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
