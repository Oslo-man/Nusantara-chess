/**
 * Pemeriksaan domain untuk perlindungan anti-kloning. Dipakai di dua titik yang berdiri sendiri:
 * `boot-lock.ts` (saat bundel dimuat) dan `lib/api-client.ts` (setiap permintaan API).
 * Murni client-side, jadi ini penghalang kecil, bukan kontrol keamanan; yang sebenarnya
 * menjaga API adalah `CORS_ORIGINS` di server.
 */

export function isLocalHost(h: string): boolean {
  return (
    h === "localhost" || h === "::1" || h === "[::1]" ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /\.local$/.test(h)
  );
}

export function hostAllowed(host: string, allowed: string[]): boolean {
  if (isLocalHost(host)) return true;
  for (let i = 0; i < allowed.length; i++) {
    const p = allowed[i];
    if (p.charAt(0) === "*" ? host.slice(-(p.length - 1)) === p.slice(1) : host === p) return true;
  }
  return false;
}

/** Melempar galat bila penjaga aktif (build produksi) dan halaman dibuka di domain tak dikenal. */
export function assertHostAllowed(): void {
  if (typeof __ANTI_CLONE__ === "undefined" || !__ANTI_CLONE__) return;
  if (typeof location === "undefined") return;
  if (!hostAllowed(String(location.hostname || "").toLowerCase(), __ALLOWED_HOSTS__)) {
    throw new Error("host tidak diizinkan");
  }
}
