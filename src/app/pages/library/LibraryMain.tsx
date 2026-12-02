import { useEffect, useState } from "react";
import { GameHistoryRow } from "../../components/GameHistoryRow";
import { LineIcon } from "../../components/LineIcon";
import { getApi } from "../../lib/runtime";
import type { LibraryGame, NcApiError } from "../../lib/runtime";
import { useDebouncedValue } from "../../lib/useDebouncedValue";

const PAGE_SIZE = 15;
const SEARCH_DEBOUNCE_MS = 350;

interface ViewState {
  status: "loading" | "ready" | "error";
  games: LibraryGame[];
  page: number;
  totalPages: number;
  error: string;
}

const LOADING: ViewState = { status: "loading", games: [], page: 1, totalPages: 1, error: "" };

export function LibraryMain({ enabled }: { enabled: boolean }) {
  const [category, setCategory] = useState("all");
  const [result, setResult] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim(), SEARCH_DEBOUNCE_MS);

  // Halaman kembali ke 1 otomatis setiap filter berubah, tanpa efek berantai.
  const filterKey = [category, result, search].join("|");
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const goToPage = (next: number) => setPageState({ key: filterKey, page: next });

  const [view, setView] = useState<ViewState>(LOADING);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setView(LOADING);
    getApi()
      .getGameLibrary({ category, result, search, page, pageSize: PAGE_SIZE })
      .then(
        (data) => alive && setView({ status: "ready", games: data.games, page: data.page, totalPages: data.totalPages, error: "" }),
        (err: NcApiError) => alive && setView({ ...LOADING, status: "error", error: err.message || "Gagal memuat Game Library." })
      );
    return () => {
      alive = false;
    };
  }, [enabled, category, result, search, page]);

  const hasGames = view.status === "ready" && view.games.length > 0;
  const emptyShown = view.status === "error" || (view.status === "ready" && view.games.length === 0);
  const paginationShown = hasGames && view.totalPages > 1;

  return (
    <main className="library-page">
      <h1 className="library-title">Game Library</h1>
      <div className="library-controls">
        <div className="library-search-row">
          <LineIcon className="library-search-icon" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </LineIcon>
          <input
            type="search"
            id="librarySearch"
            className="library-search-input"
            placeholder={"Cari nama lawan…"}
            aria-label="Cari nama lawan"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <div className="library-filter-row">
          <select id="libraryCategoryFilter" className="library-select" aria-label="Filter kategori" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">Semua kategori</option>
            <option value="bullet">Bullet</option>
            <option value="blitz">Blitz</option>
            <option value="rapid">Rapid</option>
            <option value="bot">Bot</option>
          </select>
          <select id="libraryResultFilter" className="library-select" aria-label="Filter hasil" value={result} onChange={(e) => setResult(e.target.value)}>
            <option value="all">Semua hasil</option>
            <option value="win">Menang</option>
            <option value="loss">Kalah</option>
            <option value="draw">Remi</option>
          </select>
        </div>
      </div>
      <div id="libraryList" className="gh-list" aria-live="polite">
        {view.status === "ready" &&
          view.games.map((game, i) => (
            <GameHistoryRow
              key={game.id != null ? game.id : "i" + i}
              game={game}
              reviewHref={game.id != null ? "/gamereview?savedGameId=" + encodeURIComponent(game.id) : undefined}
            />
          ))}
      </div>
      <p className="library-empty-msg" id="libraryEmptyMsg" hidden={!emptyShown}>
        {view.status === "error" ? view.error : "Tidak ada game yang cocok dengan filter ini."}
      </p>
      <p className="library-loading-msg" id="libraryLoadingMsg" hidden={view.status !== "loading"}>Memuat game…</p>
      <nav className="library-pagination" id="libraryPagination" aria-label="Navigasi halaman" hidden={!paginationShown}>
        <button type="button" className="library-page-btn" id="libraryPrevBtn" disabled={view.page <= 1} onClick={() => goToPage(page - 1)}>
          Sebelumnya
        </button>
        <span className="library-page-status" id="libraryPageStatus">
          {"Halaman " + view.page + " dari " + view.totalPages}
        </span>
        <button type="button" className="library-page-btn" id="libraryNextBtn" disabled={view.page >= view.totalPages} onClick={() => goToPage(page + 1)}>
          Berikutnya
        </button>
      </nav>
    </main>
  );
}
