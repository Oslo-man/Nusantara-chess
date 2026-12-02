/** Salin teks ke clipboard (dengan cadangan execCommand). Mengembalikan false bila gagal. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      document.body.removeChild(ta);
    }
  }
}

export async function copyPgn(pgn: string): Promise<void> {
  alert((await copyText(pgn)) ? "PGN berhasil disalin ke clipboard." : "Gagal menyalin PGN otomatis. Salin manual dari sini:\n\n" + pgn);
}

export async function sharePgn(pgn: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ title: "PGN NusantaraChess", text: pgn });
    } catch {
      /* dibatalkan pengguna */
    }
    return;
  }
  alert((await copyText(pgn)) ? "Perangkat ini tidak mendukung fitur bagikan. PGN disalin ke clipboard." : "Gagal membagikan PGN otomatis. Salin manual dari sini:\n\n" + pgn);
}
