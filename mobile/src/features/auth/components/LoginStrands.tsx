import { StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme';

/** Fibre strands behind the login brand header (design/assets/strand-login-header.svg, 390 × 276). */
export function LoginStrands() {
  const theme = useTheme();
  const cyan = theme.colors.brandFiberCyan;
  const white = theme.colors.textOnBrand;
  return (
    <Svg
      width="100%"
      height={276}
      viewBox="10.75 0 390 276"
      preserveAspectRatio="xMidYMin slice"
      style={styles.svg}
      pointerEvents="none"
    >
      <Path
        d="M 0.75 262 C 100.75 240 140.75 170 230.75 158 C 320.75 146 360.75 96 410.75 60"
        stroke={cyan}
        strokeOpacity={0.45}
        strokeWidth={1.5}
        fill="none"
      />
      <Path
        d="M 0.75 286 C 110.75 264 156.75 194 246.75 182 C 336.75 170 370.75 122 410.75 92"
        stroke={white}
        strokeOpacity={0.12}
        strokeWidth={1.5}
        fill="none"
      />
      <Path
        d="M 0.75 238 C 90.75 216 124.75 146 214.75 134 C 304.75 122 350.75 70 410.75 28"
        stroke={white}
        strokeOpacity={0.08}
        strokeWidth={1.5}
        fill="none"
      />
      <Circle cx={230.75} cy={158} r={4} fill={cyan} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  svg: { position: 'absolute', top: 0, left: 0, right: 0 },
});
