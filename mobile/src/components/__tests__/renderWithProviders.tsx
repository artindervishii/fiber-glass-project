import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18next, initI18n } from '@/i18n';
import { ThemeProvider, type ColorScheme } from '@/theme';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 50, left: 0, right: 0, bottom: 34 },
};

/** Renders inside the app providers (theme, i18n in English, safe areas) like the root layout does. */
export function renderWithProviders(ui: ReactElement, { scheme = 'light' }: { scheme?: ColorScheme } = {}) {
  initI18n('en');
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <I18nextProvider i18n={i18next}>
        <ThemeProvider scheme={scheme}>{ui}</ThemeProvider>
      </I18nextProvider>
    </SafeAreaProvider>,
  );
}
