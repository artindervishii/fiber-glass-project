import Storage from 'expo-sqlite/kv-store';

import { currentLanguage, i18next, initI18n, readStoredLanguage, setAppLanguage } from '..';

beforeAll(() => {
  initI18n('en');
});

describe('app language', () => {
  it('changes the language at once and remembers it', async () => {
    await setAppLanguage('de');
    expect(currentLanguage()).toBe('de');
    expect(i18next.t('common:tabs.hours')).toBe('Stunden');
    expect(readStoredLanguage()).toBe('de');

    await setAppLanguage('sq');
    expect(i18next.t('common:tabs.leave')).toBe('Lejet');
    expect(readStoredLanguage()).toBe('sq');
  });

  it('ignores unsupported stored languages', () => {
    Storage.setItemSync('preferences.language', 'fr');
    expect(readStoredLanguage()).toBeNull();
  });

  it('maps error codes to localized text in every language', async () => {
    await setAppLanguage('en');
    expect(i18next.t('errors:code.AUTH_INVALID_CREDENTIALS')).toMatch(/not correct/);
    await setAppLanguage('de');
    expect(i18next.t('errors:code.AUTH_INVALID_CREDENTIALS')).toMatch(/nicht korrekt/);
  });
});
