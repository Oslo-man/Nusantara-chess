import { useEffect, useRef, useState } from "react";
import { getApi } from "../../lib/runtime";
import type { NcApiError, NcUser } from "../../lib/runtime";

interface Level {
  tier: string;
  base: number;
  locked: boolean;
}

const LEVELS: Level[] = [
  { tier: "Menengah", base: 1400, locked: false },
  { tier: "Tingkat Lanjut", base: 1800, locked: false },
  { tier: "Ahli", base: 2200, locked: false },
  { tier: "Calon Master", base: 2500, locked: false },
  { tier: "Master", base: 2700, locked: true },
  { tier: "Grandmaster", base: 3000, locked: true },
  { tier: "Super Grandmaster", base: 3100, locked: true }
];

const KEY_ERRORS: Record<string, string> = {
  invalid: "Kode salah untuk level ini.",
  wrong_type: "Kode ini bukan untuk level ini.",
  used: "Kode ini sudah pernah dipakai."
};

interface LevelSelectModalProps {
  visible: boolean;
  onChosen: (user: NcUser) => void;
  onAlreadyChosen: (message: string) => void;
}

export function LevelSelectModal({ visible, onChosen, onAlreadyChosen }: LevelSelectModalProps) {
  const [chosen, setChosen] = useState<Level | null>(null);
  const [password, setPassword] = useState("");
  const [verified, setVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const verifyRun = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const invalidate = () => {
    verifyRun.current++;
    setVerifying(false);
    setVerified(false);
    setError("");
    setOk("");
  };

  useEffect(() => {
    if (chosen && chosen.locked && inputRef.current) inputRef.current.focus();
  }, [chosen]);

  function choose(level: Level) {
    setChosen(level);
    setPassword("");
    invalidate();
  }

  async function verify() {
    if (!chosen || !chosen.locked || verifying) return;
    const code = password.trim();
    if (!code) {
      setError("Masukkan kode terlebih dahulu.");
      setOk("");
      if (inputRef.current) inputRef.current.focus();
      return;
    }
    const run = ++verifyRun.current;
    setError("");
    setOk("");
    setVerifying(true);
    setVerified(false);
    try {
      const result = await getApi().verifyLevelPassword(chosen.base, code);
      if (run !== verifyRun.current) return;
      setVerified(result.valid);
      if (result.valid) setOk("Kode valid. Lanjutkan dengan tombol di bawah.");
      else setError(KEY_ERRORS[result.reason || ""] || KEY_ERRORS.invalid);
    } catch (err) {
      if (run !== verifyRun.current) return;
      setVerified(false);
      setError((err as NcApiError).message || "Gagal memeriksa password. Coba lagi.");
    } finally {
      if (run === verifyRun.current) setVerifying(false);
    }
  }

  async function confirm() {
    if (!chosen || confirming || (chosen.locked && !verified)) return;
    setConfirming(true);
    try {
      const patch: Record<string, unknown> = {
        levelChosen: true,
        eloBullet: chosen.base,
        eloBlitz: chosen.base,
        eloRapid: chosen.base,
        puzzleRating: chosen.base
      };
      if (chosen.locked) patch.levelPassword = password.trim();
      const updated = await getApi().updateProfile(patch);
      setChosen(null);
      setVerified(false);
      onChosen(updated);
    } catch (err) {
      const e = err as NcApiError;
      if (e && e.payload && e.payload.code === "LEVEL_ALREADY_CHOSEN") {
        setChosen(null);
        setVerified(false);
        onAlreadyChosen(e.message);
      } else {
        alert(e.message || "Gagal menyimpan level awal.");
        if (chosen.locked) {
          setVerified(false);
          setOk("");
          setError(e.message || "Password level tidak sesuai.");
        }
      }
    } finally {
      setConfirming(false);
    }
  }

  let confirmText = "Pilih level dulu";
  let confirmDisabled = true;
  if (chosen) {
    if (chosen.locked && !verified) confirmText = "Verifikasi password dulu";
    else {
      confirmText = "Mulai sebagai " + chosen.tier + " (Rating " + chosen.base + ")";
      confirmDisabled = confirming;
    }
  }

  let verifyText = "Verifikasi";
  if (verifying) verifyText = "Memverifikasi…";
  else if (verified) verifyText = "Terverifikasi";
  const verifyDisabled = verifying || verified || password.trim().length === 0;

  return (
    <div className={"auth-modal-overlay" + (visible ? "" : " hidden")} id="level-select-view">
      <div className="auth-box level-select-box" role="dialog" aria-modal="true" aria-labelledby="levelSelectHeading">
        <h2 id="levelSelectHeading">Pilih Level Permainan Anda</h2>
        <p className="level-select-hint">
          Level ini menentukan rating awal permainan DAN puzzle Anda - bisa naik/turun lewat permainan sungguhan setelah ini, tapi hanya bisa dipilih sekali di sini.
        </p>
        <div className="difficulty-grid">
          {LEVELS.map((level) => (
            <button
              key={level.base}
              className={"difficulty-card" + (chosen && chosen.base === level.base ? " selected" : "")}
              data-tier={level.tier}
              data-base={level.base}
              data-protected={level.locked ? "1" : undefined}
              onClick={() => choose(level)}
            >
              <span className="tier-name">{(level.locked ? "🔐 " : "") + level.tier}</span>
              <span className="tier-elo">{"Rating " + level.base}</span>
            </button>
          ))}
        </div>
        <div className={"level-password-prompt" + (chosen && chosen.locked ? "" : " hidden")} id="level-password-prompt">
          <label htmlFor="level-password-input" id="level-password-label">
            {chosen && chosen.locked ? "Level " + chosen.tier + " butuh password." : "Level ini butuh password."}
          </label>
          <div className="level-password-row">
            <input
              type="password"
              id="level-password-input"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Masukkan password level"
              ref={inputRef}
              value={password}
              onChange={(e) => {
                if (verifying || verified || error || ok) invalidate();
                setPassword(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  verify();
                }
              }}
            />
            <button type="button" className="btn-verify" id="verify-level-btn" disabled={verifyDisabled} onClick={verify}>{verifyText}</button>
          </div>
          <p className="error-msg" id="level-password-error" role="alert">{error}</p>
          <p className="level-password-ok" id="level-password-ok" role="status">{ok}</p>
        </div>
        <button className="btn-primary" id="confirm-level-btn" disabled={confirmDisabled} onClick={confirm}>{confirmText}</button>
      </div>
    </div>
  );
}
