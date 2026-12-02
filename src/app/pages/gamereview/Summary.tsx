import { useState } from "react";
import { ALL_ORDER, CATS, PHASE_LABEL, PHASE_ORDER, topElo } from "../../lib/review/categories";
import type { Cat } from "../../lib/review/categories";
import { shareReport } from "./browser-io";
import { CatIcon } from "./CatIcon";
import { EvalChart } from "./EvalChart";
import { ReviewAvatar } from "./Name";
import { useReviewCtx } from "./ReviewContext";

const ratingBox = (v: number | null | undefined, side: string, fmt: (n: number) => string) => <div className={"bc-ratingbox " + side}>{v == null ? "—" : fmt(v)}</div>;

export function Summary() {
  const { controller, state } = useReviewCtx();
  const report = state.report;
  const meta = state.meta;
  const [phase, setPhase] = useState<{ phase: string; side: "w" | "b" } | null>(null);
  const acc = report ? report.accuracy : undefined;
  const counts = report ? report.categoryCounts : undefined;
  const phases = report ? report.phaseAccuracy : undefined;
  const wName = (meta && meta.white) || "Putih";
  const bName = (meta && meta.black) || "Hitam";

  let detail: React.ReactNode = null;
  if (report && phases && phase) {
    const info = phases[phase.side][phase.phase];
    const cat = info.grade as Cat | null;
    let n = 0;
    for (let i = 0; i < report.reviewData.length; i++) {
      if (report.phases[i] === phase.phase && report.reviewData[i].moverWhite === (phase.side === "w")) n++;
    }
    detail = (
      <>
        <div className="ld-head">
          {cat && <CatIcon cat={cat} />}
          <b>{PHASE_LABEL[phase.phase]} · {phase.side === "w" ? "Putih" : "Hitam"}</b>
          <button type="button" className="ld-close" id="ldClose" aria-label="Tutup" onClick={() => setPhase(null)}>×</button>
        </div>
        <div className="ld-stats">
          <span>Akurasi fase ini: <b>{info.accuracy == null ? "—" : info.accuracy.toFixed(1) + "%"}</b>{cat ? ` · ${CATS[cat].label}` : ""}</span>
          <span>{n} langkah dihitung pada fase ini</span>
        </div>
      </>
    );
  }

  const blocks: React.ReactNode[] = [];
  if (acc) {
    blocks.push(
      <div className="bc-sum-block" key="acc">
        <div className="bc-sum-names">
          <div className="bc-sum-name"><span>{wName}</span></div>
          <div className="bc-sum-name"><span>{bName}</span></div>
        </div>
        <div className="bc-sum-row">
          <span className="bc-sum-label">Pemain</span>
          <div className="bc-sum-pair">
            <ReviewAvatar name={meta && meta.white} className="bc-sum-avatar white" />
            <ReviewAvatar name={meta && meta.black} className="bc-sum-avatar black" />
          </div>
        </div>
        <div className="bc-sum-row">
          <span className="bc-sum-label">Akurasi</span>
          <div className="bc-sum-pair">{ratingBox(acc.w, "white", (v) => v.toFixed(1))}{ratingBox(acc.b, "black", (v) => v.toFixed(1))}</div>
        </div>
      </div>
    );
  }
  if (counts) {
    blocks.push(
      <div className="bc-counts" key="counts">
        {ALL_ORDER.map((c) => (
          <div className="bc-count-row" key={c}>
            <span className="bc-sum-label">{CATS[c].label}</span>
            <div className="bc-count-vals" style={{ "--c": `var(--h-${c})` } as React.CSSProperties}>
              <span className="w">{counts.w[c]}</span>
              <CatIcon cat={c} size={30} />
              <span className="b">{counts.b[c]}</span>
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (report && (acc || phases)) {
    const est = report.estimatedRating;
    blocks.push(
      <div className="bc-sum-block" key="rating">
        <div className="bc-sum-row">
          <span className="bc-sum-label">Rating<span className="bc-only-wide"> Permainan</span></span>
          <div className="bc-sum-pair">
            {ratingBox(est ? est.w : null, "white", (v) => topElo(v))}
            {ratingBox(est ? est.b : null, "black", (v) => topElo(v))}
          </div>
        </div>
        {phases &&
          PHASE_ORDER.map((key) => {
            const grade = (side: "w" | "b") => {
              const cat = phases[side][key].grade as Cat | null;
              if (!cat) return <span className="phase-grade-btn empty" title="Langkah belum cukup untuk menilai fase ini.">-</span>;
              return (
                <button type="button" className="phase-grade-btn" data-phase={key} data-side={side} title={`${side === "w" ? "Putih" : "Hitam"} · ${CATS[cat].label}`} onClick={() => setPhase({ phase: key, side })}>
                  <CatIcon cat={cat} size={30} />
                </button>
              );
            };
            return (
              <div className="bc-sum-row" key={key}>
                <span className="bc-sum-label">{PHASE_LABEL[key]}</span>
                <div className="bc-sum-pair"><div className="bc-sum-cell">{grade("w")}</div><div className="bc-sum-cell">{grade("b")}</div></div>
              </div>
            );
          })}
      </div>
    );
  }

  return (
    <div className="bc-summary-pane">
      <div className="bc-empty" id="summaryEmpty" hidden={!!report}>
        Belum ada ringkasan. Muat permainan lewat tab Analisis Game, atau pindai langkah di tab Langkah.
      </div>
      <div className="bc-summary" id="reviewList">
        {report && (
          <>
            {meta && meta.opening && (
              <div className="opening-line">{meta.opening}{meta.eco ? <> <span className="num">({meta.eco})</span></> : null}</div>
            )}
            <EvalChart />
            {blocks.flatMap((b, i) => (i ? [<hr className="bc-hr" key={"hr" + i} />, b] : [b]))}
            <div id="labelDetailBox" className="ld-box" style={{ display: detail ? "block" : "none" }}>{detail}</div>
            {acc && <button type="button" className="bc-secondary bc-share" id="shareBtn" onClick={() => controller && shareReport(controller)}>Bagikan kartu laporan</button>}
          </>
        )}
      </div>
    </div>
  );
}
