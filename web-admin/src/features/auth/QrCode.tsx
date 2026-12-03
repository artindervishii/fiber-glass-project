import { create } from 'qrcode';
import { useMemo } from 'react';
import { cn } from '@/lib/cn';

/** Light modules around the symbol, as the QR specification asks, so phone cameras find its edges. */
const QUIET_ZONE = 4;

/** SVG path of the dark modules, one unit square each, offset by the quiet zone. */
export function qrPath(value: string): { path: string; size: number } {
  const { modules } = create(value, { errorCorrectionLevel: 'M' });
  const parts: string[] = [];
  for (let row = 0; row < modules.size; row += 1) {
    for (let col = 0; col < modules.size; col += 1) {
      if (modules.get(row, col)) parts.push(`M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`);
    }
  }
  return { path: parts.join(''), size: modules.size + QUIET_ZONE * 2 };
}

/**
 * A QR code drawn in the browser from `value` (the otpauth URI): the secret never leaves the page. Dark navy on a
 * light square in both themes, because authenticator apps read dark-on-light codes most reliably.
 */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const { path, size } = useMemo(() => qrPath(value), [value]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={cn('h-auto w-qr shrink-0 rounded-control', className)}
    >
      <rect width={size} height={size} className="fill-text-on-brand" />
      <path d={path} className="fill-brand-navy" />
    </svg>
  );
}
