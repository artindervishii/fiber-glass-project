'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { Toaster } from '@/components/feedback/Toaster';
import { TooltipProvider } from '@/components/overlay/Tooltip';
import { createQueryClient } from '@/lib/api/query';

function currentPath(): string {
  return `${window.location.pathname}${window.location.search}`;
}

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(() =>
    createQueryClient({
      onSessionEnded: () => {
        const next = encodeURIComponent(currentPath());
        router.replace(`/session-expired?next=${next}`);
      },
      onPasswordChangeRequired: () => router.replace('/sign-in'),
    }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        {children}
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
