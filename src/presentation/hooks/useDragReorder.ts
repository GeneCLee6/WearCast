import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * useDragReorder：清單拖曳排序的互動邏輯（Presentation 層的 UI 關注點）。
 *
 * 互動模型（沒有拖曳把手，整張卡片就是操作對象）：
 *   - 輕點卡片 → 開啟該城市的詳細頁。
 *   - 按住卡片不放（或按住後拖動）→ 進入拖曳，卡片跟著指標走、其他卡片讓位、放開落定。
 * 這是最直觀的做法：使用者不需要先瞄準一個小小的把手圖示。
 *
 * 為什麼自己寫而不裝 dnd 套件（KISS，見 RULES.md 第 3 節）：
 * 需求只有「單一垂直清單、最多十幾筆」，用 Pointer Events + FLIP 就能完成，
 * 不值得為此引入 dnd-kit / react-beautiful-dnd 這類數十 KB 的相依套件。
 *
 * ---- 三個容易踩雷、必須這樣寫的地方 ----
 *
 * 1) 不使用 setPointerCapture，監聽器一律掛在 window。
 *    先前版本把 capture 設在把手元素上，但 React 換位時會搬動該 DOM 節點，
 *    瀏覽器因此送出 lostpointercapture，拖曳會在拖到一半時自己結束（卡片「自己掉下去」）。
 *    掛在 window 上就完全不受 DOM 重排影響。
 *
 * 2) 點擊與拖曳的區分。
 *    按下後先進入「待定」狀態；滑鼠移動超過門檻、或按住超過長按時間，才真正進入拖曳。
 *    在此之前放開＝一次單純的點擊，交給卡片自己的 onClick 開詳細頁。
 *    真的拖過之後要吃掉隨後的 click，否則放開手的瞬間會誤觸開啟詳細頁。
 *
 * 3) 觸控不可以用 touch-action: none。
 *    那會讓整個清單在手機上無法用手指滑動捲頁。因此觸控只允許「長按」啟動拖曳：
 *    長按前先移動視為捲動意圖，直接取消待定；長按成立之後才以非被動的 touchmove
 *    preventDefault 攔下捲動（此時使用者手指沒動過，捲動尚未開始，攔得住）。
 *
 * 動態回饋（DESIGN.md 第 7 節）：
 *   拿起＝放大、加深陰影、微傾；跟隨＝把指標位移寫進 CSS 變數 --drag-y；
 *   讓位＝其他卡片用 FLIP 滑到新位置；放下＝位移歸零滑回定位後短暫高亮。
 *   全部包在 prefers-reduced-motion 判斷內。
 *
 * 落點判斷用「拖曳開始時量好的格子座標」而不是即時 getBoundingClientRect：
 * 其他卡片在 FLIP 動畫進行中，即時量到的是動畫中間值，會造成落點反覆橫跳。
 *
 * 狀態設計：唯一的真實來源是呼叫端傳進來的 `ids`（最終來自 Domain 的 ManageFavoriteCities）。
 * 只有「拖曳進行中」才會有一份暫時的本地順序（dragOrder），放手後即清空並交回呼叫端提交。
 */

const FLIP_DURATION_MS = 260;
const SETTLE_DURATION_MS = 260;
const LANDED_HIGHLIGHT_MS = 520;
/** 按住多久算「長按」，觸控唯一的啟動方式 */
const LONG_PRESS_MS = 220;
/** 滑鼠移動超過幾 px 就視為要拖曳（避免手抖把點擊變成拖曳） */
const ACTIVATE_DISTANCE_PX = 6;
/** 拖曳結束後多久內的 click 要吃掉 */
const CLICK_SUPPRESS_MS = 320;

