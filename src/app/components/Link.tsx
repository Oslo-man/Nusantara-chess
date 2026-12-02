import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { navigate } from "../router/navigation";
import { normalizeHref } from "../routes";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string };

/**
 * Link internal SPA. Tetap merender `data-route-link` agar markup SSR/CSS lama tidak berubah
 * dan tetap bisa dipakai tanpa JavaScript (href biasa).
 */
export function Link({ href, onClick, ...rest }: LinkProps) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!href || href === "#") return;
    e.preventDefault();
    navigate(normalizeHref(href));
  }
  return <a {...rest} href={href} data-route-link="" onClick={handleClick} />;
}
