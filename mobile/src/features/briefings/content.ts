/**
 * A briefing's text is plain text (no HTML): paragraphs separated by blank lines and list items on lines
 * starting with "- ". Lines of one paragraph keep their line breaks. A single line directly above a list
 * ("Before work starts") is that list's lead-in, shown as its heading.
 */
export type ContentBlock =
  { kind: 'paragraph'; text: string } | { kind: 'list'; items: string[]; lead?: string };

const LIST_ITEM = /^\s*-\s+(.*)$/;

export function parseBriefingContent(content: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  let lead: string | undefined;

  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', text: paragraph.join('\n') });
    paragraph = [];
  };
  const flushList = () => {
    if (list.length > 0) blocks.push({ kind: 'list', items: list, ...(lead ? { lead } : {}) });
    list = [];
    lead = undefined;
  };

  for (const rawLine of content.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trimEnd();
    if (line.trim() === '') {
      flushParagraph();
      flushList();
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      if (list.length === 0 && paragraph.length === 1) {
        lead = paragraph[0];
        paragraph = [];
      }
      flushParagraph();
      list.push((item[1] ?? '').trim());
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}
