import type { Locale } from './config';
import { NAMESPACES, type Namespace } from './namespaces';
import type { Messages } from './types';

export async function loadMessages(locale: Locale): Promise<Messages> {
  const entries = await Promise.all(
    NAMESPACES.map(
      async (ns: Namespace) => [ns, (await import(`./messages/${locale}/${ns}.json`)).default] as const,
    ),
  );
  return Object.fromEntries(entries) as Messages;
}
