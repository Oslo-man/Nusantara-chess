import type { RatingPoint } from "../../lib/runtime";
import { CATEGORY_LABEL, formatGameDate } from "./public-profile-format";

const W = 600;
const H = 220;
const PAD = { left: 44, right: 12, top: 16, bottom: 28 };
const GRID_STEPS = 4;

/** Grafik rating (SVG deklaratif). Gaya `.chart-*` ada di styles/features/profile. */
export function RatingChart({ points, category }: { points: RatingPoint[]; category: string }) {
  const enough = points.length >= 2;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  let body = null;
  let label: string | undefined;
  if (enough) {
    const ratings = points.map((p) => p.rating);
    let min = Math.min(...ratings);
    let max = Math.max(...ratings);
    if (min === max) {
      min -= 10;
      max += 10;
    }
    const pad = (max - min) * 0.1;
    min -= pad;
    max += pad;
    const xFor = (i: number) => PAD.left + (i / (points.length - 1)) * plotW;
    const yFor = (r: number) => PAD.top + plotH - ((r - min) / (max - min)) * plotH;
    const d = points.map((p, i) => (i === 0 ? "M" : "L") + xFor(i).toFixed(1) + "," + yFor(p.rating).toFixed(1)).join(" ");
    const last = points[points.length - 1];
    const lastX = xFor(points.length - 1);
    const lastY = yFor(last.rating);
    body = (
      <>
        {Array.from({ length: GRID_STEPS + 1 }, (_, i) => {
          const val = min + ((max - min) * i) / GRID_STEPS;
          const y = yFor(val);
          return (
            <g key={i}>
              <line x1={PAD.left} y1={y.toFixed(1)} x2={W - PAD.right} y2={y.toFixed(1)} className="chart-grid-line" />
              <text x={PAD.left - 8} y={(y + 4).toFixed(1)} className="chart-axis-label" textAnchor="end">{Math.round(val)}</text>
            </g>
          );
        })}
        <text x={PAD.left} y={H - 8} className="chart-axis-label" textAnchor="start">{formatGameDate(points[0].recordedAt)}</text>
        <text x={W - PAD.right} y={H - 8} className="chart-axis-label" textAnchor="end">{formatGameDate(last.recordedAt)}</text>
        <path d={d} className="chart-line" />
        <circle cx={lastX.toFixed(1)} cy={lastY.toFixed(1)} r="4" className="chart-last-point" />
        <text x={Math.min(lastX, W - PAD.right - 30)} y={Math.max(lastY - 10, PAD.top + 10)} className="chart-last-label" textAnchor="end">{last.rating}</text>
      </>
    );
    label =
      (CATEGORY_LABEL[category] || category) + ": rating bergerak dari " + points[0].rating +
      " menjadi " + last.rating + " dalam " + points.length + " perubahan tercatat.";
  }

  return (
    <div className="profile-chart-wrap">
      <svg
        id="ratingChart"
        className="profile-chart-svg"
        viewBox={"0 0 " + W + " " + H}
        preserveAspectRatio="none"
        role="img"
        aria-labelledby="chartTitleDesc"
        aria-label={label}
        style={{ display: enough ? "block" : "none" }}
      >
        {body}
      </svg>
      <p id="chartTitleDesc" className="sr-only">Grafik garis menunjukkan perkembangan rating dari waktu ke waktu.</p>
      <p className="profile-chart-empty" id="chartEmptyMsg" hidden={enough}>
        Belum ada riwayat rating untuk kategori ini — mainkan beberapa partai atau puzzle dulu.
      </p>
    </div>
  );
}
