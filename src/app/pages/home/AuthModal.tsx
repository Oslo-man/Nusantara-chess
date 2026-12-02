import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { LineIcon } from "../../components/LineIcon";
import { countryOptionLabel, getApi, getCountries } from "../../lib/runtime";
import type { NcApiError, NcUser } from "../../lib/runtime";
import type { AuthTab } from "./useHome";

interface AuthModalProps {
  open: boolean;
  tab: AuthTab;
  onTabChange: (tab: AuthTab) => void;
  onClose: () => void;
  onAuthenticated: (user: NcUser) => void;
  registerNotice: string;
  /** skrip countries sudah dimuat */
  countriesReady: boolean;
}

const message = (err: unknown, fallback: string) => (err && (err as NcApiError).message) || fallback;

function LoginForm({ active, open, onAuthenticated }: { active: boolean; open: boolean; onAuthenticated: (u: NcUser) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open && active && firstRef.current) firstRef.current.focus();
  }, [open, active]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      onAuthenticated(await getApi().login(username.trim(), password));
    } catch (err) {
      setError(message(err, "Gagal masuk. Coba lagi."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="login-form" className={"auth-form" + (active ? " active" : "")} onSubmit={submit}>
      <input type="text" id="login-username" placeholder="Username" autoComplete="username" required ref={firstRef} value={username} onChange={(e) => setUsername(e.target.value)} />
      <input type="password" id="login-password" placeholder="Password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit" className="btn" disabled={busy}>Masuk</button>
      <p className="error-msg" id="login-error">{error}</p>
    </form>
  );
}

function RegisterForm({ active, notice, countriesReady, onAuthenticated }: { active: boolean; notice: string; countriesReady: boolean; onAuthenticated: (u: NcUser) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [country, setCountry] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [langTick, setLangTick] = useState(0);

  useEffect(() => {
    if (notice) setError(notice);
  }, [notice]);

  // Daftar negara ikut berganti saat bahasa berganti.
  useEffect(() => {
    const onChanged = () => setLangTick((n) => n + 1);
    window.addEventListener("nusantara:language-changed", onChanged);
    return () => window.removeEventListener("nusantara:language-changed", onChanged);
  }, []);
  const { list, defaultCode } = countriesReady ? getCountries() : { list: [], defaultCode: "" };
  useEffect(() => {
    if (countriesReady && !country && defaultCode) setCountry(defaultCode);
  }, [countriesReady, country, defaultCode]);
  void langTick;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = username.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return setError("Username harus 3-20 karakter, huruf/angka/underscore saja.");
    if (password.length < 6) return setError("Password minimal 6 karakter.");
    if (password.length > 128) return setError("Password maksimal 128 karakter.");
    if (password !== password2) return setError("Password tidak sama.");
    if (!country) return setError("Pilih negara asalmu.");
    setError("");
    setBusy(true);
    try {
      onAuthenticated(await getApi().register(name, password, country));
    } catch (err) {
      setError(message(err, "Gagal mendaftar. Coba lagi."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="register-form" className={"auth-form" + (active ? " active" : "")} onSubmit={submit}>
      <input type="text" id="register-username" placeholder="Username" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />{" "}
      <input type="password" id="register-password" placeholder="Password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />{" "}
      <input type="password" id="register-password2" placeholder="Ulangi Password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />{" "}
      <select id="register-country" className="auth-select" aria-label="Negara" autoComplete="country" required value={country} onChange={(e) => setCountry(e.target.value)}>
        <option value="" disabled>Pilih negara</option>
        {list.map((c) => (
          <option key={c.code} value={c.code}>{countryOptionLabel(c.code)}</option>
        ))}
      </select>
      <button type="submit" className="btn" disabled={busy}>Buat Akun</button>
      <p className="error-msg" id="register-error">{error}</p>
    </form>
  );
}

export function AuthModal({ open, tab, onTabChange, onClose, onAuthenticated, registerNotice, countriesReady }: AuthModalProps) {
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestError, setGuestError] = useState("");

  async function guest() {
    setGuestError("");
    setGuestBusy(true);
    try {
      onAuthenticated(await getApi().guestLogin());
    } catch (err) {
      setGuestError(message(err, "Gagal memulai sesi tamu. Coba lagi."));
    } finally {
      setGuestBusy(false);
    }
  }

  return (
    <div
      className={"auth-modal-overlay" + (open ? "" : " hidden")}
      id="auth-container"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="auth-box" role="dialog" aria-modal="true" aria-labelledby="authModalHeading">
        <button type="button" className="auth-modal-close" id="authModalCloseBtn" aria-label="Tutup" onClick={onClose}>
          <LineIcon>
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </LineIcon>
        </button>
        <h2 id="authModalHeading" className="sr-only">Masuk atau daftar akun</h2>
        <div className="tabs">
          <button className={"tab-btn" + (tab === "login" ? " active" : "")} data-tab="login-form" type="button" onClick={() => onTabChange("login")}>Masuk</button>
          <button className={"tab-btn" + (tab === "register" ? " active" : "")} data-tab="register-form" type="button" onClick={() => onTabChange("register")}>Daftar</button>
        </div>
        <LoginForm active={tab === "login"} open={open} onAuthenticated={onAuthenticated} />
        <RegisterForm active={tab === "register"} notice={registerNotice} countriesReady={countriesReady} onAuthenticated={onAuthenticated} />
        <div className="auth-guest-divider" role="separator" aria-label="atau">
          <span>atau</span>
        </div>
        <button type="button" className="btn-guest" id="guestModeBtn" disabled={guestBusy} onClick={guest}>
          {guestBusy ? "Menyiapkan sesi tamu…" : "Main sebagai Tamu"}
        </button>
        <p className="auth-guest-hint">
          Tanpa daftar - progres tidak tersimpan permanen. Profil, Game Library, dan Leaderboard tetap butuh akun.
        </p>
        <p className="error-msg" id="guest-error">{guestError}</p>
      </div>
    </div>
  );
}
