import Lens from "./svg/lens";
import Pawn from "./svg/pawn";
import Star from "./svg/star";
import BoardIcon from "./svg/boardIcon";
import { Form } from "./Form";
import { SelectGame } from "./SelectGame";
import { Loading } from "./Loading";
import { Summary } from "./Summary";
import { Moves } from "./Moves";
import { useReviewCtx } from "./ReviewContext";

function GameInfo() {
  const { state } = useReviewCtx();
  const m = state.meta;
  if (!m || (!m.white && !m.black && !m.result && !m.date)) return <div id="gameInfoPanel" className="game-info-panel" style={{ display: "none" }} />;
  const bits = [m.result, m.date, m.eco].filter(Boolean);
  return (
    <div id="gameInfoPanel" className="game-info-panel" style={{ display: "block" }}>
      <div className="game-info-players">
        <span className="game-info-white">{m.white ? m.white + (m.whiteElo ? " (" + m.whiteElo + ")" : "") : "Putih"}</span>
        <span className="game-info-vs">vs</span>
        <span className="game-info-black">{m.black ? m.black + (m.blackElo ? " (" + m.blackElo + ")" : "") : "Hitam"}</span>
      </div>
      {bits.length > 0 && <div className="game-info-sub">{bits.join(" · ")}</div>}
    </div>
  );
}

export function Menu() {
  const { controller, state } = useReviewCtx();
  const tab = state.tab;
  const active = tab === "loading" ? "import" : tab;
  const click = (name: "import" | "select" | "review" | "moves") => controller && controller.clickTab(name);
  return (
    <section className="bc-menu" id="reviewMenu" aria-label="Analisis permainan">
      <menu className="bc-tabs tabs" role="tablist">
        <button type="button" role="tab" data-tab="import" className={active === "import" ? "active" : undefined} onClick={() => click("import")}>
          <Lens class="bc-tab-ico" size={20} /><span data-tab-label="import">{state.report || state.importedGame ? "Analisis Game Baru" : "Analisis Game"}</span>
        </button>
        <button type="button" role="tab" data-tab="select" className={active === "select" ? "active" : undefined} hidden={!state.selectListed} onClick={() => click("select")}>
          <Pawn class="bc-tab-ico" size={20} /><span>Pilih Game</span>
        </button>
        <button type="button" role="tab" data-tab="review" className={active === "review" ? "active" : undefined} hidden={!state.report} onClick={() => click("review")}>
          <Star class="bc-tab-ico" size={20} /><span>Ringkasan</span>
        </button>
        <button type="button" role="tab" data-tab="moves" className={active === "moves" ? "active" : undefined} onClick={() => click("moves")}>
          <BoardIcon class="bc-tab-ico" size={20} /><span>Langkah</span>
        </button>
      </menu>
      <div className="bc-menu-body">
        <GameInfo />
        <div className={"tabpane" + (tab === "import" ? " active" : "")} id="tab-import"><Form /></div>
        <div className={"tabpane" + (tab === "select" ? " active" : "")} id="tab-select"><SelectGame /></div>
        <div className={"tabpane" + (tab === "loading" ? " active" : "")} id="tab-loading"><Loading /></div>
        <div className={"tabpane" + (tab === "review" ? " active" : "")} id="tab-review"><Summary /></div>
        <div className={"tabpane" + (tab === "moves" ? " active" : "")} id="tab-moves"><Moves /></div>
      </div>
    </section>
  );
}
