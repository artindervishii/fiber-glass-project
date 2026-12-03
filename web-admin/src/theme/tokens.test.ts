import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { themeKeys } from './tokens';

const SRC = join(__dirname, '..');
const COLOR_UTILITIES =
  'bg|text|border|border-[trblxy]|ring|ring-offset|outline|fill|stroke|divide|from|via|to|decoration|placeholder|caret|accent|shadow';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.includes(join('theme', 'tokens'))
      ? [path]
      : [];
  });
}

const colors = new Set<string>(themeKeys.color);
const families = new Set([...colors].map((c) => c.split('-')[0]!));
const styles = new Set<string>(themeKeys.textStyle);
const shadows = new Set<string>(themeKeys.shadow);

describe('token usage', () => {
  const files = sourceFiles(SRC);

  it('uses only colour tokens that exist', () => {
    const unknown: string[] = [];
    const pattern = new RegExp(
      `(?<![\\w-])(?:[a-z-]+:)*(${COLOR_UTILITIES})-([a-z][a-z0-9-]*)(?:/\\d+)?(?![\\w-])`,
      'g',
    );
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(pattern)) {
        const name = match[2]!;
        if (match[1] === 'shadow' && shadows.has(name)) continue;
        if (!families.has(name.split('-')[0]!)) continue;
        if (!colors.has(name)) unknown.push(`${file.slice(SRC.length + 1)}: ${match[0]}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it('uses only text styles that exist', () => {
    const unknown: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(?<![\w-])(fga?-[a-z][a-z0-9-]*)/g)) {
        if (!styles.has(match[1]!)) unknown.push(`${file.slice(SRC.length + 1)}: ${match[1]}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it('has no hex colours in components', () => {
    const offenders = files
      .filter((file) => !file.includes(join('theme', '')))
      .filter((file) => /#[0-9a-fA-F]{6}\b/.test(readFileSync(file, 'utf8')))
      .map((file) => file.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });
});
