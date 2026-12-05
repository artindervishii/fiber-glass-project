import type { ReactNode } from 'react';
import { QualificationsLayout } from '@/features/qualifications/QualificationsLayout';

export default function Layout({ children }: { children: ReactNode }) {
  return <QualificationsLayout>{children}</QualificationsLayout>;
}
