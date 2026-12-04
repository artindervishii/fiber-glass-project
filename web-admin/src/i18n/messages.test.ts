import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCALES } from './config';
import { NAMESPACES } from './namespaces';

const dir = join(__dirname, 'messages');

type Tree = { [key: string]: string | Tree };

function load(locale: string, ns: string): Tree {
  return JSON.parse(readFileSync(join(dir, locale, `${ns}.json`), 'utf8')) as Tree;
}

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out.set(path, value);
    else for (const [k, v] of flatten(value, path)) out.set(k, v);
  }
  return out;
}

/** Argument names of an ICU message; the text of plural and select branches (`one {entry}`, `=0 {Nobody}`) is not one. */
export function placeholders(message: string): string[] {
  const argument = /(?<!(?:\b(?:zero|one|two|few|many|other)|=\d+)\s*)\{\s*([A-Za-z_][\w]*)\s*[,}]/g;
  return [...new Set([...message.matchAll(argument)].map((m) => m[1]!))].sort();
}

describe('translation files', () => {
  it('has a file for every namespace in every language, and nothing else', () => {
    for (const locale of LOCALES) {
      const files = readdirSync(join(dir, locale))
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.replace(/\.json$/, ''))
        .sort();
      expect(files).toEqual([...NAMESPACES].sort());
    }
  });

  for (const ns of NAMESPACES) {
    it(`${ns}: keys and placeholders match en in de and sq`, () => {
      const reference = flatten(load('en', ns));
      for (const locale of LOCALES.filter((l) => l !== 'en')) {
        const other = flatten(load(locale, ns));
        expect([...other.keys()].sort(), `${locale}/${ns}.json keys`).toEqual([...reference.keys()].sort());
        for (const [key, text] of reference) {
          expect(placeholders(other.get(key) ?? ''), `${locale}/${ns}.json ${key} placeholders`).toEqual(
            placeholders(text),
          );
        }
      }
    });
  }

  it('reads ICU placeholders, including plural arguments and nested ones', () => {
    expect(placeholders('{count, plural, one {# day for {name}} other {# days}}')).toEqual(['count', 'name']);
    expect(placeholders('No placeholders here')).toEqual([]);
    expect(placeholders('{count, plural, one {Eintrag} other {Einträge}}')).toEqual(['count']);
    expect(placeholders('{count, plural, =0 {Nobody} one {# employee} other {# employees}}')).toEqual([
      'count',
    ]);
    expect(placeholders('{count, plural, =0 {{name} alone} other {# with {name}}}')).toEqual([
      'count',
      'name',
    ]);
  });
});
