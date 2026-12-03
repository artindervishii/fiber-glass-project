/** Origin(s) of the attendance-map tile server from NEXT_PUBLIC_MAP_TILE_URL, for img-src. */
export function tileOrigin(template: string | undefined): string | undefined {
  if (!template) return undefined;
  const match = /^(https:\/\/[^/]+)/.exec(template.replaceAll('{s}', '*'));
  if (!match) return undefined;
  const origin = match[1]!.replace(/\{[^}]+\}/g, '*');
  return /^https:\/\/[A-Za-z0-9*.-]+(:\d+)?$/.test(origin) ? origin : undefined;
}

/** Content-Security-Policy with a per-request script nonce (Next.js applies it to its own scripts). */
export function contentSecurityPolicy(
  nonce: string,
  options: { development: boolean; tiles?: string },
): string {
  const { development, tiles } = options;
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${tiles ? ` ${tiles}` : ''}`,
    "font-src 'self' data:",
    `connect-src 'self'${development ? ' ws: wss:' : ''}`,
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ];
  if (!development) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
