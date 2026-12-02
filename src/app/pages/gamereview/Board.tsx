import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBoardInteraction } from "../../components/chess/useBoardInteraction";
import type { ChessMove } from "../../lib/runtime";
import { CATS, FILES, HL } from "../../lib/review/categories";
import type { Cat } from "../../lib/review/categories";
import { CatIcon } from "./CatIcon";
import { useReviewCtx } from "./ReviewContext";

const PIECE_BASE = "/images/bc/pieces/";
const sqName = (idx: number) => FILES[idx % 8] + (8 - Math.floor(idx / 8));
const sqIdx = (sq: string) => (8 - Number(sq[1])) * 8 + FILES.indexOf(sq[0]);

function PieceImg({ color, type }: { color: string; type: string }) {
  return <img className="piece-img" src={PIECE_BASE + color + type.toUpperCase() + ".svg"} alt="" draggable={false} decoding="async" />;
}

interface Ghost {
  sq: string;
  color: string;
  type: string;
  left: number;
  top: number;
  w: number;
  dx: number;
  dy: number;
}

function sqToXY(sq: string, flipped: boolean) {
  let f = FILES.indexOf(sq[0]);
  let r = 8 - Number(sq[1]);
  if (flipped) {
    f = 7 - f;
    r = 7 - r;
  }
  return { x: f + 0.5, y: r + 0.5 };
}

function arrowPoints(p1: { x: number; y: number }, p2: { x: number; y: number }, shaft: number, headLen: number, headHalf: number) {
  const dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const sx = p1.x + ux * 0.18, sy = p1.y + uy * 0.18;
  const ex = p2.x - ux * 0.1, ey = p2.y - uy * 0.1;
  const bx = ex - ux * headLen, by = ey - uy * headLen;
  const pts = [
    [sx + nx * shaft, sy + ny * shaft], [bx + nx * shaft, by + ny * shaft], [bx + nx * headHalf, by + ny * headHalf],
    [ex, ey], [bx - nx * headHalf, by - ny * headHalf], [bx - nx * shaft, by - ny * shaft], [sx - nx * shaft, sy - ny * shaft]
  ];
  return pts.map((q) => q[0].toFixed(3) + "," + q[1].toFixed(3)).join(" ");
}

const PROMO_NAMES: Record<string, string> = { q: "Menteri", r: "Benteng", b: "Gajah", n: "Kuda" };

