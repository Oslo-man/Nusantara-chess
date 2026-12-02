import fs from "node:fs";
import path from "node:path";

function normalizeHost(raw) {
  let h = String(raw || "").trim().toLowerCase();
  if (!h) return "";
  h = h.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  h = h.split(/[/?#]/)[0];
  h = h.replace(/:\d+$/, "");
  return /^(\*\.)?[a-z0-9.-]+$/.test(h) ? h : "";
}

export function resolveAntiClone(root) {
  const enabled = process.env.ANTI_CLONE !== "0";
  const site = JSON.parse(fs.readFileSync(path.join(root, "site.config.json"), "utf8"));
  const officialUrl = String(site.siteUrl || "").replace(/\/+$/, "");
  const hosts = new Set();
  const add = (v) => { const h = normalizeHost(v); if (h) hosts.add(h); };

  add(officialUrl);
  String(process.env.ANTI_CLONE_HOSTS || "").split(",").forEach(add);
  add(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  add(process.env.VERCEL_URL);
  add(process.env.VERCEL_BRANCH_URL);

  return { enabled, officialUrl, hosts: [...hosts].sort() };
}