export interface DragReorderApi {
  /** 目前畫面上要呈現的順序（拖曳過程中會即時變動） */
  orderedIds: string[];
  /** 正在被拖曳的項目 id，供樣式使用 */
  draggingId: string | null;
  /** 剛放下的項目 id，用來播放短暫的落地高亮 */
  landedId: string | null;
  /** 綁在整張卡片外層的 onPointerDown */
  onCardPointerDown: (id: string, event: React.PointerEvent<HTMLElement>) => void;
  /** 綁在卡片外層的 onClickCapture：把拖曳後的誤觸點擊吃掉 */
  onCardClickCapture: (event: React.MouseEvent<HTMLElement>) => void;
  /** 鍵盤替代操作：Alt + ↑/↓ 移動，提供不能拖曳時的替代方式 */
  onCardKeyDown: (id: string, event: React.KeyboardEvent<HTMLElement>) => void;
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
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);

  const itemRefs = useRef(new Map<string, HTMLElement>());
  const liveOrder = useRef<string[]>(ids);
  /** 拖曳結束的時間戳，用來判斷緊接著的 click 是不是拖曳的殘留 */
  const draggedAt = useRef(0);
  /** 目前這輪按下所註冊的清理函式；元件卸載或下一次按下時呼叫 */
  const cleanupRef = useRef<(() => void) | null>(null);

  const orderedIds = dragOrder ?? ids;

  const registerItem = useCallback((id: string, element: HTMLElement | null) => {
    if (element) itemRefs.current.set(id, element);
    else itemRefs.current.delete(id);
  }, []);

  // 元件卸載時務必解除 window 上的監聽器，否則會外洩並在已卸載的元件上 setState
  useEffect(() => () => cleanupRef.current?.(), []);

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

        element.style.transition = 'none';
        element.style.transform = `translateY(${delta}px)`;

        requestAnimationFrame(() => {
          element.style.transition = `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
          element.style.transform = '';
          // 動畫結束後把 inline transition 清掉交還給 CSS，否則它會一直用較高的
          // 優先權蓋過樣式表（連 .city-row--dragging 的 transition: none 都壓不過）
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
      // 刪除鈕不該啟動拖曳
      if ((event.target as HTMLElement).closest('.city-card__remove')) return;

      const dragged = itemRefs.current.get(id);
      if (!dragged) return;

      cleanupRef.current?.();

      // 清掉任何殘留的拖曳位移（例如上一次拖曳被系統中斷沒收到 pointerup）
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
        // 用「未套用 transform 的版面位置」計算，才不會被換位時 React 尚未搬好
        // DOM 的時間差、或拿起時的 scale/rotate 污染（見檔案頂部說明）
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

        // 以 inline style 關閉 transition，不依賴 class 何時被 React 套上，
        // 否則第一次移動還在 transition 期間，卡片起步會慢半拍
        dragged.style.transition = 'none';
        setDragOrder(liveOrder.current);
        setDraggingId(id);
        setLandedId(null);
        follow(clientY);
      };

      // 用 const arrow 而非 function 宣告：hoisted 的 function 會讓 TypeScript
      // 放棄對外層 `dragged` 的 narrowing（理論上可在初始化前被呼叫）。
      // onMove 不呼叫它，因此也不需要提升。
      const finish = (commit: boolean) => {
        window.clearTimeout(longPressTimer);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('touchmove', blockTouchScroll);
        cleanupRef.current = null;

        if (!active) return; // 從未進入拖曳＝這是一次點擊，什麼都不用做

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
          // 位移歸零，卡片沿著 CSS 的彈性曲線滑回自己的格子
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
          // 觸控：長按成立前就移動，代表使用者想捲動清單，直接放棄這次拖曳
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

        // 落點 = 卡片中心（也就是指標）目前壓在哪一個格子上。
        // 不用「越過幾條中線」來數，那會把卡片自己的中線也算進去。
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
      // 非被動，才有辦法 preventDefault 擋下捲動
      window.addEventListener('touchmove', blockTouchScroll, { passive: false });
      cleanupRef.current = () => finish(false);

      longPressTimer = window.setTimeout(() => activate(startY), LONG_PRESS_MS);
    },
    [onCommit, captureAndPlayFlip],
  );

  /** 剛拖曳完的那一下 click 是放開手指的副作用，不該被當成「點擊卡片開詳細頁」 */
  const onCardClickCapture = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (Date.now() - draggedAt.current < CLICK_SUPPRESS_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, []);

  const onCardKeyDown = useCallback(
    (id: string, event: React.KeyboardEvent<HTMLElement>) => {
      // 需要 Alt，否則會吃掉方向鍵在清單中移動焦點的一般行為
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

  // 外部順序變動時同步 liveOrder，否則下一次拖曳會以過期的順序起算
  useEffect(() => {
    if (dragOrder === null) liveOrder.current = ids;
  }, [ids, dragOrder]);

  return { orderedIds, draggingId, landedId, onCardPointerDown, onCardClickCapture, onCardKeyDown, registerItem };
}
