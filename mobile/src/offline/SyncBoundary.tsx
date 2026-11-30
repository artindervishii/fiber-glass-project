import type { ReactNode } from 'react';

/**
 * Mount point for the offline outbox and sync engine (owned by the attendance session after gate G2).
 * Mounted once in the root layout inside the query and theme providers; renders its children unchanged.
 */
export function SyncBoundary({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
