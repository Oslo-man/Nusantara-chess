export function removeRouteCssExcept(tag: string): void {
  document.querySelectorAll("link[data-route-css]").forEach((el) => {
    if (el.getAttribute("data-route-css") !== tag) el.remove();
  });
}

export function loadRouteCss(cssList: string[], tag: string): Promise<void> {
  return cssList.reduce<Promise<void>>(
    (prev, href) =>
      prev.then(
        () =>
          new Promise<void>((resolve) => {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = href;
            link.setAttribute("data-route-css", tag);
            link.onload = () => resolve();
            link.onerror = () => resolve();
            document.head.appendChild(link);
          })
      ),
    Promise.resolve()
  );
}

const vendorLoads = new Map<string, Promise<void>>();

/**
 * Memuat skrip vendor global (chess.js, wrapper Stockfish) sekali saja per sesi lewat tag
 * <script src>. Hanya untuk berkas pihak ketiga di /vendor; kode aplikasi diimpor sebagai modul.
 */
export function loadVendorScript(src: string): Promise<void> {
  const cached = vendorLoads.get(src);
  if (cached) return cached;
  const task = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.setAttribute("data-vendor-script", src);
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Gagal memuat skrip: " + src));
    document.body.appendChild(script);
  });
  vendorLoads.set(src, task);
  task.catch(() => vendorLoads.delete(src));
  return task;
}
