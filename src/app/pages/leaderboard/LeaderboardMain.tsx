import { Link } from "../../components/Link";
import { LEADERBOARD_CATEGORIES, useLeaderboard } from "./useLeaderboard";
import type { SsrPageData } from "../../ssr/types";

type LeaderboardData = Extract<SsrPageData, { kind: "leaderboard" }>;

interface LeaderboardMainProps {
  data?: LeaderboardData;
  enabled: boolean;
  username: string | null;
}

export function LeaderboardMain({ data, enabled, username }: LeaderboardMainProps) {
  const { category, selectCategory, board, query, onQueryChange, onSearchSubmit, search } = useLeaderboard({
    ssr: data,
    enabled,
    username
  });
  const { rows, status, myRank } = board;
  const emptyHidden = status === "loading" || (status === "ready" && rows.length > 0);

  return (
    <main className="leaderboard-page">
      <h1 className="leaderboard-title">Leaderboard</h1>
      <form className="leaderboard-search" id="leaderboardSearchForm" action="/leaderboard" method="get" role="search" onSubmit={onSearchSubmit}>
        <input type="hidden" name="category" value={category} />
        <input
          type="search"
          name="search"
          id="leaderboardSearchInput"
          className="leaderboard-search-input"
          placeholder={"Cari pemain berdasarkan username…"}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          minLength={2}
          maxLength={20}
          autoComplete="off"
        />
        <button type="submit" className="leaderboard-search-btn">Cari</button>
      </form>
      <div id="leaderboardSearchResults" className="leaderboard-list" hidden={!search.results}>
        {search.results &&
          search.results.map((r) => (
            <Link className="leaderboard-row" href={"/profile/" + encodeURIComponent(r.username)} key={r.username}>
              <span className="leaderboard-username">{r.username}</span>
              <span className="leaderboard-rating">{r.eloBlitz}</span>
            </Link>
          ))}
      </div>
      {search.results && search.results.length === 0 && (
        <p className="leaderboard-empty-msg">{search.failed ? "Gagal mencari pemain." : "Tidak ada pemain dengan nama itu."}</p>
      )}
      <div className="leaderboard-tabs" role="tablist" aria-label="Pilih kategori leaderboard">
        {LEADERBOARD_CATEGORIES.map(([cat, label]) => (
          <a
            className={"leaderboard-tab" + (cat === category ? " is-active" : "")}
            data-cat={cat}
            href={"/leaderboard?category=" + cat}
            role="tab"
            aria-selected={cat === category ? "true" : "false"}
            key={cat}
            onClick={(e) => {
              e.preventDefault();
              selectCategory(cat);
            }}
          >
            {label}
          </a>
        ))}
      </div>
      <div id="leaderboardList" className="leaderboard-list" aria-live="polite">
        {rows.map((row) => {
          const isMe = username !== null && row.username === username;
          return (
            <Link
              className={"leaderboard-row" + (isMe ? " is-me" : "")}
              href={"/profile/" + encodeURIComponent(row.username)}
              key={row.rank + ":" + row.username}
            >
              <span className={"leaderboard-rank " + (row.rank <= 3 ? "top3" : "")}>{"#" + row.rank}</span>
              <span className="leaderboard-username">{row.username + (isMe ? " (kamu)" : "")}</span>
              <span className="leaderboard-games-played">{row.gamesPlayed != null ? row.gamesPlayed + " partai" : ""}</span>
              <span className="leaderboard-rating">{row.rating}</span>
            </Link>
          );
        })}
      </div>
      <p className="leaderboard-loading-msg" id="leaderboardLoadingMsg" hidden={status !== "loading"}>Memuat peringkat…</p>
      <p className="leaderboard-empty-msg" id="leaderboardEmptyMsg" hidden={emptyHidden}>
        {status === "error" ? board.error : "Belum ada pemain aktif di kategori ini."}
      </p>
      <div className="leaderboard-my-rank" id="leaderboardMyRank" hidden={!(myRank && myRank.outsideTop)}>
        {myRank && myRank.outsideTop && (
          <>
            <span className="leaderboard-rank">{"#" + myRank.rank}</span>
            <span className="leaderboard-username">{myRank.username}</span>
            <span className="leaderboard-rating">{myRank.rating}</span>
          </>
        )}
      </div>
    </main>
  );
}
