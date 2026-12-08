import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme';

import { Text } from './Text';

export interface LogoProps {
  /**
   * `onBrand`: white mark with a cyan centre for navy backgrounds; `onLight`: navy mark. One fibre is always
   * safety orange (design/assets/logo-lockup-on-light.svg and -on-navy.svg).
   */
  variant?: 'onBrand' | 'onLight';
  /** Mark size (44 on the login header). */
  size?: number;
  /** Hide the "fiberglass-aa" wordmark. */
  markOnly?: boolean;
}

/** Fibre cable cross-section positions (design/assets/logo-lockup-*.svg, 52 px artboard). */
const ART = 52;
const FIBRES = [
  { cx: 39, cy: 26 },
  { cx: 32.5, cy: 37.27 },
  { cx: 19.5, cy: 37.27 },
  { cx: 13, cy: 26 },
  { cx: 19.5, cy: 14.73 },
  { cx: 32.5, cy: 14.73, accent: true },
];

/** Logo lockup: cable mark plus the live-text wordmark ("-aa" in the accent colour). */
export function Logo({ variant = 'onBrand', size = 44, markOnly = false }: LogoProps) {
  const theme = useTheme();
  const onBrand = variant === 'onBrand';
  const ink = onBrand ? theme.colors.textOnBrand : theme.colors.brandNavy;
  const centre = onBrand ? theme.colors.brandFiberCyan : theme.colors.accentDefault;
  const scale = size / ART;
  return (
    <View
      style={[styles.row, { gap: theme.space[12] }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="fiberglass-aa"
    >
      <Svg width={size} height={size} viewBox={`0 0 ${ART} ${ART}`}>
        <Circle cx={26} cy={26} r={22.75} stroke={ink} strokeWidth={2.8 / Math.max(scale, 0.5)} fill="none" />
        <Circle cx={26} cy={26} r={5.42} fill={centre} />
        {FIBRES.map((f) => (
          <Circle
            key={`${f.cx}-${f.cy}`}
            cx={f.cx}
            cy={f.cy}
            r={4.55}
            fill={f.accent ? theme.colors.brandSafetyOrange : ink}
          />
        ))}
      </Svg>
      {markOnly ? null : (
        <Text variant="wordmark" style={{ color: ink }} maxFontSizeMultiplier={1}>
          fiberglass
          <Text variant="wordmark" style={{ color: centre }} maxFontSizeMultiplier={1}>
            -aa
          </Text>
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
