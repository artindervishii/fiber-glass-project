import { render, type RenderOptions } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { type ReactElement, type ReactNode } from 'react';
import { TooltipProvider } from '@/components/overlay/Tooltip';
import { NAMESPACES } from '@/i18n/namespaces';
import type { Messages } from '@/i18n/types';

/** English messages for every namespace, loaded synchronously for tests. */
const modules = import.meta.glob<{ default: Record<string, unknown> }>('../i18n/messages/en/*.json', {
  eager: true,
});
export const messages = Object.fromEntries(
  NAMESPACES.map((ns) => [ns, modules[`../i18n/messages/en/${ns}.json`]!.default]),
) as unknown as Messages;

export function TestProviders({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/Berlin">
      <TooltipProvider>{children}</TooltipProvider>
    </NextIntlClientProvider>
  );
}

/** Render with the providers every component expects (i18n, tooltips). */
export function renderWithProviders(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return render(ui, { wrapper: TestProviders, ...options });
}
