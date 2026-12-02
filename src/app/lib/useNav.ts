import { useSyncExternalStore } from "react";
import { getSnapshot, subscribe } from "../router/navigation";
import type { NavState } from "../router/navigation";

/** Posisi router saat ini (path + search), reaktif. */
export function useNav(): NavState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
