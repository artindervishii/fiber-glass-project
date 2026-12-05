import {
  contentKey,
  draftErrors,
  emptyQuantity,
  firstMarkedField,
  formatDecimal,
  formFromReport,
  parseDecimal,
  parseTemperature,
  rowAnchor,
  rowField,
  serverFieldErrors,
  submitErrors,
  toUpdateRequest,
  type QuantityDraft,
  type SiteReportForm,
} from '../form';
import type { SiteReportResponse } from '../types';

const blank: SiteReportForm = {
  condition: null,
  temperature: '',
  workPerformed: '',
  quantities: [],
  obstructions: '',
  incidents: '',
  notes: '',
};

const row = (overrides: Partial<QuantityDraft>): QuantityDraft => ({ ...emptyQuantity(), ...overrides });

describe('numbers as typed', () => {
  it('reads either decimal separator and refuses grouping or letters', () => {
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal(' 12.25 ')).toBe(12.25);
    expect(parseDecimal('1 250')).toBeNull();
    expect(parseDecimal('1.250,5')).toBeNull();
    expect(parseDecimal('12m')).toBeNull();
  });

  it('shows server numbers with the language separator', () => {
    expect(formatDecimal(12.5, 'de')).toBe('12,5');
    expect(formatDecimal(12.5, 'sq')).toBe('12,5');
    expect(formatDecimal(12.5, 'en')).toBe('12.5');
  });

  it('takes whole degrees with either minus sign', () => {
    expect(parseTemperature('−3')).toBe(-3);
    expect(parseTemperature('-12')).toBe(-12);
    expect(parseTemperature('4.5')).toBeNull();
  });
});

describe('toUpdateRequest', () => {
  it('sends complete rows as plain numbers and leaves empty texts out', () => {
    const form: SiteReportForm = {
      ...blank,
      condition: 'RAIN',
      temperature: '-2',
      workPerformed: '  Pulled 240 m of cable.  ',
      notes: '   ',
      quantities: [row({ activity: 'Cable pulled', quantity: '240,5', unit: 'METER' })],
    };
    const { request, held } = toUpdateRequest(form, 7);
    expect(held).toBe(false);
    expect(request).toEqual({
      version: 7,
      weather: { condition: 'RAIN', temperatureC: -2 },
      workPerformed: 'Pulled 240 m of cable.',
      quantities: [{ activity: 'Cable pulled', quantity: 240.5, unit: 'METER' }],
    });
    expect('notes' in request).toBe(false);
  });

  it('holds back incomplete rows and maps sent rows to their place in the form', () => {
    const form: SiteReportForm = {
      ...blank,
      quantities: [
        row({ activity: 'Trench dug', quantity: '', unit: 'METER' }),
        row({}),
        row({ activity: 'Splices', quantity: '24', unit: 'PIECE' }),
      ],
    };
    const { request, sentRows, held } = toUpdateRequest(form, 1);
    expect(held).toBe(true);
    expect(request.quantities).toEqual([{ activity: 'Splices', quantity: 24, unit: 'PIECE' }]);
    expect(sentRows).toEqual([2]);
  });

  it('holds back a temperature without weather instead of sending it alone', () => {
    const { request, held } = toUpdateRequest({ ...blank, temperature: '5' }, 1);
    expect(held).toBe(true);
    expect(request.weather).toBeUndefined();
  });

  it('gives the same content key for the same content, whatever the version', () => {
    const form: SiteReportForm = { ...blank, condition: 'SUNNY', workPerformed: 'Done' };
    expect(contentKey(toUpdateRequest(form, 1).request)).toBe(contentKey(toUpdateRequest(form, 9).request));
    expect(contentKey(toUpdateRequest(form, 1).request)).not.toBe(
      contentKey(toUpdateRequest({ ...form, workPerformed: 'Done.' }, 1).request),
    );
  });
});

