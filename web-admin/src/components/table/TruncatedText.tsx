'use client';

import { useRef, useState } from 'react';
import { Tooltip } from '../overlay/Tooltip';

/**
 * Free text in a table cell (a team or job site name) on one line: it ends in "…" where the column is too
 * narrow, and then the whole text shows in a tooltip. Screen readers always get the whole text. Give its column
 * `w-full max-w-0` (plus a min width) so the column takes the room that is left instead of widening the table.
 */
export function TruncatedText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <Tooltip content={text} open={open} onOpenChange={(next) => setOpen(next && isTruncated(ref.current))}>
      <span ref={ref} className="block truncate">
        {text}
      </span>
    </Tooltip>
  );
}

function isTruncated(element: HTMLElement | null): boolean {
  return element !== null && element.scrollWidth > element.clientWidth;
}