export function Board() {
  const { controller, state } = useReviewCtx();
  const flipped = state.flipped;
  const draggedRef = useRef(false);
  const [cellPx, setCellPx] = useState(0);
  const [ghosts, setGhosts] = useState<{ items: Ghost[]; go: boolean } | null>(null);

  const interaction = useBoardInteraction({
    enabled: !!controller,
    pieceAt: (idx) => state.board[Math.floor(idx / 8)]?.[idx % 8] || null,
    canPick: (idx) => !!controller && controller.canPick(sqName(idx)),
    legalMovesFrom: (idx) => (controller ? controller.legalTargets(sqName(idx)).map((t) => ({ from: idx, to: sqIdx(t.to), capture: t.capture }) as ChessMove) : []),
    onMove: (m) => {
      if (controller) controller.tryMove(sqName(m.from), sqName(m.to), !draggedRef.current);
    },
    onSelectionChange: (idx) => {
      if (idx !== null && controller) controller.touchBoard();
    },
    squareSelector: ".sq"
  });
  draggedRef.current = !!interaction.drag;
  const boardRef = interaction.boardRef;
  const clearSelection = interaction.clear;

  // Posisi berubah (navigasi, langkah, game baru): buang pilihan.
  useEffect(() => {
    clearSelection();
  }, [state.fen, state.curId, clearSelection]);

  // Ukuran kotak untuk lencana penilaian.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const measure = () => setCellPx(el.getBoundingClientRect().width / 8);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [boardRef]);

  // Animasi gerak bidak: bidak bayangan meluncur dari kotak asal ke tujuan.
  useEffect(() => {
    const a = state.anim;
    const board = boardRef.current;
    if (!a || !board) return;
    const items: Ghost[] = [];
    for (const it of [{ from: a.from, to: a.to }, ...(a.extra ? [a.extra] : [])]) {
      const fromEl = board.querySelector(`[data-sq="${it.from}"]`);
      const toEl = board.querySelector(`[data-sq="${it.to}"]`);
      const cell = state.board[8 - Number(it.to[1])]?.[FILES.indexOf(it.to[0])];
      if (!fromEl || !toEl || !cell) continue;
      const A = fromEl.getBoundingClientRect(), B = toEl.getBoundingClientRect();
      items.push({ sq: it.to, color: cell.color, type: cell.type, left: A.left, top: A.top, w: A.width, dx: B.left - A.left, dy: B.top - A.top });
    }
    if (!items.length) return;
    setGhosts({ items, go: false });
    const raf = requestAnimationFrame(() => setGhosts((g) => (g ? { ...g, go: true } : g)));
    const t = setTimeout(() => setGhosts(null), 200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      setGhosts(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya saat animasi baru
  }, [state.anim]);

  // Lencana penilaian: ulasan (game dimuat) atau penilaian langsung (setelah langkah sendiri).
  let badge: { sq: string; cat: Cat } | null = null;
  const rd = state.report ? state.report.reviewData[state.ply - 1] : null;
  if (rd && state.loadedMode && state.curMain && state.ply > 0 && state.lastMove) badge = { sq: state.lastMove.to, cat: rd.cat };
  else if (state.liveBadge && !state.loadedMode) badge = state.liveBadge;
  const hl = badge ? HL[badge.cat] : null;

  const hidden = new Set((ghosts ? ghosts.items : []).map((g) => g.sq));
  const order = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cells: React.ReactNode[] = [];
  for (const r of order) {
    for (const f of order) {
      const sq = FILES[f] + (8 - r);
      const idx = r * 8 + f;
      const cell = state.board[r]?.[f] || null;
      const cls = ["sq", (r + f) % 2 === 1 ? "d" : "l"];
      const isLast = !!state.lastMove && (state.lastMove.from === sq || state.lastMove.to === sq);
      if (isLast) cls.push("lastmove");
      if (interaction.selected === idx) cls.push("sel");
      const legal = interaction.legal.find((m) => m.to === idx);
      const bs = Math.max(20, Math.round(cellPx * 0.4));
      const edgeRight = f === 7, edgeTop = r === 0;
      cells.push(
        <div key={sq} className={cls.join(" ")} data-sq={sq} data-idx={idx} style={isLast && hl ? ({ "--hl": hl } as React.CSSProperties) : undefined}>
          {cell && (
            <span className={"piece " + cell.color} style={interaction.drag && interaction.drag.idx === idx ? { opacity: 0.25 } : hidden.has(sq) ? { visibility: "hidden" } : undefined}>
              <PieceImg color={cell.color} type={cell.type} />
            </span>
          )}
          {(flipped ? r === 0 : r === 7) && <span className="coord file">{FILES[f]}</span>}
          {(flipped ? f === 7 : f === 0) && <span className="coord rank">{8 - r}</span>}
          {legal && <span className={legal.capture || cell ? "ring" : "dot"} />}
          {badge && badge.sq === sq && CATS[badge.cat] && (
            <CatIcon cat={badge.cat} className="movebadge" size={bs} style={{ minWidth: bs, top: edgeTop ? 2 : Math.round(-bs * 0.35), right: edgeRight ? 2 : Math.round(-bs * 0.35) }} />
          )}
        </div>
      );
    }
  }

  const promo = state.promo;
  let promoStyle: React.CSSProperties | undefined;
  if (promo) {
    let col = FILES.indexOf(promo.to[0]);
    if (flipped) col = 7 - col;
    let row = 8 - Number(promo.to[1]);
    if (flipped) row = 7 - row;
    const top = row === 0;
    promoStyle = { left: col * 12.5 + "%", top: top ? "0" : "auto", bottom: top ? "auto" : "0", flexDirection: top ? "column" : "column-reverse" };
  }

  return (
    <div className="bc-boardbox" id="boardBox">
      <div id="board" ref={boardRef} style={{ touchAction: "none" }} onContextMenu={(e) => e.preventDefault()} {...interaction.handlers}>
        {cells}
      </div>
      <svg id="arrowsvg" viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true">
        {(state.arrows || [])
          .filter((a) => a.uci.length >= 4)
          .slice(0, 5)
          .map((a, k) => (
            <polygon
              key={a.uci + k}
              points={arrowPoints(sqToXY(a.uci.slice(0, 2), flipped), sqToXY(a.uci.slice(2, 4), flipped), 0.08, 0.34, 0.2)}
              fill={k === 0 ? "var(--arrow-best,#9fcf3f)" : "var(--arrow-normal,#ffaa00)"}
              opacity="0.65"
            />
          ))
          .reverse()}
      </svg>
      <div className="bc-promo" id="promoPicker" hidden={!promo} style={promoStyle}>
        {promo &&
          ["q", "r", "b", "n"].map((t) => (
            <button key={t} type="button" data-p={t} aria-label={"Promosi ke " + PROMO_NAMES[t]} title={PROMO_NAMES[t]} onClick={() => controller && controller.choosePromotion(t)}>
              <PieceImg color={state.turn} type={t} />
            </button>
          ))}
        {promo && (
          <button type="button" className="bc-promo-x" data-p="" aria-label="Batal" onClick={() => controller && controller.choosePromotion(null)}>
            ✕
          </button>
        )}
      </div>
      {interaction.drag &&
        createPortal(
          (() => {
            const p = state.board[Math.floor(interaction.drag.idx / 8)]?.[interaction.drag.idx % 8];
            return p ? (
              <span
                className={"piece " + p.color + " drag-clone"}
                style={{ pointerEvents: "none", left: interaction.drag.x - interaction.drag.size / 2, top: interaction.drag.y - interaction.drag.size / 2, width: interaction.drag.size, height: interaction.drag.size, fontSize: interaction.drag.size * 0.82 }}
              >
                <PieceImg color={p.color} type={p.type} />
              </span>
            ) : null;
          })(),
          document.body
        )}
      {ghosts &&
        createPortal(
          ghosts.items.map((g) => (
            <span
              key={g.sq}
              className={"piece " + g.color + " anim-piece"}
              style={{ pointerEvents: "none", left: g.left, top: g.top, width: g.w, height: g.w, fontSize: g.w * 0.82, transform: ghosts.go ? `translate(${g.dx}px,${g.dy}px)` : undefined }}
            >
              <PieceImg color={g.color} type={g.type} />
            </span>
          )),
          document.body
        )}
    </div>
  );
}
