/** Daftar menu navigasi situs + ikon. Sumber tunggal untuk sidebar, bottombar, drawer, dan `navIconSvg` legacy. */
export interface MenuItem {
  href: string;
  label: string;
  /** isi <svg> (markup tepercaya dari konstanta ini) */
  icon: string;
  bottom?: boolean;
  matchPrefix?: boolean;
}

export const MENU_ITEMS: MenuItem[] = [
  {
    href: "/",
    label: "Beranda",
    icon: '<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10v9a1 1 0 0 0 1 1h3v-6h4v6h3a1 1 0 0 0 1-1v-9"/>',
    bottom: true
  },
  {
    href: "/play",
    label: "Bermain",
    icon: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    bottom: true
  },
  {
    href: "/puzzles",
    label: "Puzzle",
    icon: '<path d="M6 8h4.5a2 2 0 1 1 3 0H18a1 1 0 0 1 1 1v3.5a2 2 0 1 0 0 3V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/>',
    bottom: true
  },
  {
    href: "/lessons",
    label: "Lesson",
    icon: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    bottom: true,
    matchPrefix: true
  },
  {
    href: "/bot",
    label: "Lawan Bot",
    icon: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4"/><circle cx="12" cy="3.2" r="1" fill="currentColor"/><path d="M2 13v3M22 13v3"/><circle cx="9" cy="13" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="13" r="1.3" fill="currentColor" stroke="none"/><path d="M9 17h6"/>'
  },
  {
    href: "/gamereview",
    label: "Game Review",
    icon: '<circle cx="10.5" cy="10.5" r="7"/><path d="m15.7 15.7 4.8 4.8"/><path d="M10.5 7.3v6.4M7.3 10.5h6.4"/><path d="M10.5 10.5V7.3a3.2 3.2 0 0 1 3.2 3.2zM10.5 10.5v3.2a3.2 3.2 0 0 1-3.2-3.2z" fill="currentColor"/>'
  },
  {
    href: "/library",
    label: "Game Library",
    icon: '<path d="M4 4h4v16H4z"/><path d="M10 4h4v16h-4z"/><path d="M16 6l4-1 2 15-4 1z"/>'
  },
  {
    href: "/leaderboard",
    label: "Leaderboard",
    icon: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v6a5 5 0 0 1-10 0V4z"/><path d="M7 6H4a2 2 0 0 0 2 4"/><path d="M17 6h3a2 2 0 0 1-2 4"/>'
  },
  {
    href: "/profile",
    label: "Profil",
    icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'
  }
];

export const DEFAULT_AVATAR_SVG =
  '<svg class="avatar-default-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="4.2"/><path d="M3.8 21.2c0-4.5 3.7-8.1 8.2-8.1s8.2 3.6 8.2 8.1z"/></svg>';

export function iconSvg(inner: string): string {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
}

export function isCurrent(item: MenuItem, currentPage: string): boolean {
  if (item.href === currentPage) return true;
  return !!item.matchPrefix && currentPage.indexOf(item.href + "/") === 0;
}
