import { cubicAt, signInStrandGeometry } from '../components/SignInStrands';

/** The points of an `M x y C … C …` path. */
function points(d: string): number[][] {
  return (d.match(/-?[\d.]+ -?[\d.]+/g) ?? []).map((pair) => pair.split(' ').map(Number));
}

describe('sign-in strands', () => {
  it('reproduces the drawing on the drawn header', () => {
    // design/assets/strand-login-header.svg in the 390 px frame: logo top 128, the lowest strand down to 286.
    const { lines, dot } = signInStrandGeometry({ width: 390, logoTop: 128, bottom: 286 });

    expect(lines.map((line) => line.tone)).toEqual(['lit', 'line', 'faint']);
    expect(lines.map((line) => [points(line.d)[0], points(line.d)[6]])).toEqual([
      [
        [-10, 262],
        [400, 60],
      ],
      [
        [-10, 286],
        [400, 92],
      ],
      [
        [-10, 238],
        [400, 28],
      ],
    ]);
    // The light: halfway along the lit strand's second segment, right of the wordmark.
    expect(dot.cx).toBeCloseTo(325, 1);
    expect(dot.cy).toBeCloseTo(118, 1);
  });

  it('fits the strands between the logo and the form on a smaller screen', () => {
    const area = { width: 360, logoTop: 112, bottom: 206 };
    const { lines, dot } = signInStrandGeometry(area);
    const lit = points(lines[0]!.d);
    const ky = (area.bottom - area.logoTop) / (286 - 128);

    // Widths follow the window, heights the room between the logo and the form.
    expect(lit[6]![0]).toBeCloseTo((400 * 360) / 390, 1);
    expect(lit[6]![1]).toBeCloseTo(area.logoTop + (60 - 128) * ky, 1);
    expect(lit[0]![1]).toBeCloseTo(area.logoTop + (262 - 128) * ky, 1);
    // The lowest strand enters from the left edge at the form's top, not cut off above it.
    expect(points(lines[1]!.d)[0]![1]).toBeCloseTo(area.bottom, 1);
    // The light stays on the lit strand.
    const second = lit.slice(3, 7);
    expect(dot.cx).toBeCloseTo(
      cubicAt(
        second.map((p) => p[0]!),
        0.5,
      ),
      1,
    );
    expect(dot.cy).toBeCloseTo(
      cubicAt(
        second.map((p) => p[1]!),
        0.5,
      ),
      1,
    );
  });
});
