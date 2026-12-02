import { buildReportCard } from "../../lib/review/report-card";
import type { ReviewController } from "../../lib/review/review-controller";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyPgn(c: ReviewController): Promise<void> {
  if (!c.hasMoves) return c.toast("Belum ada langkah untuk disalin", true);
  const pgn = c.buildPgn();
  if (await copyText(pgn)) return c.toast("PGN disalin ke clipboard");
  c.toast("Gagal menyalin PGN", true);
  window.prompt("Gagal menyalin otomatis. Salin PGN manual dari sini:", pgn);
}

export async function sharePgn(c: ReviewController): Promise<void> {
  if (!c.hasMoves) return c.toast("Belum ada langkah untuk dibagikan", true);
  const pgn = c.buildPgn();
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (typeof nav.share === "function") {
    try {
      const file = typeof File === "function" ? new File([pgn], "nusantarachess.pgn", { type: "application/x-chess-pgn" }) : null;
      const data = file && typeof nav.canShare === "function" && nav.canShare({ files: [file] }) ? { files: [file], title: "PGN NusantaraChess" } : { title: "PGN NusantaraChess", text: pgn };
      await nav.share(data);
      return;
    } catch (e) {
      if (e && (e as Error).name === "AbortError") return;
    }
  }
  try {
    download(new Blob([pgn], { type: "application/x-chess-pgn" }), "nusantarachess.pgn");
    c.toast("PGN diekspor");
  } catch {
    await copyPgn(c);
  }
}

export async function copyFen(c: ReviewController): Promise<void> {
  if (await copyText(c.getState().fen)) c.toast("FEN disalin");
  else c.toast("Gagal menyalin FEN", true);
}

/** Kartu laporan (PNG): disalin ke clipboard bila bisa, selalu diunduh. */
export function shareReport(c: ReviewController): void {
  const s = c.getState();
  if (!s.report) {
    alert("Jalankan pemindaian terlebih dahulu.");
    return;
  }
  buildReportCard(s.report, s.meta, s.evals).toBlob(async (blob) => {
    if (!blob) return;
    let copied = false;
    try {
      const w = window as unknown as { ClipboardItem?: new (d: Record<string, Blob>) => unknown };
      if (navigator.clipboard && w.ClipboardItem) {
        await (navigator.clipboard as unknown as { write(i: unknown[]): Promise<void> }).write([new w.ClipboardItem({ "image/png": blob })]);
        copied = true;
      }
    } catch {
      /* clipboard gambar tidak didukung */
    }
    download(blob, "laporan-ulasan-catur.png");
    c.toast(copied ? "Kartu laporan disalin & diunduh" : "Kartu laporan diunduh");
  }, "image/png");
}
