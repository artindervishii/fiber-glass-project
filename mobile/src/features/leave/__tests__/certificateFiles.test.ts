import { i18next, initI18n } from '@/i18n';

import { photoFileName } from '../certificates/fileRules';
import { certificateSentCaption, newestDocument } from '../presentation';

const NOW = new Date(2026, 10, 30, 18, 45);

beforeEach(async () => {
  initI18n('en');
  await i18next.changeLanguage('en');
});

describe('photo file names', () => {
  it('replaces the media ID Android gives library photos with the drawn name', () => {
    expect(photoFileName('66.jpg', 'image/jpeg', NOW)).toBe('certificate_30-11.jpg');
    expect(photoFileName('1000000033.jpg', 'image/jpeg', NOW)).toBe('certificate_30-11.jpg');
    expect(photoFileName('3f2504e0-4f89-11d3-9a0c-0305e82c3301.jpeg', 'image/jpeg', NOW)).toBe(
      'certificate_30-11.jpg',
    );
  });

  it('names camera photos, which have no name of their own, the same way', () => {
    expect(photoFileName(null, 'image/jpeg', NOW)).toBe('certificate_30-11.jpg');
    expect(photoFileName(undefined, 'image/png', NOW)).toBe('certificate_30-11.png');
  });

  it('keeps a real name and gives it the extension of the file actually handed over', () => {
    expect(photoFileName('IMG_2041.jpg', 'image/jpeg', NOW)).toBe('IMG_2041.jpg');
    // The picker converts HEIC to JPEG when it recompresses.
    expect(photoFileName('IMG_2041.HEIC', 'image/jpeg', NOW)).toBe('IMG_2041.jpg');
  });

  it('writes the fallback name in the app language', async () => {
    await i18next.changeLanguage('de');
    expect(photoFileName('66.jpg', 'image/jpeg', NOW)).toBe('bescheinigung_30-11.jpg');
    await i18next.changeLanguage('sq');
    expect(photoFileName(null, 'image/jpeg', NOW)).toBe('raport_30-11.jpg');
  });
});

describe('certificate sent caption', () => {
  const options = {
    timeZone: 'Europe/Berlin',
    language: 'en' as const,
    now: new Date('2026-11-30T17:45:00Z'),
  };

  it('says who it went to and when, in the employee’s time zone (field/certificate-added)', () => {
    expect(certificateSentCaption('2026-11-30T17:41:00Z', 'Markus Vogel', options)).toBe(
      'Sent to Markus Vogel today at 18:41.',
    );
  });

  it('names the day when it was not today', () => {
    expect(certificateSentCaption('2026-11-28T08:05:00Z', 'Markus Vogel', options)).toBe(
      'Sent to Markus Vogel on 28 Nov at 09:05.',
    );
  });

  it('counts the day in the employee’s zone, not UTC', () => {
    // 23:30 UTC on 29 Nov is already 30 Nov in Berlin.
    expect(certificateSentCaption('2026-11-29T23:30:00Z', 'Markus Vogel', options)).toBe(
      'Sent to Markus Vogel today at 00:30.',
    );
  });

  it('leaves the name out when no reviewer is known', () => {
    expect(certificateSentCaption('2026-11-30T17:41:00Z', undefined, options)).toBe('Sent today at 18:41.');
  });

  it('reads in German', async () => {
    await i18next.changeLanguage('de');
    expect(
      certificateSentCaption('2026-11-30T17:41:00Z', 'Markus Vogel', { ...options, language: 'de' }),
    ).toBe('Heute um 18:41 an Markus Vogel gesendet.');
  });
});

describe('newest document', () => {
  it('is the one uploaded last, whatever the order', () => {
    const documents = [
      { id: 'a', uploadedAt: '2026-11-30T08:00:00Z' },
      { id: 'b', uploadedAt: '2026-11-30T17:41:00Z' },
      { id: 'c', uploadedAt: '2026-11-30T12:00:00Z' },
    ];
    expect(newestDocument(documents)?.id).toBe('b');
    expect(newestDocument([])).toBeUndefined();
  });
});
