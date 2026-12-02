import { ALL_ORDER, CATS, accColorOf, topElo, winPct } from "./categories";
import type { ReviewReport } from "./categories";
import type { GameMeta } from "./openings";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function buildReportCard(reviewReport: ReviewReport, gameMeta: GameMeta | null, reviewEvals: number[] | null): HTMLCanvasElement {
  const { reviewData, accuracy: reviewAccuracy, categoryCounts: counts } = reviewReport as Required<Pick<ReviewReport, "reviewData" | "accuracy" | "categoryCounts">> & ReviewReport;
  const W = 720, H = 920, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#2c2825"); bg.addColorStop(1, "#1a1815");
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W * 0.75, 60, 10, W * 0.75, 60, 420);
  glow.addColorStop(0, "rgba(212,175,55,0.22)"); glow.addColorStop(1, "rgba(212,175,55,0)");
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  const tg = x.createLinearGradient(W * 0.2, 0, W * 0.8, 0); tg.addColorStop(0, "#d4af37"); tg.addColorStop(1, "#f0d060");
  x.textAlign = "center";
  x.font = "800 38px Georgia,serif"; x.fillStyle = tg;
  x.fillText("Nusantara Chess Game Review", W / 2, 66);
  x.font = "600 14px Georgia,serif"; x.fillStyle = "#b8b2a8";
  x.fillText("LAPORAN PERMAINAN", W / 2, 94);
  const wName = (gameMeta && gameMeta.white) || "Putih", bName = (gameMeta && gameMeta.black) || "Hitam";
  x.font = "700 24px Georgia,serif"; x.fillStyle = "#ffffff";
  x.fillText(`${wName}  vs  ${bName}`, W / 2, 148);
  let y = 176;
  if (gameMeta && gameMeta.result) { x.font = "600 16px Georgia,serif"; x.fillStyle = "#b8b2a8"; x.fillText(gameMeta.result, W / 2, y); y += 28; }
  if (gameMeta && gameMeta.opening) { x.font = "600 15px Georgia,serif"; x.fillStyle = "#d4af37"; x.fillText("‎  " + gameMeta.opening, W / 2, y); }
  const drawAcc = (cx: any, label: any, v: any) => {
    x.font = "600 15px Georgia,serif"; x.fillStyle = "#b8b2a8"; x.fillText(label, cx, 258);
    x.font = "800 44px Georgia,serif"; x.fillStyle = (v == null) ? "#b8b2a8" : accColorOf(v);
    x.fillText(v == null ? "—" : v.toFixed(1) + "%", cx, 306);
    const e = reviewReport.estimatedRating ? (label === "PUTIH" ? reviewReport.estimatedRating.w : reviewReport.estimatedRating.b) : null;
    x.font = "600 14px Georgia,serif"; x.fillStyle = "#b8b2a8";
    x.fillText(e == null ? "" : "≈ " + topElo(e) + " Elo", cx, 330);
  };
  drawAcc(W * 0.3, "PUTIH", reviewAccuracy && reviewAccuracy.w);
  drawAcc(W * 0.7, "HITAM", reviewAccuracy && reviewAccuracy.b);
  const cats = ALL_ORDER;
  let ty = 384;
  x.font = "700 13px Georgia,serif"; x.fillStyle = "#b8b2a8";
  x.textAlign = "right"; x.fillText("P", W - 190, ty); x.fillText("H", W - 120, ty);
  ty += 24;
  for (const ct of cats) {
    const m = CATS[ct];
    x.beginPath(); x.arc(190, ty - 5, 10, 0, 7); x.fillStyle = m.color; x.fill();
    x.font = "800 9px Georgia,serif"; x.fillStyle = "#fff"; x.textAlign = "center"; x.fillText(m.icon, 190, ty - 2);
    x.font = "600 15px Georgia,serif"; x.fillStyle = "#e8e4dc"; x.textAlign = "left"; x.fillText(m.label, 212, ty);
    x.font = "700 15px Georgia,serif"; x.fillStyle = m.color; x.textAlign = "right";
    x.fillText(String(counts.w[ct]), W - 190, ty); x.fillText(String(counts.b[ct]), W - 120, ty);
    ty += 26;
  }
  const gx = 60, gy = 650, gw = W - 120, gh = 160;
  x.fillStyle = "#100f0e"; x.fillRect(gx, gy, gw, gh);
  if (reviewEvals && reviewEvals.length > 1) {
    const n: any = reviewEvals.length;
    const px = (i: any) => gx + i / (n - 1) * gw, py = (cp: any) => gy + gh - (winPct(cp) / 100) * gh;
    x.beginPath(); x.moveTo(gx, gy + gh);
    for (let i = 0; i < n; i++) x.lineTo(px(i), py(reviewEvals[i]));
    x.lineTo(gx + gw, gy + gh); x.closePath();
    x.fillStyle = "rgba(221,208,178,0.92)"; x.fill();
    x.strokeStyle = "rgba(255,255,255,0.18)"; x.setLineDash([4, 4]);
    x.beginPath(); x.moveTo(gx, gy + gh / 2); x.lineTo(gx + gw, gy + gh / 2); x.stroke(); x.setLineDash([]);
    const DOT: Record<string, any> = { brilliant: 1, great: 1, inaccuracy: 1, mistake: 1, miss: 1, blunder: 1 };
    for (let i = 0; i < reviewData.length; i++) {
      const d = reviewData[i];
      if (d && DOT[d.cat]) {
        x.beginPath(); x.arc(px(i + 1), py(reviewEvals[i + 1]), 4.5, 0, 7);
        x.fillStyle = CATS[d.cat].color; x.fill();
        x.strokeStyle = "#262626"; x.lineWidth = 1.5; x.stroke();
      }
    }
  }
  x.textAlign = "center"; x.font = "600 14px Georgia,serif"; x.fillStyle = "#b8b2a8";
  x.fillText("Ulasan permainan catur gratis — Nusantara Chess Game Review", W / 2, H - 36);
  return c;
}

/** Posisi vertikal (0..1) kurva evaluasi untuk centipawn tertentu. */
export function chartMoveY(cp: number): number {
  if (Math.abs(cp) >= 90000) return cp > 0 ? 1 : 0;
  const raw = ((cp + 400) * (0.925 - 0.075)) / 800 + 0.075;
  return Math.min(Math.max(raw, 0.075), 0.925);
}
