import { useEffect, useRef, useState } from "react";
import { getApi } from "../../lib/runtime";
import type { NcApiError, NcUser } from "../../lib/runtime";
import { AdminPanelSection } from "./AdminPanelSection";

interface DashboardSettingsModalProps {
  open: boolean;
  user: NcUser | null;
  runtimeReady: boolean;
  onClose: () => void;
  onUserChange: (user: NcUser) => void;
}

const FOCUSABLE = "button, input, select, textarea";

/** Modal "Enter Code" -> pengaturan admin. Escape menutup, Tab terjebak di dalam modal, fokus dikembalikan saat ditutup. */
export function DashboardSettingsModal({ open, user, runtimeReady, onClose, onUserChange }: DashboardSettingsModalProps) {
  const unlocked = !!(user && user.isAdminUnlocked);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  // Buka: ingat fokus lama dan fokuskan kolom kode (atau kotak dialog bila admin sudah aktif). Tutup: bersihkan + kembalikan fokus.
  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const target = codeRef.current || boxRef.current;
    if (target) target.focus();
    return () => {
      setCode("");
      setError("");
      const el = returnFocus.current;
      if (el && el.focus && document.contains(el)) el.focus();
      returnFocus.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !boxRef.current) return;
      const items = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !(el as HTMLInputElement).disabled && el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const outside = !active || !boxRef.current.contains(active) || active === boxRef.current;
      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function unlock() {
    setError("");
    if (!code) return setError("Masukkan kode akses terlebih dahulu.");
    setBusy(true);
    try {
      const result = await getApi().verifyAdminCode(code);
      if (result && result.valid && result.user) {
        onUserChange(result.user);
        setCode("");
      } else {
        setError("Kode akses salah.");
      }
    } catch (err) {
      const e = err as NcApiError;
      if (e && e.status === 409 && e.payload && e.payload.code === "ADMIN_ALREADY_UNLOCKED") {
        try {
          const fresh = await getApi().me();
          if (fresh && fresh.isAdminUnlocked) {
            onUserChange(fresh);
            setCode("");
            return;
          }
        } catch {
          /* jatuh ke pesan galat di bawah */
        }
      }
      setError((e && e.payload && e.payload.error) || (e && e.message) || "Kode akses salah.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={"dashboard-settings-overlay" + (open ? "" : " hidden")} id="dashboard-settings-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={boxRef} className="dashboard-settings-box" role="dialog" aria-modal="true" aria-labelledby={unlocked ? "dashboard-settings-title-admin" : "dashboard-settings-title-gate"} tabIndex={-1}>
        <h3 id="dashboard-settings-title-gate" className={unlocked ? "hidden" : undefined}>Enter Code</h3>
        <h3 id="dashboard-settings-title-admin" className={unlocked ? undefined : "hidden"}>Pengaturan Admin</h3>
        <div id="admin-unlock-section" className={unlocked ? "hidden" : undefined}>
          <label className="admin-field-label" htmlFor="admin-code-input">Kode</label>
          <input
            ref={codeRef}
            type="password"
            id="admin-code-input"
            className="admin-text-input"
            placeholder="Masukkan kode akses"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!busy) unlock();
              }
            }}
          />
          <p className={"admin-error-text" + (error ? "" : " hidden")} id="admin-unlock-error">{error}</p>
          <button type="button" className="btn-primary admin-full-btn" id="admin-unlock-btn" disabled={busy} onClick={unlock}>Gunakan Kode</button>
        </div>
        {open && unlocked && user && <AdminPanelSection user={user} runtimeReady={runtimeReady} onUserChange={onUserChange} />}
        <button type="button" className="option-item option-item-close" id="dashboard-settings-close-btn" onClick={onClose}>Tutup</button>
      </div>
    </div>
  );
}
