const REVIEW_HANDOFF_KEY = "nusantarachess.reviewHandoff";

/** Serahkan PGN ke halaman Ulasan Permainan (format sama dengan NusantaraChess.openGameReview lama). */
export function stashReviewHandoff(opts: { pgn: string; playerColor: "w" | "b"; source: string; savedGameId?: string | null }): void {
  try {
    sessionStorage.setItem(
      REVIEW_HANDOFF_KEY,
      JSON.stringify({ pgn: opts.pgn, savedGameId: opts.savedGameId || null, playerColor: opts.playerColor, source: opts.source, ts: Date.now() })
    );
  } catch {
    /* penyimpanan tidak tersedia */
  }
}

export const REVIEW_TARGET = "/gamereview?handoff=1";
