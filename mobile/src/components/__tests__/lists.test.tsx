import { fireEvent, screen } from '@testing-library/react-native';
import { CalendarDays, CircleCheck, TriangleAlert } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { palettes } from '@/theme';

import { CertificateUpload } from '../CertificateUpload';
import { ListGroup } from '../ListGroup';
import { LeaveRequestRow, TimesheetRow } from '../Rows';
import { renderWithProviders } from './renderWithProviders';

const light = palettes.light;

function flatten(style: unknown) {
  return StyleSheet.flatten(style as Parameters<typeof StyleSheet.flatten>[0]) ?? {};
}

describe('TimesheetRow', () => {
  it('is a plain row inside a ListGroup and a card on its own', async () => {
    await renderWithProviders(
      <>
        <ListGroup>
          <TimesheetRow weekday="Mon" day="23" range="07:02 – 16:14" total="8:27" testID="grouped" />
        </ListGroup>
        <TimesheetRow weekday="Tue" day="24" range="06:58 – 16:35" total="8:52" testID="card" />
      </>,
    );
    expect(flatten(screen.getByTestId('grouped').props.style).borderWidth).toBeUndefined();
    expect(flatten(screen.getByTestId('card').props.style).borderWidth).toBe(1);
  });

  const todayRow = (
    <ListGroup>
      <TimesheetRow
        weekday="Fri"
        day="27"
        range="07:12 – now"
        breakLabel="Today · working"
        total="4:02"
        today
        testID="today"
      />
    </ListGroup>
  );

  it('draws today on the primary action colour in dark mode, as drawn', async () => {
    await renderWithProviders(todayRow, { scheme: 'dark' });
    const dark = palettes.dark;
    expect(flatten(screen.getByTestId('today-day').props.style).backgroundColor).toBe(dark.actionPrimary);
    expect(flatten(screen.getByText('27').props.style).color).toBe(dark.actionOnPrimary);
    expect(flatten(screen.getByText('Fri').props.style).color).toBe(dark.actionOnPrimary);
  });

  it('draws today on navy in light mode and leaves the unit out when none is given', async () => {
    await renderWithProviders(todayRow);
    expect(flatten(screen.getByTestId('today-day').props.style).backgroundColor).toBe(light.actionPrimary);
    expect(flatten(screen.getByText('27').props.style).color).toBe(light.actionOnPrimary);
    expect(flatten(screen.getByText('Fri').props.style).color).toBe(light.textOnBrandSecondary);
    expect(screen.queryByText('hours')).toBeNull();
    expect(screen.getByTestId('today').props.accessibilityLabel).toBe(
      'Fri 27, 07:12 – now, Today · working, 4:02',
    );
  });

  it('shows the missing clock-out total in the danger colour', async () => {
    await renderWithProviders(
      <ListGroup>
        <TimesheetRow
          weekday="Thu"
          day="26"
          range="07:05 – ––:––"
          total="–:––"
          totalTone="danger"
          status={{ tone: 'danger', icon: TriangleAlert, label: 'Missing clock-out' }}
          testID="missing"
        />
      </ListGroup>,
    );
    expect(flatten(screen.getByTestId('missing-total').props.style).color).toBe(light.statusDangerText);
    expect(screen.getByText('Missing clock-out')).toBeTruthy();
    expect(flatten(screen.getByTestId('missing-day').props.style).backgroundColor).toBeUndefined();
  });

  it('renders a leave day with only its chip', async () => {
    await renderWithProviders(
      <TimesheetRow
        weekday="Wed"
        day="25"
        total="8:00"
        unit="hours"
        status={{ tone: 'accent', icon: CalendarDays, label: 'Annual leave' }}
        testID="leave"
      />,
    );
    expect(screen.getByText('Annual leave')).toBeTruthy();
    expect(screen.getByText('hours')).toBeTruthy();
    expect(screen.getByTestId('leave').props.accessibilityLabel).toBe('Wed 25, Annual leave, 8:00 hours');
  });

  it('renders a compact off-day row with the weekday and caption only', async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <ListGroup>
        <TimesheetRow weekday="Sat" offDayCaption="28 Nov · Weekend" onPress={onPress} testID="off" />
      </ListGroup>,
    );
    const row = screen.getByRole('button', { name: 'Sat, 28 Nov · Weekend' });
    expect(screen.getByText('28 Nov · Weekend')).toBeTruthy();
    expect(screen.queryByTestId('off-day')).toBeNull();
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('LeaveRequestRow', () => {
  it('is a tappable plain row inside a ListGroup', async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <ListGroup>
        <LeaveRequestRow
          type="Annual leave"
          dates="23 – 31 Dec · 6 days"
          status={{ tone: 'success', icon: CircleCheck, label: 'Approved' }}
          onPress={onPress}
          testID="leave-row"
        />
      </ListGroup>,
    );
    const row = screen.getByRole('button', { name: 'Annual leave, 23 – 31 Dec · 6 days, Approved' });
    expect(flatten(screen.getByTestId('leave-row').props.style).borderWidth).toBeUndefined();
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('CertificateUpload', () => {
  const file = { name: 'certificate_30-11.jpg', sizeLabel: 'Photo · 1.8 MB' };

  it('offers try again and remove after a failed upload, with a custom hint', async () => {
    const onRetry = jest.fn();
    const onRemove = jest.fn();
    await renderWithProviders(
      <CertificateUpload
        state="failed"
        file={file}
        failedHint="The connection dropped at 64 %. The photo is still on this device."
        onRetry={onRetry}
        onRemove={onRemove}
        testID="upload"
      />,
    );
    expect(
      screen.getByText(
        'certificate_30-11.jpg · The connection dropped at 64 %. The photo is still on this device.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('keeps the default hint and no remove button when neither is given', async () => {
    await renderWithProviders(<CertificateUpload state="failed" file={file} onRetry={jest.fn()} />);
    expect(screen.getByText('certificate_30-11.jpg · Check your connection and try again.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('shows the attached photo as a thumbnail that opens it', async () => {
    const onPreview = jest.fn();
    await renderWithProviders(
      <CertificateUpload
        state="attached"
        file={file}
        previewUri="file:///cache/certificate_30-11.jpg"
        onPreview={onPreview}
        onRemove={jest.fn()}
        testID="upload"
      />,
    );
    expect(screen.getByTestId('upload-preview').props.source).toEqual({
      uri: 'file:///cache/certificate_30-11.jpg',
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Open certificate_30-11.jpg' }));
    expect(onPreview).toHaveBeenCalledTimes(1);
  });

  it('draws a page placeholder without a preview', async () => {
    await renderWithProviders(<CertificateUpload state="attached" file={file} testID="upload" />);
    expect(screen.queryByTestId('upload-preview')).toBeNull();
    expect(screen.queryByTestId('upload-open')).toBeNull();
    expect(screen.getByText('Uploaded')).toBeTruthy();
  });
});
