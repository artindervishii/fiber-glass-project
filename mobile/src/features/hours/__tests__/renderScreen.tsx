import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import * as ReactNative from 'react-native';

import { renderWithProviders } from '@/components/__tests__/renderWithProviders';

// The first screen test of a file used to load these on first use, inside its own 5 s budget: the theme's
// colour scheme and Appearance module, Pressable, AppState (refetch on foreground), the window size and
// Expo's URL polyfill (the fetch stand-in parses every request URL). Cheap when warm, but seconds with a
// cold transform cache under load, so a full run could time out the first test while the same file passed
// alone. jest.setup.ts preloads the lazy components the same way; these are the ones screens need on top.
const LAZY_SCREEN_MODULES = ['Pressable', 'useColorScheme', 'AppState', 'useWindowDimensions'] as const;
LAZY_SCREEN_MODULES.forEach((name) => void ReactNative[name]);
ReactNative.Appearance.getColorScheme();
void globalThis.URL;

const clients: QueryClient[] = [];

/** Query client like the app's, without retries, so failures show at once. */
export function testQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { retry: false, networkMode: 'always' },
    },
  });
  clients.push(client);
  return client;
}

/** Renders a screen inside the app providers plus TanStack Query. */
export async function renderScreen(ui: ReactElement, client: QueryClient = testQueryClient()) {
  const result = await renderWithProviders(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return { ...result, client };
}

/** Call from afterEach: stops cache timers between tests. */
export function clearTestClients(): void {
  clients.splice(0).forEach((client) => client.clear());
}

/** Fakes only the clock, so "today" is fixed while promises and timers run normally. */
export function freezeToday(date: Date): void {
  jest.useFakeTimers({
    now: date,
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'hrtime',
      'performance',
    ],
  });
}
