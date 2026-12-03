import type { FormatLocale } from './config';
import type { Messages } from './types';

declare module 'next-intl' {
  interface AppConfig {
    Locale: FormatLocale;
    Messages: Messages;
  }
}
