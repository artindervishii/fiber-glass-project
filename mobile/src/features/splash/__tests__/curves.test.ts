import { pointAtLength, ringArcPath, subCubic, trimmedPath } from '../curves';
import { splashGeometry, strandPoints } from '../geometry';

const G = splashGeometry(390, 844);
const strand = strandPoints(G, 2, 0.6);

function numbers(d: string): number[] {
  return (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
}

function length(p: number[]): number {
  let total = 0;
  let px = p[0]!;
  let py = p[1]!;
  for (let i = 1; i <= 400; i++) {
    const v = i / 400;
    const m = 1 - v;
    const x = m * m * m * p[0]! + 3 * m * m * v * p[2]! + 3 * m * v * v * p[4]! + v * v * v * p[6]!;
    const y = m * m * m * p[1]! + 3 * m * m * v * p[3]! + 3 * m * v * v * p[5]! + v * v * v * p[7]!;
    total += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return total;
}

describe('strand trims', () => {
  it('cuts the piece of the curve between two arc-length fractions (the prototype dash)', () => {
    const [a, b] = [0.3, 0.72];
    const piece = numbers(trimmedPath(strand, a, b));
    expect(piece).toHaveLength(8);
    const start = pointAtLength(strand, a);
    const end = pointAtLength(strand, b);
    expect(piece[0]).toBeCloseTo(start[0], 1);
    expect(piece[1]).toBeCloseTo(start[1], 1);
    expect(piece[6]).toBeCloseTo(end[0], 1);
    expect(piece[7]).toBeCloseTo(end[1], 1);
    // The piece is as long as its share of the whole strand (within the 40-sample table's accuracy).
    expect(length(piece) / length(strand)).toBeCloseTo(b - a, 2);
  });

  it('keeps the whole curve for 0..1 and draws nothing for an empty trim', () => {
    const whole = subCubic(strand, 0, 1);
    whole.forEach((v, i) => expect(v).toBeCloseTo(strand[i]!, 9));
    expect(trimmedPath(strand, 0.5, 0.5)).toBe('');
  });
});

describe('ring', () => {
  it('starts at −60° and covers its share of the circle', () => {
    const d = ringArcPath(24, 24, 21, -60, 0.25);
    const n = numbers(d);
    expect(n[0]).toBeCloseTo(24 + 21 * Math.cos((-60 * Math.PI) / 180), 2);
    expect(n[1]).toBeCloseTo(24 + 21 * Math.sin((-60 * Math.PI) / 180), 2);
    const endX = n[n.length - 2]!;
    const endY = n[n.length - 1]!;
    expect(endX).toBeCloseTo(24 + 21 * Math.cos((30 * Math.PI) / 180), 2);
    expect(endY).toBeCloseTo(24 + 21 * Math.sin((30 * Math.PI) / 180), 2);
  });

  it('draws a closed ring at full share without collapsing the arc', () => {
    const n = numbers(ringArcPath(24, 24, 21, -60, 1));
    const endX = n[n.length - 2]!;
    const endY = n[n.length - 1]!;
    expect(Math.hypot(endX - n[0]!, endY - n[1]!)).toBeLessThan(0.05);
    expect(Math.hypot(endX - n[0]!, endY - n[1]!)).toBeGreaterThan(0);
  });
});