describe('validation', () => {
  it('marks each part of a row and an out-of-range temperature', () => {
    const bad = row({ activity: 'x'.repeat(121), quantity: '1,234', unit: null });
    const errors = draftErrors({ ...blank, temperature: '51', quantities: [bad] });
    expect(errors).toEqual({
      [rowField(bad.key, 'activity')]: 'TOO_LONG',
      [rowField(bad.key, 'quantity')]: 'INVALID',
      [rowField(bad.key, 'unit')]: 'REQUIRED',
      temperature: 'TOO_LARGE',
    });
  });

  it('needs the weather and the work performed to submit', () => {
    expect(submitErrors({ ...blank, workPerformed: '   ' })).toEqual({
      weather: 'REQUIRED',
      workPerformed: 'REQUIRED',
    });
    expect(submitErrors({ ...blank, condition: 'FOG', workPerformed: 'Splicing' })).toEqual({});
  });

  it('rejects zero and amounts over a million', () => {
    const zero = row({ activity: 'A', quantity: '0', unit: 'HOUR' });
    const huge = row({ activity: 'B', quantity: '1000001', unit: 'HOUR' });
    const errors = draftErrors({ ...blank, quantities: [zero, huge] });
    expect(errors[rowField(zero.key, 'quantity')]).toBe('TOO_SMALL');
    expect(errors[rowField(huge.key, 'quantity')]).toBe('TOO_LARGE');
  });
});

describe('firstMarkedField', () => {
  it('finds the topmost marked field in the order the editor shows them', () => {
    const first = row({ activity: 'Cable' });
    const second = row({ activity: 'Duct' });
    const form: SiteReportForm = { ...blank, quantities: [first, second] };
    expect(firstMarkedField({}, form)).toBeNull();
    expect(firstMarkedField({ photos: 'TOO_MANY', notes: 'TOO_LONG' }, form)).toBe('notes');
    expect(firstMarkedField({ incidents: 'TOO_LONG', quantities: 'TOO_MANY' }, form)).toBe('quantities');
    expect(
      firstMarkedField(
        {
          quantities: 'TOO_MANY',
          [rowField(second.key, 'unit')]: 'REQUIRED',
          [rowField(first.key, 'quantity')]: 'INVALID',
        },
        form,
      ),
    ).toBe(rowAnchor(first.key));
    expect(
      firstMarkedField({ [rowField(first.key, 'unit')]: 'REQUIRED', workPerformed: 'REQUIRED' }, form),
    ).toBe('workPerformed');
    // The temperature sits in the weather section.
    expect(firstMarkedField({ workPerformed: 'REQUIRED', temperature: 'TOO_LARGE' }, form)).toBe('weather');
  });
});

describe('serverFieldErrors', () => {
  it('puts the server errors on the typed row they came from', () => {
    const held = row({ activity: 'Half typed', quantity: '', unit: null });
    const sent = row({ activity: 'Cable', quantity: '10', unit: 'METER' });
    const form: SiteReportForm = { ...blank, quantities: [held, sent] };
    const { sentRows } = toUpdateRequest(form, 1);
    const { errors, unmatched } = serverFieldErrors(
      [
        { field: 'quantities[0].quantity', code: 'TOO_LARGE' },
        { field: 'weather.condition', code: 'REQUIRED' },
        { field: 'weather.temperatureC', code: 'TOO_SMALL' },
        { field: 'workPerformed', code: 'TOO_LONG' },
        { field: 'quantities[5].unit', code: 'INVALID' },
        { field: 'somethingElse', code: 'INVALID' },
      ],
      form,
      sentRows,
    );
    expect(errors).toEqual({
      [rowField(sent.key, 'quantity')]: 'TOO_LARGE',
      weather: 'REQUIRED',
      temperature: 'TOO_SMALL',
      workPerformed: 'TOO_LONG',
    });
    expect(unmatched.map((item) => item.field)).toEqual(['quantities[5].unit', 'somethingElse']);
  });
});

describe('formFromReport', () => {
  it('fills the form from the server with the language separator', () => {
    const report = {
      weather: { condition: 'CLOUDY', temperatureC: 4 },
      workPerformed: 'Blew fibre',
      quantities: [{ activity: 'Fibre blown', quantity: 1250.5, unit: 'METER' }],
      notes: 'Gate code 4711',
    } as SiteReportResponse;
    const form = formFromReport(report, 'de');
    expect(form).toMatchObject({
      condition: 'CLOUDY',
      temperature: '4',
      workPerformed: 'Blew fibre',
      obstructions: '',
      notes: 'Gate code 4711',
    });
    expect(form.quantities[0]).toMatchObject({ activity: 'Fibre blown', quantity: '1250,5', unit: 'METER' });
  });
});
