import { useEffect, useState, useSyncExternalStore } from "react";
import { getApi } from "../../lib/runtime";
import { getChessCtor } from "../../lib/review/chess-js";
import { getReviewEngine, getReviewSound } from "../../lib/review/engine-bridge";
import { IDLE_STATE } from "../../lib/review/idle-state";
import { ReviewController } from "../../lib/review/review-controller";
import type { ReviewApi, ReviewState } from "../../lib/review/review-controller";

const noopSubscribe = () => () => undefined;
const idle = () => IDLE_STATE;
/** Mesin dimuat sekali per tab browser; kunjungan ulang halaman memakai mesin yang sudah jalan. */
let engineStarted = false;

/** Membuat ReviewController setelah skrip bersama siap; sebelum itu tampilan memakai state diam (papan awal). */
export function useReview(ready: boolean): { controller: ReviewController | null; state: ReviewState } {
  const [controller, setController] = useState<ReviewController | null>(null);

  useEffect(() => {
    if (!ready) return;
    const engine = getReviewEngine();
    const c = new ReviewController({ Chess: getChessCtor(), engine, sound: getReviewSound(), api: getApi() as unknown as ReviewApi });
    setController(c);
    if (!engineStarted) {
      engineStarted = true;
      engine.initEngine();
    }
    // Mesin yang sudah siap tidak memanggil onReady lagi.
    const t = setTimeout(() => {
      if (engine.isReady()) c.triggerAnalysis();
    }, 800);
    return () => {
      clearTimeout(t);
      c.dispose();
      setController(null);
    };
  }, [ready]);

  const state = useSyncExternalStore(controller ? controller.subscribe : noopSubscribe, controller ? controller.getState : idle, idle);
  return { controller, state };
}
