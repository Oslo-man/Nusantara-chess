"use strict";

const fs = require("fs");
const path = require("path");

// URL internal service `server` (binding `SERVER_URL` di vercel.json). Untuk uji/dev lokal isi SERVER_URL manual,
// mis. http://127.0.0.1:3000/. Rute API server selalu berawalan /api, jadi path dari pemanggil ditambahkan ke "api".
const SERVER_URL = process.env.SERVER_URL; // dibaca saat modul dimuat (di Vercel sudah terisi saat fungsi mulai)

function backendUrl(pathAndQuery: string): URL {
  if (!SERVER_URL) throw new Error("SERVER_URL tidak diisi: deklarasikan binding service `server` di vercel.json.");
  return new URL("api" + pathAndQuery, SERVER_URL.endsWith("/") ? SERVER_URL : SERVER_URL + "/");
}
const CATEGORIES = ["bullet", "blitz", "rapid", "puzzle"];
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

async function fetchJson(pathAndQuery: string): Promise<any> {
  const res = await fetch(backendUrl(pathAndQuery), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("Permintaan API gagal (HTTP " + res.status + ")");
  return res.json();
}

function siteOrigin(req: SrvReq): string {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "site.config.json"), "utf8"));
    return new URL(cfg.siteUrl).origin;
  } catch (err) {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
    return "https://" + host;
  }
}

module.exports = async function handler(req: SrvReq, res: SrvRes) {
  try {
    const payloads = await Promise.all(CATEGORIES.map((c) => fetchJson("/public/leaderboard?category=" + c + "&limit=100")));
    const names = new Set<string>();
    for (const p of payloads) {
      const rows = p && Array.isArray(p.leaderboard) ? p.leaderboard : [];
      for (const row of rows) {
        if (row && typeof row.username === "string" && USERNAME_RE.test(row.username)) names.add(row.username);
      }
    }
    const origin = siteOrigin(req);
    const lastmod = new Date().toISOString().slice(0, 10);
    const entries = [...names].sort().map(
      (n) => "  <url>\n    <loc>" + origin + "/profile/" + encodeURIComponent(n) + "</loc>\n    <lastmod>" + lastmod + "</lastmod>\n  </url>"
    );
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      entries.join("\n") + (entries.length ? "\n" : "") +
      "</urlset>\n";
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.end(xml);
  } catch (err) {
    console.error("[sitemap-profiles] Gagal membuat sitemap profil:", err);
    res.statusCode = 503;
    res.setHeader("Cache-Control", "no-store");
    res.end("Sitemap profil sementara tidak tersedia.");
  }
};
