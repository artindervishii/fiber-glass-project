import { LANGUAGES, NAMESPACES, resources } from '../resources';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function flattenKeys(value: Json, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1] ?? '').sort();
}

describe('locale files', () => {
  it.each(NAMESPACES)('namespace "%s" has the same keys in every language', (ns) => {
    const reference = flattenKeys(resources.en[ns] as Json).sort();
    for (const language of LANGUAGES) {
      const keys = flattenKeys(resources[language][ns] as Json).sort();
      expect({ language, ns, keys }).toEqual({ language, ns, keys: reference });
    }
  });

  it.each(NAMESPACES)('namespace "%s" uses the same placeholders and no empty strings', (ns) => {
    const lookup = (language: (typeof LANGUAGES)[number], key: string): Json =>
      key
        .split('.')
        .reduce<Json>(
          (node, part) => (node as Record<string, Json>)[part] as Json,
          resources[language][ns] as Json,
        );

    for (const key of flattenKeys(resources.en[ns] as Json).filter(Boolean)) {
      const english = lookup('en', key);
      for (const language of LANGUAGES) {
        const text = lookup(language, key);
        expect(typeof text).toBe('string');
        expect({ language, key, empty: (text as string).trim() === '' }).toEqual({
          language,
          key,
          empty: false,
        });
        expect({ language, key, vars: placeholders(text as string) }).toEqual({
          language,
          key,
          vars: placeholders(english as string),
        });
      }
    }
  });
});
