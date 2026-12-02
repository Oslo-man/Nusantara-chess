import { AuthGateOverlay } from "../../components/AuthGateOverlay";
import { useAuthGate, useSiteNav } from "../../lib/auth";
import { useRuntime } from "../../lib/runtime";
import { ProfileMain } from "./ProfileMain";

export function ProfilePage() {
  const runtime = useRuntime([]);
  const gate = useAuthGate(runtime, { blockGuest: true });
  const ready = gate.status === "ready";
  useSiteNav(ready, gate.user);
  return (
    <>
      <AuthGateOverlay hidden={ready} status={gate.status === "offline" ? "offline" : "checking"} onRetry={gate.retry} />
      <ProfileMain enabled={ready} />
    </>
  );
}
