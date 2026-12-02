import { AuthGateOverlay } from "../../components/AuthGateOverlay";
import { useAuthGate, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import { LibraryMain } from "./LibraryMain";

export function LibraryPage() {
  const runtime = useRuntime([]);
  const gate = useAuthGate(runtime, { blockGuest: true });
  const ready = gate.status === "ready";
  useSiteNav(ready, gate.user);
  return (
    <>
      <AuthGateOverlay hidden={ready} status={gate.status === "offline" ? "offline" : "checking"} onRetry={gate.retry} />
      <LibraryMain enabled={ready} />
    </>
  );
}
