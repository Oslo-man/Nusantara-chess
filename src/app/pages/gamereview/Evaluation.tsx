import { useReviewCtx } from "./ReviewContext";

export function Evaluation() {
  const { state } = useReviewCtx();
  const ev = state.evalState;
  const whiteBottom = !state.flipped;
  let percent: number;
  let label: string;
  if (ev.mate !== undefined) {
    percent = ev.mate > 0 ? 100 : 0;
    label = ev.unknown ? "M" : "M" + Math.abs(ev.mate);
  } else {
    const cp = ev.cp || 0;
    percent = Math.min(Math.max(((cp + 400) * 90) / 800 + 5, 5), 95);
    label = (Math.abs(cp) / 100).toFixed(1);
  }
  const winning = whiteBottom ? percent >= 50 : percent <= 50;
  return (
    <div className="bc-eval" id="evalbar" data-bottom={whiteBottom ? "w" : "b"} role="img" aria-label={"Evaluasi " + label}>
      <div className="bc-eval-fill" id="evalfill" style={{ "--p": percent + "%" } as React.CSSProperties} />
      <div className="bc-eval-labels">
        <div className="bc-eval-label" id="evalLabelA" data-c={whiteBottom ? "light" : "dark"} style={{ opacity: winning ? 0 : 1 }}>{label}</div>
        <div className="bc-eval-label" id="evalLabelB" data-c={whiteBottom ? "dark" : "light"} style={{ opacity: winning ? 1 : 0 }}>{label}</div>
      </div>
    </div>
  );
}
