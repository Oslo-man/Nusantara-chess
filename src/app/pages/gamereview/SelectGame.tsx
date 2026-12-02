import Files from "./svg/files";
import Arrow from "./svg/arrow";
import { MONTHS_ID } from "../../lib/review/sources";
import type { ArchiveGame } from "../../lib/review/sources";
import { useDots } from "./Dots";
import { useReviewCtx } from "./ReviewContext";

function GamesTable({ games, me, onOpen }: { games: ArchiveGame[]; me: string; onOpen: (g: ArchiveGame) => void }) {
  if (!games.length) return <div className="bc-sel-empty">Tidak ada permainan di bulan ini...</div>;
  return (
    <div className="bc-gt-wrap">
      <table className="bc-gt">
        <thead>
          <tr>
            <th>Pemain</th>
            <th>Hasil</th>
            <th><span className="bc-d-full">Tanggal</span><span className="bc-d-day">Hari</span></th>
          </tr>
        </thead>
        <tbody>
          {games.map((g, gi) => {
            const whiteWon = g.result === "white", blackWon = g.result === "black";
            const isMeWhite = String(g.whiteName).toLowerCase() === me, isMeBlack = String(g.blackName).toLowerCase() === me;
            const isWin = (whiteWon && isMeWhite) || (blackWon && isMeBlack);
            const isLoss = (whiteWon && !isMeWhite) || (blackWon && !isMeBlack);
            const dt = new Date(g.timestamp);
            const sw = whiteWon ? "1" : blackWon ? "0" : "½", sb = blackWon ? "1" : whiteWon ? "0" : "½";
            const badge = isWin ? "win" : isLoss ? "loss" : "draw";
            return (
              <tr
                key={gi}
                data-g={gi}
                tabIndex={0}
                role="button"
                title={"Kelas waktu: " + g.timeClass}
                onClick={() => onOpen(g)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen(g);
                  }
                }}
              >
                <td className="bc-gt-players">
                  <div><i className={"bc-gt-sq w" + (whiteWon ? " won" : "")} />{g.whiteName} ({g.whiteElo})</div>
                  <div><i className={"bc-gt-sq b" + (blackWon ? " won" : "")} />{g.blackName} ({g.blackElo})</div>
                </td>
                <td className="bc-gt-result">
                  <div>
                    <div className="bc-gt-score"><span>{sw}</span><span>{sb}</span></div>
                    <div className={"bc-gt-badge " + badge}><span>{isWin ? "+" : isLoss ? "-" : "="}</span></div>
                  </div>
                </td>
                <td className="bc-gt-date">
                  <span className="bc-d-full">{MONTHS_ID[dt.getMonth()].slice(0, 3)} </span>
                  <b>{dt.getDate()}</b>
                  <span className="bc-d-full">, {dt.getFullYear()}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SelectGame() {
  const { controller, state } = useReviewCtx();
  const a = state.archive;
  const dots = useDots(state.tab === "select");
  const loading = !a || a.loading;
  const link = a ? (a.site === "lichess" ? "https://lichess.org/@/" + encodeURIComponent(a.user) : "https://www.chess.com/member/" + encodeURIComponent(a.user)) : undefined;
  return (
    <div className="bc-select" id="selectRoot">
      <div className="bc-sel-loading" id="selLoading" hidden={!loading}>
        <div className="bc-sel-loadbox">
          <div className="bc-sel-loadinner">
            <Files className="bc-sel-files" size={60} />
            <span className="bc-sel-what" id="selWhat">Arsip</span>
            <span className="bc-sel-api">Mengambil API<span id="selDots">{dots}</span></span>
          </div>
          <button type="button" className="bc-sel-cancel" id="selCancel" onClick={() => controller && controller.cancelSelecting()}>Batal</button>
        </div>
      </div>
      <div className="bc-sel-content" id="selContent" hidden={loading}>
        <h1 className="bc-sel-title">
          <a id="selUser" target="_blank" rel="noopener noreferrer" href={link}>{a ? a.user : ""}</a> <span id="selTitleSuffix">{a && !a.loading ? "— permainan" : ""}</span>
        </h1>
        <hr className="bc-hr-full" />
        <div className="bc-sel-months" id="selMonths">
          {a &&
            a.dates.map((dt, i) => {
              const open = a.open === i;
              return (
                <div className="bc-month-wrap" key={dt.url}>
                  <button type="button" className={"bc-month" + (open ? " open" : "")} data-i={i} aria-expanded={open} onClick={() => controller && controller.toggleMonth(i)}>
                    <span><b>{dt.year}</b> {MONTHS_ID[dt.month - 1]}</span>
                    <span className="bc-month-arrow"><Arrow class="bc-arrow-fill" /></span>
                  </button>
                  <div className="bc-month-games" data-i={i}>
                    {open && a.games[i] && controller && <GamesTable games={a.games[i]} me={a.user.toLowerCase()} onOpen={(g) => controller.openArchiveGame(g)} />}
                    {open && !a.games[i] && a.monthLoading === i && <div className="bc-sel-simple">Memuat permainan<span className="bc-dots-sel">{dots}</span></div>}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
