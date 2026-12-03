/**
 * Structured server log for the BFF. Callers pass only non-personal context (status, code, reference, path
 * templates); never tokens, passwords, cookies, names or request bodies.
 */
type Context = Record<string, string | number | boolean | undefined>;

function write(level: 'info' | 'warn' | 'error', message: string, context: Context = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, source: 'bff', message, ...context });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

export const bffLog = {
  info: (message: string, context?: Context) => write('info', message, context),
  warn: (message: string, context?: Context) => write('warn', message, context),
  error: (message: string, context?: Context) => write('error', message, context),
};
