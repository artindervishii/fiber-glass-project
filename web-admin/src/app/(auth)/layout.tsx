import type { ReactNode } from 'react';
import { AuthFrame } from '@/features/auth/AuthFrame';

/** Sign-in pages: no session needed for the frame; each page checks what it needs. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthFrame year={new Date().getFullYear()}>{children}</AuthFrame>;
}
