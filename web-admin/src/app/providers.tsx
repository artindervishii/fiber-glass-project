'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { Toaster } from '@/components/feedback/Toaster';
import { TooltipProvider } from '@/components/overlay/Tooltip';
import { createQueryClient } from '@/lib/api/query';
import { AUTH_ROUTES } from '@/lib/auth/routes';
import { PreferencesProvider } from '@/lib/preferences/PreferencesProvider';
import type { ThemePreference } from '@/lib/preferences/theme';

function currentPath(): string {
  return `${window.location.pathname}${window.location.search}`;
}

export function Providers({ children, theme }: { children: ReactNode; theme: ThemePreference }) {
  const router = useRouter();
  const [queryClient] = useState(() =>
    createQueryClient({
      onSessionEnded: () => {
        const next = encodeURIComponent(currentPath());
        router.replace(`/session-expired?next=${next}`);
      },
      onPasswordChangeRequired: () => router.replace(AUTH_ROUTES.changePassword),
      onMfaSetupRequired: () => router.replace(AUTH_ROUTES.twoStepSetup),
    }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider initialTheme={theme}>
        <TooltipProvider>
          {children}
          <Toaster />
        </TooltipProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
