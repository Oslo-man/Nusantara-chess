import { useReviewCtx } from "./ReviewContext";

export function Toast() {
  const { state } = useReviewCtx();
  const t = state.toast;
  if (!t) return null;
  return (
    <div id="bcToast" role="status" aria-live="polite" className={"bc-toast" + (t.err ? " err" : "")}>
      {t.msg}
    </div>
  );
}
