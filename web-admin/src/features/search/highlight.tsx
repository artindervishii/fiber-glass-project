import { Fragment, type ReactNode } from 'react';

/** Lower case without accents, keeping for each character of the result the index it came from. */
function foldWithIndex(text: string): { folded: string; source: number[] } {
  let folded = '';
  const source: number[] = [];
  Array.from(text).reduce((offset, char) => {
    const plain = char
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLocaleLowerCase();
    for (const part of plain) {
      folded += part;
      source.push(offset);
    }
    return offset + char.length;
  }, 0);
  return { folded, source };
}

/** Ranges of `text` matching any word of `query`, ignoring case and accents ("krasn" in "Krasniqi"). */
export function matchRanges(text: string, query: string): Array<[number, number]> {
  const words = query
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const { folded, source } = foldWithIndex(text);
  const marked = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + word.length)) {
      const start = source[at]!;
      const last = source[at + word.length - 1]!;
      const end = last + (text.codePointAt(last)! > 0xffff ? 2 : 1);
      for (let i = start; i < end; i += 1) marked[i] = true;
    }
  }
  const ranges: Array<[number, number]> = [];
  marked.forEach((on, i) => {
    if (!on) return;
    const previous = ranges[ranges.length - 1];
    if (previous && previous[1] === i) previous[1] = i + 1;
    else ranges.push([i, i + 1]);
  });
  return ranges;
}

/** `text` with the parts matching the query in the accent colour, as the search results draw them. */
export function Highlight({ text, query }: { text: string; query: string }): ReactNode {
  const ranges = matchRanges(text, query);
  if (ranges.length === 0) return text;
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <mark key={start} className="bg-transparent text-admin-accent-strong">
        {text.slice(start, end)}
      </mark>,
    );
    cursor = end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts.map((part, i) => <Fragment key={i}>{part}</Fragment>);
}
