import { useEffect, useState } from "react";
import { announceUserUpdated, countryOptionLabel, flagEmoji, getApi, getCountries, resizeAvatar } from "../../lib/runtime";
import type { NcApiError, NcUser } from "../../lib/runtime";

const PLAYER_ELO_MIN = 1300;
const PLAYER_ELO_MAX = 3200;
const UCI_ELO_MIN = 1320;
const UCI_ELO_MAX = 3190;

const TITLES = [
  ["", "Tanpa gelar"],
  ["CM", "CM – Candidate Master"],
  ["NM", "NM – National Master"],
  ["FM", "FM – FIDE Master"],
  ["IM", "IM – International Master"],
  ["GM", "GM – Grandmaster"],
  ["WCM", "WCM – Woman Candidate Master"],
  ["WFM", "WFM – Woman FIDE Master"],
  ["WIM", "WIM – Woman International Master"],
  ["WGM", "WGM – Woman Grandmaster"]
];

function parseWholeNumber(raw: string): number {
  const t = String(raw == null ? "" : raw).trim();
  return /^\d{1,6}$/.test(t) ? parseInt(t, 10) : NaN;
}

function parseJsonObject(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === "object") return Array.isArray(v) ? null : (v as Record<string, unknown>);
  try {
    const o = JSON.parse(String(v));
    return o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const apiError = (err: unknown, fallback: string): string => {
  const e = err as NcApiError | null;
  return (e && e.payload && e.payload.error) || fallback;
};

const clampElo = (n: number) => Math.max(UCI_ELO_MIN, Math.min(UCI_ELO_MAX, n));

interface AdminPanelSectionProps {
  user: NcUser;
  /** skrip bersama (daftar negara, pengubah ukuran gambar) sudah dimuat */
  runtimeReady: boolean;
  onUserChange: (user: NcUser) => void;
}

/** Panel admin (Elo akun, proteksi Elo, lawan custom). Dipasang ulang tiap modal dibuka, jadi form terisi dari pengguna saat itu. */
export function AdminPanelSection({ user, runtimeReady, onUserChange }: AdminPanelSectionProps) {
  const defaultCountry = getCountries().defaultCode;
  const [elo, setElo] = useState({ bullet: String(user.eloBullet ?? ""), blitz: String(user.eloBlitz ?? ""), rapid: String(user.eloRapid ?? "") });
  const [protectedOn, setProtectedOn] = useState(!!user.eloProtected);
  const [eloError, setEloError] = useState("");
  const [eloBusy, setEloBusy] = useState(false);
  const [protBusy, setProtBusy] = useState(false);

  const customOf = (u: NcUser) => parseJsonObject(u.customOpponent);
  const [name, setName] = useState("");
  const [customElo, setCustomElo] = useState("");
  const [title, setTitle] = useState("");
  const [country, setCountry] = useState(defaultCountry);
  const [file, setFile] = useState<File | null>(null);
  const [savedPhoto, setSavedPhoto] = useState("");
  const [filePreview, setFilePreview] = useState("");
  const [customError, setCustomError] = useState("");
  const [customBusy, setCustomBusy] = useState(false);
  const [fileKey, setFileKey] = useState(0);

  function fillCustom(u: NcUser) {
    const c = customOf(u);
    if (!c || !c.name) return;
    const savedTitle = String(c.title || "").toUpperCase();
    setName(String(c.name));
    setCustomElo(c.elo == null ? "" : String(c.elo));
    setTitle(TITLES.some(([v]) => v === savedTitle) ? savedTitle : "");
    setCountry(String(c.country || defaultCountry || ""));
    setFile(null);
    setFileKey((k) => k + 1);
    const overrides = parseJsonObject(u.botAvatarOverrides) || {};
    setSavedPhoto(String(overrides[String(c.name)] || ""));
  }

  useEffect(() => {
    fillCustom(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya saat dipasang (modal dibuka)
  }, []);

  useEffect(() => {
    if (!file) {
      setFilePreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const custom = customOf(user);
  const preview = filePreview || savedPhoto;

  async function saveElo() {
    setEloError("");
    const patch = { eloBullet: parseWholeNumber(elo.bullet), eloBlitz: parseWholeNumber(elo.blitz), eloRapid: parseWholeNumber(elo.rapid) };
    for (const v of Object.values(patch)) {
      if (!Number.isFinite(v)) return setEloError("Semua kolom Elo harus diisi bilangan bulat tanpa desimal.");
      if (v < PLAYER_ELO_MIN || v > PLAYER_ELO_MAX) return setEloError("Elo akun harus angka antara " + PLAYER_ELO_MIN + " dan " + PLAYER_ELO_MAX + ".");
    }
    setEloBusy(true);
    try {
      const updated = await getApi().setAdminElo(patch);
      onUserChange(updated);
      announceUserUpdated(updated);
      setElo({ bullet: String(updated.eloBullet ?? ""), blitz: String(updated.eloBlitz ?? ""), rapid: String(updated.eloRapid ?? "") });
    } catch (err) {
      setEloError(apiError(err, "Gagal menyimpan Elo."));
    } finally {
      setEloBusy(false);
    }
  }

  async function toggleProtection(enabled: boolean) {
    setEloError("");
    setProtectedOn(enabled);
    setProtBusy(true);
    try {
      onUserChange(await getApi().setAdminEloProtection(enabled));
    } catch (err) {
      setProtectedOn(!enabled);
      setEloError(apiError(err, "Gagal menyimpan proteksi Elo."));
    } finally {
      setProtBusy(false);
    }
  }

  async function saveCustom() {
    setCustomError("");
    const trimmed = name.trim();
    const n = parseWholeNumber(customElo);
    if (!trimmed) return setCustomError("Nama lawan custom wajib diisi.");
    if (!Number.isFinite(n)) return setCustomError("Elo lawan custom wajib diisi bilangan bulat tanpa desimal.");
    if (n < UCI_ELO_MIN || n > UCI_ELO_MAX) return setCustomError("Elo lawan custom harus angka antara " + UCI_ELO_MIN + " dan " + UCI_ELO_MAX + ".");
    setCustomBusy(true);
    try {
      const payload: { name: string; elo: number; title: string; country: string; avatarImage?: string } = { name: trimmed, elo: n, title, country };
      if (file) payload.avatarImage = await resizeAvatar(file);
      const updated = await getApi().setAdminCustomOpponent(payload);
      onUserChange(updated);
      fillCustom(updated);
    } catch (err) {
      setCustomError(apiError(err, (err instanceof Error && err.message) || "Gagal menyimpan lawan custom."));
    } finally {
      setCustomBusy(false);
    }
  }

  async function clearCustom() {
    setCustomError("");
    setCustomBusy(true);
    try {
      onUserChange(await getApi().clearAdminCustomOpponent());
      setName("");
      setCustomElo("");
      setTitle("");
      setFile(null);
      setFileKey((k) => k + 1);
      setSavedPhoto("");
      setCountry(defaultCountry);
    } catch (err) {
      setCustomError(apiError(err, "Gagal menghapus lawan custom."));
    } finally {
      setCustomBusy(false);
    }
  }

  const enter = (action: () => void) => (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    action();
  };
  const eloField = (key: "bullet" | "blitz" | "rapid", label: string) => (
    <>
      <label className="admin-field-label" htmlFor={"admin-elo-" + key}>{label}</label>
      <input
        type="number"
        id={"admin-elo-" + key}
        className="admin-text-input"
        inputMode="numeric"
        min={PLAYER_ELO_MIN}
        max={PLAYER_ELO_MAX}
        step={1}
        value={elo[key]}
        onChange={(e) => setElo({ ...elo, [key]: e.target.value })}
        onKeyDown={enter(saveElo)}
      />
    </>
  );
  const customEloNumber = parseInt(customElo, 10);

  return (
    <div id="admin-panel-section">
      <p className="admin-unlocked-badge">✓ Fitur admin aktif</p>
      <div className="admin-group">
        <div className="admin-group-title">Elo Akun</div>
        <label className="admin-toggle-row">
          <input type="checkbox" id="admin-elo-protection-toggle" checked={protectedOn} disabled={protBusy} onChange={(e) => toggleProtection(e.target.checked)} />
          <span>Elo tidak turun saat kalah</span>
        </label>
        <p className="admin-hint-text">Proteksi langsung tersimpan saat dicentang. Angka Elo di bawah tersimpan lewat tombol Simpan Elo.</p>
        {eloField("bullet", "Bullet")}
        {eloField("blitz", "Blitz")}
        {eloField("rapid", "Rapid")}
        <p className="admin-hint-text">Rentang Elo akun pemain: 1300–3200.</p>
        <p className={"admin-error-text" + (eloError ? "" : " hidden")} id="admin-elo-error">{eloError}</p>
        <button type="button" className="btn-primary admin-full-btn" id="admin-elo-save-btn" disabled={eloBusy} onClick={saveElo}>Simpan Elo</button>
      </div>
      <div className="admin-group">
        <div className="admin-group-title">Lawan Custom</div>
        <label className="admin-field-label" htmlFor="admin-custom-name">Nama</label>
        <input type="text" id="admin-custom-name" className="admin-text-input" maxLength={40} placeholder="Nama lawan" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={enter(saveCustom)} />
        <label className="admin-field-label" htmlFor="admin-custom-photo">Foto Profil</label>
        <div className="admin-photo-row">
          <img id="admin-custom-photo-preview" className={"admin-photo-preview" + (preview ? "" : " hidden")} alt="Foto lawan custom" src={preview || undefined} />
          <input key={fileKey} type="file" id="admin-custom-photo" className="admin-text-input" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile((e.target.files && e.target.files[0]) || null)} />
        </div>
        <label className="admin-field-label" htmlFor="admin-custom-country">Negara</label>
        <select id="admin-custom-country" className="admin-text-input" value={country} onChange={(e) => setCountry(e.target.value)}>
          {runtimeReady && getCountries().list.map((c) => <option key={c.code} value={c.code}>{countryOptionLabel(c.code)}</option>)}
        </select>
        <label className="admin-field-label" htmlFor="admin-custom-title">Gelar Catur Resmi</label>
        <select id="admin-custom-title" className="admin-text-input" value={title} onChange={(e) => setTitle(e.target.value)}>
          {TITLES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
        <label className="admin-field-label" htmlFor="admin-custom-elo">Elo Lawan (1320–3190)</label>
        <div className="admin-elo-pick">
          <input
            type="range"
            id="admin-custom-elo-range"
            min={UCI_ELO_MIN}
            max={UCI_ELO_MAX}
            step={1}
            value={Number.isFinite(customEloNumber) ? clampElo(customEloNumber) : UCI_ELO_MIN}
            onChange={(e) => setCustomElo(e.target.value)}
            aria-label="Geser untuk memilih Elo lawan"
          />
          <input type="number" id="admin-custom-elo" className="admin-text-input" inputMode="numeric" min={UCI_ELO_MIN} max={UCI_ELO_MAX} step={1} placeholder="Contoh: 2500" value={customElo} onChange={(e) => setCustomElo(e.target.value)} onKeyDown={enter(saveCustom)} />
        </div>
        <p className="admin-hint-text">Elo lawan custom (1320–3190) otomatis dipakai sebagai Elo UCI Stockfish lawan. Foto dipilih dari galeri/berkas perangkat. Negara menentukan bendera lawan di papan.</p>
        <p className={"admin-error-text" + (customError ? "" : " hidden")} id="admin-custom-error">{customError}</p>
        <div className="admin-btn-row">
          <button type="button" className="btn-primary admin-full-btn" id="admin-custom-save-btn" disabled={customBusy} onClick={saveCustom}>Simpan Lawan Custom</button>
          <button type="button" className="btn-secondary admin-full-btn" id="admin-custom-clear-btn" disabled={customBusy} onClick={clearCustom}>Hapus Lawan Custom</button>
        </div>
        <p className={"admin-status-text" + (custom && custom.name ? "" : " hidden")} id="admin-custom-status">
          {custom && custom.name ? "Lawan custom aktif: " + (flagEmoji(String(custom.country || defaultCountry)) ? flagEmoji(String(custom.country || defaultCountry)) + " " : "") + custom.name + " (" + custom.elo + " Elo)" : ""}
        </p>
      </div>
    </div>
  );
}
