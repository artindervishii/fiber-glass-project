import type { ReactNode } from 'react';

/**
 * Mount point for push registration and notification response handling (owned by the notifications
 * session after gate G2). Mounted once in the root layout; renders its children unchanged.
 */
export function NotificationsBoundary({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
