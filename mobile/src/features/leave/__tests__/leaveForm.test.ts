import { initI18n } from '@/i18n';

import { checkFile, formatFileSize, resolveMimeType, safeFileName } from '../certificates/fileRules';
import { buildLeaveRequest, canSubmit, leaveFieldFor, leaveFormSchema, previewVerdict } from '../leaveForm';
import { formatDateRange, historyRequests, leaveRowCaption, upcomingRequests } from '../presentation';
import type { LeavePreview, LeaveRequest } from '../types';

beforeAll(() => {
  initI18n('en');
});

function issues(input: unknown): Record<string, string> {
  const result = leaveFormSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
}

describe('leave form validation', () => {
  it('asks for the end date (forms/leave-validation)', () => {
    expect(issues({ type: 'ANNUAL', from: '2026-12-14', to: null, note: '' })).toEqual({ to: 'TO_REQUIRED' });
    expect(issues({ type: 'ANNUAL', from: null, to: null, note: '' })).toEqual({
      from: 'FROM_REQUIRED',
      to: 'TO_REQUIRED',
    });
  });

  it('rejects an end before the start and an overlong note', () => {
    expect(issues({ type: 'SICK', from: '2026-12-14', to: '2026-12-10', note: 'x'.repeat(501) })).toEqual({
      to: 'RANGE_INVALID',
      note: 'NOTE_TOO_LONG',
    });
  });

  it('builds the request body', () => {
    const values = { type: 'SICK' as const, from: '2026-11-30', to: '2026-12-02', note: ' Flu. ' };
    expect(buildLeaveRequest(values, { documentIds: ['d-1'] })).toEqual({
      type: 'SICK',
      startDate: '2026-11-30',
      endDate: '2026-12-02',
      note: 'Flu.',
      documentIds: ['d-1'],
    });
    expect(
      buildLeaveRequest({ ...values, type: 'ANNUAL', note: '' }, { takeShortfallAsUnpaid: true }),
    ).toEqual({
      type: 'ANNUAL',
      startDate: '2026-11-30',
      endDate: '2026-12-02',
      takeShortfallAsUnpaid: true,
    });
  });

  it('maps server field names', () => {
    expect(leaveFieldFor('startDate')).toBe('from');
    expect(leaveFieldFor('endDate')).toBe('to');
    expect(leaveFieldFor('documentIds')).toBeNull();
  });
});

describe('preview verdict', () => {
  const preview = (overrides: Partial<LeavePreview>): LeavePreview => ({
    workingDays: 5,
    excludedDates: [],
    balanceBefore: 6,
    balanceAfter: 1,
    shortfallDays: 0,
    overlapping: [],
    certificateRequired: false,
    ...overrides,
  });

  it('blocks submit on a shortfall of annual leave only', () => {
    const short = preview({ workingDays: 10, shortfallDays: 4, shortenedEndDate: '2026-12-14' });
    expect(previewVerdict('ANNUAL', short)).toEqual({
      shortfall: true,
      overlap: false,
      noWorkingDays: false,
    });
    expect(canSubmit(previewVerdict('ANNUAL', short))).toBe(false);
    expect(previewVerdict('UNPAID', short).shortfall).toBe(false);
  });

  it('blocks overlaps and ranges without working days', () => {
    const overlap = preview({
      overlapping: [
        { id: 'x', type: 'ANNUAL', status: 'PENDING', startDate: '2026-12-04', endDate: '2026-12-04' },
      ],
    });
    expect(canSubmit(previewVerdict('ANNUAL', overlap))).toBe(false);
    expect(canSubmit(previewVerdict('ANNUAL', preview({ workingDays: 0 })))).toBe(false);
    expect(canSubmit(previewVerdict('ANNUAL', undefined))).toBe(true);
  });
});

describe('certificate file rules', () => {
  it('accepts photos and PDFs up to 10 MB', () => {
    expect(checkFile({ mimeType: 'image/jpeg', sizeBytes: 10 * 1024 * 1024 })).toBeNull();
    expect(checkFile({ mimeType: 'application/pdf', sizeBytes: 420_000 })).toBeNull();
    expect(checkFile({ mimeType: 'image/heic', sizeBytes: 1 })).toBeNull();
    expect(checkFile({ mimeType: 'image/jpeg', sizeBytes: 10 * 1024 * 1024 + 1 })).toBe('DOCUMENT_TOO_LARGE');
    expect(checkFile({ mimeType: 'application/zip', sizeBytes: 1 })).toBe('DOCUMENT_TYPE_NOT_ALLOWED');
  });

  it('finds the type from the extension when the picker gives none', () => {
    expect(resolveMimeType('Scan.PDF', null)).toBe('application/pdf');
    expect(resolveMimeType('photo.jpg', 'image/jpg')).toBe('image/jpeg');
    expect(resolveMimeType('IMG_1.HEIC', 'application/octet-stream')).toBe('image/heic');
  });

  it('formats sizes and file names', () => {
    expect(formatFileSize(1_887_437)).toBe('1.8 MB');
    expect(formatFileSize(1_887_437, 'de')).toBe('1,8 MB');
    expect(formatFileSize(430_080)).toBe('420 KB');
    expect(safeFileName('Krank meldung (2).pdf', 'pdf')).toBe('Krank_meldung_2_.pdf');
  });
});

describe('leave dates', () => {
  it('writes ranges as drawn', () => {
    expect(formatDateRange('2026-12-04', '2026-12-04', { language: 'en' })).toBe('Fri, 4 Dec');
    expect(formatDateRange('2026-12-23', '2026-12-31', { language: 'en' })).toBe('23 – 31 Dec');
    expect(formatDateRange('2026-11-30', '2026-12-02', { language: 'en', withYear: true })).toBe(
      '30 Nov – 2 Dec 2026',
    );
    expect(formatDateRange('2026-12-23', '2026-12-31', { language: 'de' })).toBe('23. – 31. Dez.');
    // Albanian lists write the month out (sq/leave-overview).
    expect(formatDateRange('2026-12-23', '2026-12-31', { language: 'sq' })).toBe('23 – 31 dhjetor');
    expect(formatDateRange('2026-12-04', '2026-12-04', { language: 'sq' })).toBe('Pre, 4 dhjetor');
    expect(formatDateRange('2026-12-28', '2027-01-04', { language: 'en', withYear: true })).toBe(
      '28 Dec 2026 – 4 Jan 2027',
    );
    expect(leaveRowCaption({ startDate: '2026-12-23', endDate: '2026-12-31', workingDays: 6 }, 'en')).toBe(
      '23 – 31 Dec · 6\u00a0days',
    );
  });

  it('splits upcoming from history', () => {
    const req = (id: string, status: LeaveRequest['status'], startDate: string, endDate = startDate) =>
      ({ id, status, startDate, endDate }) as LeaveRequest;
    const all = [
      req('dec', 'APPROVED', '2026-12-23', '2026-12-31'),
      req('fri', 'PENDING', '2026-12-04'),
      req('aug', 'APPROVED', '2026-08-03', '2026-08-14'),
      req('rejected', 'REJECTED', '2026-12-10'),
    ];
    expect(upcomingRequests(all, '2026-11-30').map((r) => r.id)).toEqual(['fri', 'dec']);
    expect(historyRequests(all, '2026-11-30').map((r) => r.id)).toEqual(['rejected', 'aug']);
  });
});
