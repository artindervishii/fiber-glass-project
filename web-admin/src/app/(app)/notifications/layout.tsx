import type { ReactNode } from 'react';
import { NotificationsLayout } from '@/features/alerts/NotificationsLayout';

export default function Layout({ children }: { children: ReactNode }) {
  return <NotificationsLayout>{children}</NotificationsLayout>;
}
