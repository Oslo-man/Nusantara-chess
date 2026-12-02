import { createContext, useContext } from "react";
import type { ReviewController, ReviewState } from "../../lib/review/review-controller";
import type { NcUser } from "../../lib/runtime";

export interface ReviewCtx {
  controller: ReviewController | null;
  state: ReviewState;
  user: NcUser | null;
}

const Ctx = createContext<ReviewCtx | null>(null);
export const ReviewProvider = Ctx.Provider;

/** State + controller halaman (controller null sampai skrip bersama selesai dimuat). */
export function useReviewCtx(): ReviewCtx {
  const v = useContext(Ctx) as ReviewCtx | null;
  if (!v) throw new Error("ReviewProvider tidak ada");
  return v;
}
