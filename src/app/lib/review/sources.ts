/** Sumber game: arsip Chess.com / Lichess per bulan. Semua fungsi murni (tanpa DOM) dan memakai `fetch` global. */
export type Site = "chesscom" | "lichess";

export interface ArchiveMonth {
  year: number;
  month: number;
  url: string;
}

export interface ArchiveGame {
  pgn: string;
  whiteName: string;
  blackName: string;
  whiteElo: number | string;
  blackElo: number | string;
  result: "white" | "black" | "draw";
  timestamp: number;
  timeClass: string;
}

export const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export const SEL_ERR = {
  user: ["Pengguna tidak ditemukan", "Periksa ejaan nama atau koneksi internet Anda."],
  games: ["Gagal mengambil permainan", "Periksa koneksi internet Anda atau coba lagi nanti."],
  api: ["Server mungkin memblokir permintaan berlebih", "Kurangi laju permintaan atau tunggu sebelum mencoba lagi."]
};

/** Nama pengguna dari teks biasa atau URL profil; `site` terisi bila URL mengenalinya. */
export function detectSite(v: string): { user: string; site: Site | null } {
  v = (v || "").trim();
  let m = v.match(/lichess\.org\/@\/([^/?#\s]+)/i);
  if (m) return { user: m[1], site: "lichess" };
  m = v.match(/chess\.com\/(?:member|members|user)\/([^/?#\s]+)/i);
  if (m) return { user: m[1], site: "chesscom" };
  return { user: v.replace(/^@/, ""), site: null };
}

async function get(url: string, ndjson?: boolean): Promise<Response> {
  const r = await fetch(url, { headers: { Accept: ndjson ? "application/x-ndjson" : "application/json" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r;
}

export async function loadArchives(site: Site, user: string): Promise<ArchiveMonth[]> {
  const u = encodeURIComponent(user);
  if (site === "chesscom") {
    const json = await (await get(`https://api.chess.com/pub/player/${u}/games/archives`)).json();
    return (json.archives as string[]).slice().reverse().map((url) => {
      const [year, month] = url.split("/").slice(-2);
      return { year: Number(year), month: Number(month), url };
    });
  }
  const first = await (await get(`https://lichess.org/api/games/user/${u}?sort=dateAsc&max=1`, true)).json();
  const last = await (await get(`https://lichess.org/api/games/user/${u}?sort=dateDesc&max=1`, true)).json();
  const a = new Date(first.createdAt);
  const b = new Date(last.createdAt);
  const dates: ArchiveMonth[] = [];
  let y = a.getFullYear();
  let m = a.getMonth();
  while (y < b.getFullYear() || (y === b.getFullYear() && m <= b.getMonth())) {
    const since = new Date(y, m, 1).getTime();
    const until = new Date(y, m + 1, 1).getTime() - 1;
    dates.push({ year: y, month: m + 1, url: `https://lichess.org/api/games/user/${u}?since=${since}&until=${until}&pgnInJson=true` });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return dates.reverse();
}

export async function loadMonthGames(site: Site, url: string): Promise<ArchiveGame[]> {
  if (site === "chesscom") {
    const json = await (await get(url)).json();
    return (json.games || [])
      .filter((g: { pgn?: string }) => g.pgn)
      .reverse()
      .map((g: any): ArchiveGame => ({
        pgn: g.pgn, whiteName: g.white.username, blackName: g.black.username, whiteElo: g.white.rating, blackElo: g.black.rating,
        result: g.white.result === "win" ? "white" : g.black.result === "win" ? "black" : "draw",
        timestamp: (g.end_time || 0) * 1000, timeClass: g.time_class || ""
      }));
  }
  const text = await (await get(url, true)).text();
  return text
    .split("\n")
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter((j: any) => j && j.pgn)
    .map((j: any): ArchiveGame => {
      const w = (j.players && j.players.white) || {};
      const b = (j.players && j.players.black) || {};
      return {
        pgn: j.pgn, whiteName: w.user ? w.user.name : w.aiLevel ? "Stockfish AI" : "?", blackName: b.user ? b.user.name : b.aiLevel ? "Stockfish AI" : "?",
        whiteElo: w.rating || "?", blackElo: b.rating || "?", result: j.winner || "draw", timestamp: j.createdAt || 0, timeClass: j.speed || ""
      };
    });
}
