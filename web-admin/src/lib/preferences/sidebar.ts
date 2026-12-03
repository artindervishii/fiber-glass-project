/** Sidebar width picked on this browser. Without the cookie it follows the drawn breakpoints. */
export const SIDEBAR_COOKIE = 'fg_sidebar';

/** auto: full width from 1440 px, the 64 px icon rail from 1280 px, the menu drawer below. */
export type SidebarPreference = 'auto' | 'collapsed' | 'expanded';

export function parseSidebar(value: string | undefined | null): SidebarPreference {
  return value === 'collapsed' || value === 'expanded' ? value : 'auto';
}
