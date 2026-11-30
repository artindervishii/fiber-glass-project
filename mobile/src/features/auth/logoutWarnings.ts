import { create } from 'zustand';

/**
 * Warnings shown in the log-out dialog, registered by other features. Example (offline sync):
 *
 *   setLogoutWarning('sync', count > 0 ? t('sync:logoutWarning', { count }) : null);
 *
 * Each feature owns one key; `null` removes its warning. Texts must already be localized.
 */
interface LogoutWarningsState {
  warnings: Record<string, string>;
}

export const useLogoutWarningsStore = create<LogoutWarningsState>(() => ({ warnings: {} }));

export function setLogoutWarning(key: string, message: string | null): void {
  useLogoutWarningsStore.setState((state) => {
    const warnings = { ...state.warnings };
    if (message) warnings[key] = message;
    else delete warnings[key];
    return { warnings };
  });
}

/** Current warnings in registration order, for the log-out dialog. */
export function useLogoutWarnings(): string[] {
  const warnings = useLogoutWarningsStore((s) => s.warnings);
  return Object.values(warnings);
}
