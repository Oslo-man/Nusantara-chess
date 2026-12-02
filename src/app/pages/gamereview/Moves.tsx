import { useEffect, useRef } from "react";
import { CATS, importantCat, lastBookIndex } from "../../lib/review/categories";
import type { TreeNode } from "../../lib/review/tree";
import { copyPgn } from "./browser-io";
import { CatIcon } from "./CatIcon";
import { EvalChart } from "./EvalChart";
import { useReviewCtx } from "./ReviewContext";

const moveNo = (n: TreeNode) => n.num + (n.color === "w" ? "." : "...");

export function Moves() {
  const { controller, state } = useReviewCtx();
  const listRef = useRef<HTMLUListElement>(null);
  const tree = controller ? controller.tree : null;
  const cur = tree ? tree.cur : null;
  const report = state.report;
  const rd = report ? report.reviewData : null;
  const lb = lastBookIndex(rd);

  const cell = (n: TreeNode | null, key: string) => {
    if (!n || !tree) return <div className="bc-cell" key={key} />;
    const rcat = n.main && rd ? importantCat(rd, n.ply - 1, lb) : null;
    const meta = rcat && CATS[rcat] ? CATS[rcat] : null;
    const hasAlt = !!n.parent && n.parent.children.length > 1;
    const isCur = n === cur;
    return (
      <div className="bc-cell" key={key}>
        <button type="button" className="bc-ricon" tabIndex={-1} aria-hidden="true" data-node={n.id} onClick={() => controller && controller.goToId(n.id)}>
          {meta && rcat && <CatIcon cat={rcat} />}
        </button>
        <button
          type="button"
          className={"bc-san" + (isCur ? " cur" : "") + (n.main ? "" : " var") + (hasAlt ? " has-alt" : "") + (meta ? " r-" + rcat : "")}
          data-node={n.id}
          aria-current={isCur ? "true" : undefined}
          onClick={() => controller && controller.goToId(n.id)}
        >
          {n.san}
        </button>
      </div>
    );
  };

  const nodes = tree ? tree.lineNodes() : [];
  const rows: Array<[number, TreeNode | null, TreeNode | null]> = [];
  let i = 0;
  if (nodes.length && nodes[0].color === "b") {
    rows.push([nodes[0].num, null, nodes[0]]);
    i = 1;
  }
  for (; i < nodes.length; i += 2) rows.push([nodes[i].num, nodes[i], nodes[i + 1] || null]);

  // Gulirkan langkah aktif ke tengah daftar.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const c = el.querySelector(".bc-san.cur") as HTMLElement | null;
    if (c) {
      const li = c.closest("li") as HTMLElement;
      const top = Math.max(0, li.offsetTop - (el.clientHeight - li.offsetHeight) / 2);
      const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ top, behavior: calm ? "auto" : "smooth" });
    } else if (cur && !cur.parent) el.scrollTop = 0;
  }, [state.curId, state.rev, cur]);

  const follow = tree && cur ? tree.nextChildOf(cur) : null;
  const j = state.judge;
  return (
    <div className="bc-moves">
      <div className="bc-comments" id="analysisBox" hidden={!j}>
        <div hidden>
          Mesin: <b id="bestText">{state.best}</b> <span id="depthText" className="small">{state.depthText}</span>
        </div>
        <div id="pvText" className="small" hidden>{state.pv}</div>
        <div id="judgeText">
          {j && CATS[j.cat] && (
            <div className="bc-cm-head">
              <CatIcon cat={j.cat} className="bc-cm-icon" />
              <span>{j.san} {j.cat === "great" || j.cat === "book" ? "adalah langkah " + CATS[j.cat].label : "adalah " + CATS[j.cat].label}</span>
            </div>
          )}
        </div>
      </div>
      <ul className="bc-movelist" id="moveList" aria-label="Riwayat langkah" ref={listRef}>
        {rows.length ? (
          rows.map((r) => (
            <li className="bc-turn" key={r[1] ? r[1].id : (r[2] as TreeNode).id}>
              <span className="bc-num">{r[0]}.</span>
              <div className="bc-pair">{cell(r[1], "a")}{cell(r[2], "b")}</div>
            </li>
          ))
        ) : (
          <li className="ms-empty">Belum ada langkah.</li>
        )}
      </ul>
      <div className="bc-moves-foot">
        <div className="variation-bar" id="variationBar" hidden={!cur || (cur.main && cur.children.length <= 1)}>
          {cur && !cur.main && <span className="vb-flag">Variasi</span>}
          {cur && cur.children.length > 1 && (
            <>
              <span className="vb-label">Langkah berikutnya:</span>
              {cur.children.map((c) => (
                <button key={c.id} type="button" className={"ms-chip alt" + (c === follow ? " sel" : "") + (c.main ? "" : " var")} data-node={c.id} onClick={() => controller && controller.goToId(c.id)}>
                  {moveNo(c)}{c.san}{c.main ? <small>utama</small> : null}
                </button>
              ))}
            </>
          )}
        </div>
        <button type="button" className="ms-chip bc-copy-pgn" id="copyPgnBtn" disabled={!controller || !controller.hasMoves} onClick={() => controller && copyPgn(controller)}>
          Salin PGN
        </button>
      </div>
      <div className="bc-chart-slot" id="movesChartSlot" hidden={!report || !state.evals || state.evals.length < 2}>
        <EvalChart />
      </div>
    </div>
  );
}
