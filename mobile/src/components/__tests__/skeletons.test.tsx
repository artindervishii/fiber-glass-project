import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { palettes, textStyles } from '@/theme';

import { LoadingImage, SKELETON_DELAY_MS, SkeletonCard, SkeletonGroup, SkeletonText } from '../Skeletons';
import { renderWithProviders } from './renderWithProviders';

// Jest's React Native reports a font scale of 2; each test sets the one it checks.
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));

function useFontScale(fontScale: number) {
  mockFontScale = fontScale;
}

afterEach(() => jest.restoreAllMocks());

function lineHeights(testID: string): number[] {
  return screen
    .getByTestId(testID)
    .children.filter((line) => typeof line !== 'string')
    .map((line) => (StyleSheet.flatten(line.props.style) as { height: number }).height);
}

describe('SkeletonText', () => {
  it('takes the line height of the text role it stands in for, per line', async () => {
    useFontScale(1);
    await renderWithProviders(<SkeletonText variant="bodyStrong" lines={3} testID="lines" />);
    const lineHeight = textStyles.bodyStrong.style.lineHeight;
    expect(lineHeights('lines')).toEqual([lineHeight, lineHeight, lineHeight]);
  });

  it('grows with large text like the text does, up to the role cap', async () => {
    useFontScale(2);
    await renderWithProviders(
      <>
        <SkeletonText variant="bodyDefault" testID="body" />
        <SkeletonText variant="displayHero" testID="hero" />
      </>,
    );
    // Running text stops at 130 %, large numbers at 115 % (typography.ts).
    expect(lineHeights('body')).toEqual([(textStyles.bodyDefault.style.lineHeight ?? 0) * 1.3]);
    expect(lineHeights('hero')).toEqual([(textStyles.displayHero.style.lineHeight ?? 0) * 1.15]);
  });
});

/** React Native's jest setup already mocks the announcer, so the same mock carries calls between tests. */
function spyOnAnnounce() {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  announce.mockClear();
  return announce;
}

describe('SkeletonGroup', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is one element for screen readers, read as "Loading…", with the blocks hidden', async () => {
    await renderWithProviders(
      <SkeletonGroup testID="group">
        <SkeletonText testID="text" />
      </SkeletonGroup>,
    );
    const group = screen.getByTestId('group');
    expect(group.props.accessible).toBe(true);
    expect(group.props.accessibilityLabel).toBe('Loading…');
    expect(group.props.accessibilityState).toEqual({ busy: true });
    const line = screen.getByTestId('text').children[0] as { children: { props: Record<string, unknown> }[] };
    expect(line.children[0]?.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(line.children[0]?.props.accessibilityElementsHidden).toBe(true);
  });

  it('announces loading once the skeleton shows, and only once', async () => {
    const announce = spyOnAnnounce();
    await renderWithProviders(
      <SkeletonGroup>
        <SkeletonText />
      </SkeletonGroup>,
    );
    await act(async () => jest.advanceTimersByTime(SKELETON_DELAY_MS - 1));
    expect(announce).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Loading…');
    await act(async () => jest.advanceTimersByTime(SKELETON_DELAY_MS * 10));
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('says nothing when the content arrives before the skeleton would show', async () => {
    const announce = spyOnAnnounce();
    const view = await renderWithProviders(
      <SkeletonGroup>
        <SkeletonText />
      </SkeletonGroup>,
    );
    await act(async () => jest.advanceTimersByTime(SKELETON_DELAY_MS / 2));
    await view.unmount();
    await act(async () => jest.advanceTimersByTime(SKELETON_DELAY_MS));
    expect(announce).not.toHaveBeenCalled();
  });

  it('leaves the announcement to the screen when a second group passes announce={false}', async () => {
    const announce = spyOnAnnounce();
    await renderWithProviders(
      <View>
        <SkeletonGroup>
          <SkeletonText />
        </SkeletonGroup>
        <SkeletonGroup announce={false}>
          <SkeletonText />
        </SkeletonGroup>
      </View>,
    );
    await act(async () => jest.advanceTimersByTime(SKELETON_DELAY_MS));
    expect(announce).toHaveBeenCalledTimes(1);
  });
});

describe('SkeletonCard', () => {
  it('keeps the real card frame, so nothing moves when the content replaces it', async () => {
    await renderWithProviders(
      <SkeletonCard testID="card" gap={8}>
        <SkeletonText />
      </SkeletonCard>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('card').props.style)).toMatchObject({
      borderWidth: 1,
      borderRadius: 12,
      padding: 16,
      borderColor: palettes.light.borderDefault,
      backgroundColor: palettes.light.surfaceDefault,
    });
  });
});

describe('LoadingImage', () => {
  const source = { uri: 'https://api.test/photo.jpg' };

  it('shows a placeholder in its place until the image has loaded', async () => {
    const onLoad = jest.fn();
    await renderWithProviders(
      <View style={{ width: 96, height: 96 }}>
        <LoadingImage source={source} style={StyleSheet.absoluteFill} onLoad={onLoad} testID="photo" />
      </View>,
    );
    expect(screen.getByTestId('photo-placeholder', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent(screen.getByTestId('photo'), 'load', { nativeEvent: {} });
    expect(screen.queryByTestId('photo-placeholder', { includeHiddenElements: true })).toBeNull();
    expect(onLoad).toHaveBeenCalledTimes(1);
  });

  it('drops the placeholder when the image fails, so the caller can show its own state', async () => {
    const onError = jest.fn();
    await renderWithProviders(<LoadingImage source={source} onError={onError} testID="photo" />);
    await fireEvent(screen.getByTestId('photo'), 'error', { nativeEvent: { error: 'gone' } });
    expect(screen.queryByTestId('photo-placeholder', { includeHiddenElements: true })).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
