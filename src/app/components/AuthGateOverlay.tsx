interface AuthGateOverlayProps {
  hidden?: boolean;
  /** "offline": server tak terjangkau, tampilkan tombol coba lagi. */
  status?: "checking" | "offline";
  onRetry?: () => void;
}

export function AuthGateOverlay({ hidden, status = "checking", onRetry }: AuthGateOverlayProps) {
  const offline = status === "offline";
  return (
    <div id="authGateOverlay" className="auth-gate-overlay" hidden={hidden}>
      {!offline && <div className="auth-gate-spinner" />}
      <div className="auth-gate-text">
        {offline ? "Tidak bisa menghubungi server. Sesi login Anda tetap tersimpan." : "Memeriksa sesi masuk…"}
      </div>
      {offline && (
        <button type="button" id="authGateRetryBtn" className="auth-gate-retry" onClick={onRetry}>
          Coba lagi
        </button>
      )}
    </div>
  );
}
