import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme, type ColorName } from '@/theme';

/**
 * The drawn brand header the strands come from (design/screens/login/default, design/assets/strand-login-header.svg):
 * 390 px wide, the logo's top at 128, the strands reaching down to 286 at the left edge. There the navy header's
 * sheet cuts the lowest one off; on the light screen all three enter from the left edge and end above the form.
 */
const DRAWN = { width: 390, logoTop: 128, lowest: 286 } as const;

/** Stroke width as drawn (non-scaling). */
const STROKE = 1.5;
/** The light's radius as drawn. */
const DOT_R = 4;

type StrandTone = 'lit' | 'line' | 'faint';

const TONE_COLOR: Record<StrandTone, ColorName> = {
  lit: 'signInStrandLit',
  line: 'signInStrandLine',
  faint: 'signInStrandFaint',
};

interface DrawnStrand {
  tone: StrandTone;
  /** Translate and scale of the strand's 100 × 100 path in the header frame, as drawn. */
  at: readonly [tx: number, ty: number, sx: number, sy: number];
  /** Start point, then two cubic segments (control, control, end), in the path's own units. */
  points: readonly number[];
}

/** In paint order: the lit (cyan) strand, then the two quiet ones. */
const STRANDS: readonly DrawnStrand[] = [
  {
    tone: 'lit',
    at: [-10, 60, 4.1, 2.02],
    points: [0, 100, 24.39, 89.109, 34.146, 54.455, 56.098, 48.515, 78.049, 42.574, 87.805, 17.822, 100, 0],
  },
  {
    tone: 'line',
    at: [-10, 92, 4.1, 1.94],
    points: [0, 100, 26.829, 88.66, 38.049, 52.577, 60, 46.392, 81.951, 40.206, 90.244, 15.464, 100, 0],
  },
  {
    tone: 'faint',
    at: [-10, 28, 4.1, 2.1],
    points: [0, 100, 21.951, 89.524, 30.244, 56.19, 52.195, 50.476, 74.146, 44.762, 85.366, 20, 100, 0],
  },
];

/**
 * The light sits halfway along the lit strand's second segment, in the open space right of the wordmark. (The
 * drawing has it where the segments meet, behind the drawn wordmark; the live wordmark is narrower, and there
 * it would show in the gap before "-aa".)
 */
const DOT_T = 0.5;

export interface SignInStrandArea {
  /** The window width: the drawn header scales to it. */
  width: number;
  /** Top of the sign-in logo, in the strands' coordinates. */
  logoTop: number;
  /** Where the form begins; the strands stay above it. */
  bottom: number;
}

export interface SignInStrandGeometry {
  lines: { tone: StrandTone; d: string }[];
  dot: { cx: number; cy: number };
}

const round = (n: number) => Math.round(n * 100) / 100;

/** One coordinate of a cubic Bézier segment (start, control, control, end) at `t`. */
export function cubicAt([a, b, c, d]: number[], t: number): number {
  const u = 1 - t;
  return u * u * u * a! + 3 * u * u * t * b! + 3 * u * t * t * c! + t * t * t * d!;
}

/**
 * The drawn strands placed on this screen: widths scale with the window, heights so that the strands keep their
 * drawn spot at the logo and reach down to the form (the light screen has less room there than the drawing).
 */
export function signInStrandGeometry({ width, logoTop, bottom }: SignInStrandArea): SignInStrandGeometry {
  const kx = width / DRAWN.width;
  const ky = (bottom - logoTop) / (DRAWN.lowest - DRAWN.logoTop);
  // Scaling and moving a curve's control points moves the curve with them.
  const place = (strand: DrawnStrand): number[][] => {
    const [tx, ty, sx, sy] = strand.at;
    return Array.from({ length: strand.points.length / 2 }, (_, i) => [
      round((tx + sx * strand.points[2 * i]!) * kx),
      round(logoTop + (ty + sy * strand.points[2 * i + 1]! - DRAWN.logoTop) * ky),
    ]);
  };
  const lines = STRANDS.map((strand) => {
    const p = place(strand).map((point) => point.join(' '));
    return { tone: strand.tone, d: `M${p[0]} C${p[1]} ${p[2]} ${p[3]} C${p[4]} ${p[5]} ${p[6]}` };
  });
  const lit = place(STRANDS[0]!);
  const [cx, cy] = [0, 1].map((axis) =>
    round(
      cubicAt(
        lit.slice(3, 7).map((point) => point[axis]!),
        DOT_T,
      ),
    ),
  );
  return { lines, dot: { cx: cx!, cy: cy! } };
}

/**
 * The fibre strands behind the sign-in logo and tagline: static, drawn in the theme's strand colours, ending
 * where the form begins. Decoration only: no touches, nothing for screen readers.
 */
export function SignInStrands(area: SignInStrandArea) {
  const theme = useTheme();
  const { lines, dot } = signInStrandGeometry(area);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width: area.width, height: area.bottom }]}
      testID="sign-in-strands"
    >
      <Svg width={area.width} height={area.bottom}>
        {lines.map((line) => (
          <Path
            key={line.tone}
            d={line.d}
            fill="none"
            stroke={theme.colors[TONE_COLOR[line.tone]]}
            strokeWidth={STROKE}
          />
        ))}
        <Circle cx={dot.cx} cy={dot.cy} r={DOT_R} fill={theme.colors.signInStrandDot} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
});
