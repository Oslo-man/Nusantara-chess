import { hostAllowed } from "./host";

function showBlockedNotice(officialUrl: string): void {
  const body = document.createElement("body");
  body.setAttribute("style", "margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#1a1a1a;color:#eee;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px");
  const box = document.createElement("div");
  const title = document.createElement("h1");
  title.textContent = "Salinan tidak resmi";
  title.setAttribute("style", "font-size:22px;margin:0 0 8px");
  const msg = document.createElement("p");
  msg.textContent = "Halaman ini bukan situs resmi NusantaraChess. Silakan buka situs resminya:";
  msg.setAttribute("style", "margin:0 0 16px;opacity:.85");
  box.appendChild(title);
  box.appendChild(msg);
  if (/^https:\/\//.test(officialUrl)) {
    const a = document.createElement("a");
    a.href = officialUrl;
    a.textContent = officialUrl.replace(/^https:\/\//, "");
    a.setAttribute("style", "color:#7fc3ff;font-weight:600");
    box.appendChild(a);
  }
  body.appendChild(box);
  document.title = "NusantaraChess";
  document.documentElement.replaceChildren(body);
}

if (__ANTI_CLONE__ && !hostAllowed(String(location.hostname || "").toLowerCase(), __ALLOWED_HOSTS__)) {
  showBlockedNotice(__OFFICIAL_URL__);
  throw new Error("NusantaraChess: host tidak diizinkan");
}

export {};
