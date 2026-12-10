import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { LOCKUP, SYMBOL } from './spec';
import { WORDMARK_BOX, WORDMARK_LEAD, WORDMARK_TAIL } from './wordmark';

/** Room around the 48 unit symbol grid for the blooms and the ring's light, which reach past it. */
export const SYMBOL_PAD = 8;

/** Whole-point layout size of a drawing and the scale that brings it to the size it is shown at. */
export interface SvgFit {
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
}

/**
 * react-native-svg lays an Svg out at whole points (it parseInt()s a numeric width and height): a viewBox shown at
 * 224.2 × 51.92 would be laid out at 224 × 51 and drawn 1.8 % small. So a drawing is laid out at the next whole
 * size up, its viewBox stretched to fill it, and scaled down to the exact size. Android draws an Svg into a bitmap
 * of its layout size, which is then only ever made smaller, by less than one point.
 */
export function svgFit(width: number, height: number): SvgFit {
  const w = Math.max(1, Math.ceil(width - 1e-6));
  const h = Math.max(1, Math.ceil(height - 1e-6));
  return { width: w, height: h, scaleX: width / w, scaleY: height / h };
}

interface FittedSvgProps {
  /** Size the drawing is shown at, in points. */
  width: number;
  height: number;
  viewBox: string;
  children: ReactNode;
}

/** An Svg shown at exactly `width` × `height` points, whatever the fractions (see svgFit). */
export function FittedSvg({ width, height, viewBox, children }: FittedSvgProps) {
  const fit = svgFit(width, height);
  return (
    <View
      style={[
        styles.origin,
        { width: fit.width, height: fit.height, transform: [{ scaleX: fit.scaleX }, { scaleY: fit.scaleY }] },
      ]}
    >
      <Svg width={fit.width} height={fit.height} viewBox={viewBox} preserveAspectRatio="none">
        {children}
      </Svg>
    </View>
  );
}

export interface LockupColors {
  white: string;
  light: string;
  accent: string;
}

interface StaticLockupProps {
  /** Lockup scale: 1 is the 241 × 44 sign-in lockup. */
  scale: number;
  colors: LockupColors;
}

/** The finished lockup, laid out at `scale` (motion-spec.json: the static fallback and the settled frame). */
export function StaticLockup({ scale, colors }: StaticLockupProps) {
  const u = (LOCKUP.symbol * scale) / SYMBOL.grid;
  const box = SYMBOL.grid + 2 * SYMBOL_PAD;
  return (
    <View style={{ width: LOCKUP.width * scale, height: LOCKUP.height * scale }}>
      <View style={[styles.abs, { left: LOCKUP.wordmarkX * scale, top: 0 }]}>
        <FittedSvg
          width={WORDMARK_BOX.width * scale}
          height={WORDMARK_BOX.height * scale}
          viewBox={`0 0 ${WORDMARK_BOX.width} ${WORDMARK_BOX.height}`}
        >
          <Path d={WORDMARK_LEAD} fill={colors.white} />
          <Path d={WORDMARK_TAIL} fill={colors.light} />
        </FittedSvg>
      </View>
      <View style={[styles.abs, { left: -SYMBOL_PAD * u, top: -SYMBOL_PAD * u }]}>
        <FittedSvg width={box * u} height={box * u} viewBox={`${-SYMBOL_PAD} ${-SYMBOL_PAD} ${box} ${box}`}>
          <Circle
            cx={SYMBOL.grid / 2}
            cy={SYMBOL.grid / 2}
            r={SYMBOL.ringR}
            fill="none"
            stroke={colors.white}
            strokeWidth={SYMBOL.ringStroke}
          />
          {SYMBOL.dockOrder.map((a) => {
            const r = (a * Math.PI) / 180;
            return (
              <Circle
                key={a}
                cx={SYMBOL.grid / 2 + SYMBOL.coreOrbit * Math.cos(r)}
                cy={SYMBOL.grid / 2 + SYMBOL.coreOrbit * Math.sin(r)}
                r={SYMBOL.coreR}
                fill={a === SYMBOL.accentAngle ? colors.accent : colors.white}
              />
            );
          })}
          <Circle cx={SYMBOL.grid / 2} cy={SYMBOL.grid / 2} r={SYMBOL.centreR} fill={colors.light} />
        </FittedSvg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  origin: { transformOrigin: 'left top' },
});
