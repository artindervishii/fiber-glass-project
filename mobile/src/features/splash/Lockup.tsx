import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { LOCKUP, SYMBOL } from './spec';
import { WORDMARK_BOX, WORDMARK_LEAD, WORDMARK_TAIL } from './wordmark';

/** Room around the 48 unit symbol grid for the blooms and the ring's light, which reach past it. */
export const SYMBOL_PAD = 8;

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
        <Svg
          width={WORDMARK_BOX.width * scale}
          height={WORDMARK_BOX.height * scale}
          viewBox={`0 0 ${WORDMARK_BOX.width} ${WORDMARK_BOX.height}`}
        >
          <Path d={WORDMARK_LEAD} fill={colors.white} />
          <Path d={WORDMARK_TAIL} fill={colors.light} />
        </Svg>
      </View>
      <View style={[styles.abs, { left: -SYMBOL_PAD * u, top: -SYMBOL_PAD * u }]}>
        <Svg width={box * u} height={box * u} viewBox={`${-SYMBOL_PAD} ${-SYMBOL_PAD} ${box} ${box}`}>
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
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
});
