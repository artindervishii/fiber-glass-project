import { isLocale, negotiateLocale } from './config';

describe('negotiateLocale', () => {
  it('picks the best supported language by quality', () => {
    expect(negotiateLocale('fr-FR,fr;q=0.9,de;q=0.8,en;q=0.7')).toBe('de');
    expect(negotiateLocale('sq-AL')).toBe('sq');
    expect(negotiateLocale('en-GB,en;q=0.9')).toBe('en');
  });

  it('falls back to English for missing or unsupported headers', () => {
    expect(negotiateLocale(null)).toBe('en');
    expect(negotiateLocale('fr,it;q=0.5')).toBe('en');
    expect(negotiateLocale('de;q=0')).toBe('en');
  });

  it('recognises supported locales only', () => {
    expect(isLocale('de')).toBe(true);
    expect(isLocale('DE')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});
