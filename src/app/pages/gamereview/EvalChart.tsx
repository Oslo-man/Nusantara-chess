import { useEffect, useRef, useState } from "react";
import { importantCat, lastBookIndex } from "../../lib/review/categories";
import { chartMoveY } from "../../lib/review/report-card";
import { useReviewCtx } from "./ReviewContext";

const H = 96;

/** Grafik evaluasi permainan (jalur utama): klik/seret untuk melompat ke langkah, titik = langkah penting. */
export function EvalChart() {
  const { controller, state } = useReviewCtx();
  const boxRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const evals = state.evals;
  const report = state.report;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setW(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [report]);

  const ok = !!report && !!evals && evals.length >= 2;
  const n = ok ? (evals as number[]).length - 1 : 0;
  const indexAt = (clientX: number) => {
    const r = (boxRef.current as HTMLDivElement).getBoundingClientRect();
    return Math.max(0, Math.min(n, Math.round((clientX - r.left) / (r.width / n))));
  };

  let svg: React.ReactNode = null;
  if (ok && w >= 10 && report && evals) {
    const X = (i: number) => (i / n) * w, Y = (i: number) => H * (1 - chartMoveY(evals[i]));
    let d = `M 0 ${H * 0.5}`;
    for (let i = 0; i <= n; i++) d += ` L ${X(i).toFixed(2)} ${Y(i).toFixed(2)}`;
    d += ` L ${w} ${H} L 0 ${H}`;
    const data = report.reviewData || [];
    const onMain = state.curMain;
    const p = Math.max(0, Math.min(n, state.ply));
    const rd = onMain && p > 0 ? data[p - 1] : null;
    const curColor = rd && rd.cat !== "forced" ? `var(--h-${rd.cat})` : "var(--h-forced)";
    const lastBook = lastBookIndex(data);
    const dots: React.ReactNode[] = [];
    for (let i = 1; i <= n; i++) {
      const cat = importantCat(data, i - 1, lastBook);
      if (cat) dots.push(<circle key={i} cx={X(i).toFixed(2)} cy={Y(i).toFixed(2)} r="5" fill={`var(--h-${cat})`} />);
      else if (onMain && i === p) dots.push(<circle key={i} cx={X(i).toFixed(2)} cy={Y(i).toFixed(2)} r="5" fill={curColor} />);
    }
    svg = (
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Grafik evaluasi permainan">
        <path fill="#ffffff" d={d} />
        <line x1="0" y1={H / 2} x2={w} y2={H / 2} stroke="#939291" strokeOpacity=".75" strokeWidth="2" />
        {hover !== null && <line x1={X(hover)} y1={H} x2={X(hover)} y2="0" stroke="#939291" strokeOpacity=".5" strokeWidth="2" />}
        {onMain && p > 0 && <line x1={X(p)} y1={H} x2={X(p)} y2="0" stroke={curColor} strokeWidth="4" />}
        {dots}
      </svg>
    );
  }
  return (
    <div
      className="bc-chart"
      data-chart="moves"
      ref={boxRef}
      onPointerMove={(e) => {
        if (ok && e.pointerType !== "touch") setHover(indexAt(e.clientX));
      }}
      onPointerLeave={() => setHover(null)}
      onClick={(e) => {
        if (!ok || !controller) return;
        const i = indexAt(e.clientX);
        if (i !== state.ply || !state.curMain) controller.gotoPly(i);
      }}
    >
      {svg}
    </div>
  );
}
