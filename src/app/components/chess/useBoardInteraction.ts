import { useCallback, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { getPieceSvg } from "../../lib/runtime";
import type { ChessMove, ChessPiece } from "../../lib/runtime";

const DEFAULT_DRAG_THRESHOLD_PX = 6;

export interface DragView {
  idx: number;
  pointerType: string;
  x: number;
  y: number;
  size: number;
  pieceHtml: string;
}

interface Options {
  /** papan menerima input (mis. false saat terkunci / bukan giliran pemain) */
  enabled: boolean;
  pieceAt: (idx: number) => ChessPiece | null;
  /** bidak di kotak ini boleh dipilih/diseret */
  canPick: (idx: number) => boolean;
  legalMovesFrom: (idx: number) => ChessMove[];
  /** dipanggil saat langkah dipilih (klik-klik, seret, atau keyboard); seleksi dibersihkan otomatis */
  onMove: (move: ChessMove) => void;
  /** selektor kotak (default memakai class awalan papan) */
  squareSelector: string;
  /** klik bidak yang sudah terpilih (tanpa menyeret) membatalkan pilihan */
  toggleOnReselect?: boolean;
  /** lepas seretan di kotak tak valid: pilih bidak sendiri di sana, selain itu bersihkan pilihan */
  dropRetarget?: boolean;
  /** dipanggil tiap pilihan berubah (indeks kotak, atau null saat dibersihkan) */
  onSelectionChange?: (idx: number | null) => void;
  /** jarak seret minimum (piksel) sebelum dianggap menyeret */
  dragThreshold?: number;
}

const isQueenOrPlain = (m: ChessMove, idx: number) => m.to === idx && (!m.promotion || m.promotion === "q");

function squareIdxFromPoint(selector: string, x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const sq = el && el.closest ? (el.closest(selector) as HTMLElement | null) : null;
  return sq && sq.dataset.idx != null ? parseInt(sq.dataset.idx, 10) : null;
}

/**
 * Interaksi papan catur yang dipakai bersama: pilih lalu klik tujuan, seret bidak, dan keyboard.
 * Hook ini hanya memegang seleksi/seret; aturan permainan tetap milik pemanggil lewat callback.
 */
export function useBoardInteraction({ enabled, pieceAt, canPick, legalMovesFrom, onMove, squareSelector, toggleOnReselect, dropRetarget, onSelectionChange, dragThreshold }: Options) {
  const [selected, setSelected] = useState<number | null>(null);
  const [legal, setLegal] = useState<ChessMove[]>([]);
  const [viaKeyboard, setViaKeyboard] = useState(false);
  const [drag, setDrag] = useState<DragView | null>(null);
  const dragRef = useRef<{ idx: number; startX: number; startY: number; pointerId: number; active: boolean; wasSelected: boolean; pointerType: string } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const notify = useRef(onSelectionChange);
  notify.current = onSelectionChange;

  const clear = useCallback(() => {
    setSelected(null);
    setLegal([]);
    setViaKeyboard(false);
    dragRef.current = null;
    setDrag(null);
    if (notify.current) notify.current(null);
  }, []);

  const drop = () => {
    setSelected(null);
    setLegal([]);
    if (notify.current) notify.current(null);
  };

  const pick = (idx: number, keyboard: boolean) => {
    if (canPick(idx)) {
      setSelected(idx);
      setLegal(legalMovesFrom(idx));
      if (notify.current) notify.current(idx);
    } else {
      drop();
    }
    setViaKeyboard(keyboard);
  };

  const commit = (move: ChessMove) => {
    clear();
    onMove(move);
  };

  const targetFor = (idx: number) => legal.find((m) => isQueenOrPlain(m, idx));

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!enabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    const idx = squareIdxFromPoint(squareSelector, e.clientX, e.clientY);
    if (idx == null) return;
    const target = selected != null ? targetFor(idx) : undefined;
    if (target) return commit(target);
    if (canPick(idx)) {
      const wasSelected = selected === idx;
      if (!wasSelected) pick(idx, false);
      dragRef.current = { idx, startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, active: false, wasSelected, pointerType: e.pointerType };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* abaikan */
      }
    } else {
      drop();
      setViaKeyboard(false);
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < (dragThreshold || DEFAULT_DRAG_THRESHOLD_PX)) return;
      d.active = true;
    }
    const board = boardRef.current;
    const size = board ? board.getBoundingClientRect().width / 8 : 40;
    const piece = pieceAt(d.idx);
    const pieceHtml = piece ? getPieceSvg()[piece.color + piece.type] || "" : "";
    setDrag({ idx: d.idx, pointerType: d.pointerType, x: e.clientX, y: e.clientY, size, pieceHtml });
  };

  const endDrag = () => {
    dragRef.current = null;
    setDrag(null);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const wasActive = d.active;
    endDrag();
    if (!wasActive) {
      // klik tanpa seret pada bidak yang sudah terpilih: batalkan pilihan
      if (toggleOnReselect && d.wasSelected) drop();
      return;
    }
    const idx = squareIdxFromPoint(squareSelector, e.clientX, e.clientY);
    const move = idx == null ? undefined : targetFor(idx);
    if (move) return commit(move);
    if (dropRetarget && idx != null && idx !== d.idx) {
      if (canPick(idx)) pick(idx, false);
      else drop();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && selected != null) {
      drop();
      return;
    }
    const sq = (e.target as HTMLElement).closest(squareSelector) as HTMLElement | null;
    if (!sq || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    if (!enabled) return;
    const idx = parseInt(sq.dataset.idx || "", 10);
    const target = selected != null ? targetFor(idx) : undefined;
    if (target) return commit(target);
    if (selected === idx) drop();
    else pick(idx, true);
  };

  return {
    selected,
    legal,
    viaKeyboard,
    drag,
    boardRef,
    clear,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: endDrag, onKeyDown }
  };
}

export type BoardInteraction = ReturnType<typeof useBoardInteraction>;
