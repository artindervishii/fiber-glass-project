import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { withNext } from '@/lib/auth/routes';
import { PreferencesProvider } from '@/lib/preferences/PreferencesProvider';
import { renderWithProviders } from '@/test/render';
import { pathAfterSignIn } from './afterSignIn';
import { AuthFrame } from './AuthFrame';
import { ChangePasswordForm } from './ChangePasswordForm';
import { normalizeCode } from './CodeInput';
import { ForgotPasswordForm, formatCountdown } from './ForgotPasswordForm';
import { qrPath } from './QrCode';
import { readIdleMinutes } from './params';
import { formatSecret } from './secret';
import { SetPasswordForm, tokenFromHash } from './SetPasswordForm';
import { SignInForm } from './SignInForm';
import { TwoStepForm } from './TwoStepForm';
import { TwoStepSetup } from './TwoStepSetup';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/sign-in' }));

/** Backend calls through the typed client (relative URLs, which the test environment's fetch can't take). */
const backendPost = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  api: { POST: backendPost },
}));

type Reply = { status: number; body?: unknown };
type Call = { path: string; body: unknown };

/** The company's password rules, as the public policy route gives them. */
const policy = { minLength: 10, maxLength: 64, resetLinkValidMinutes: 45 };
const POLICY_ROUTE = '/api/auth/password/policy';

/**
 * Answers the dashboard server's own routes (/api/auth/...) in order and records what was sent. Reads of the
 * public password rules are answered with `policy` unless a test gives its own replies, and are not recorded.
 */
function stubAuthRoutes(replies: Record<string, Reply[]>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (path === POLICY_ROUTE && !replies[path]) return Response.json(policy);
      calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const reply = replies[path]?.shift();
      if (!reply) throw new Error(`Unexpected request to ${path}`);
      const json = reply.status >= 400 ? 'application/problem+json' : 'application/json';
      return reply.body === undefined
        ? new Response(null, { status: reply.status })
        : new Response(JSON.stringify(reply.body), {
            status: reply.status,
            headers: { 'content-type': json },
          });
    }),
  );
  return calls;
}

function backendReply(status: number, body?: unknown) {
  return {
    data: status < 400 ? body : undefined,
    error: status >= 400 ? body : undefined,
    response: new Response(null, { status }),
  };
}

function renderAuth(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderWithProviders(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

const signedIn = { mustChangePassword: false, mfaSetupRequired: false, language: 'en' };

beforeEach(() => {
  Object.values(router).forEach((fn) => fn.mockClear());
  backendPost.mockReset();
  document.cookie = 'fg_locale=; max-age=0; path=/';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sign-in frame', () => {
  it('keeps a space at the headline’s line break, so it reads as words', () => {
    renderAuth(
      <PreferencesProvider initialTheme="system">
        <AuthFrame year={2026}>
          <p>form</p>
        </AuthFrame>
      </PreferencesProvider>,
    );
    expect(screen.getByRole('complementary').textContent).toContain(
      'Hours, attendance and leave in one place.',
    );
  });
});

describe('where sign-in leads', () => {
  it('asks for a new password first, then two-step setup, then the page the user wanted', () => {
    expect(pathAfterSignIn({ mustChangePassword: true, mfaSetupRequired: true }, '/leave')).toBe(
      '/change-password?next=%2Fleave',
    );
    expect(pathAfterSignIn({ mustChangePassword: false, mfaSetupRequired: true }, undefined)).toBe(
      '/two-step-setup',
    );
    expect(pathAfterSignIn({ mustChangePassword: false, mfaSetupRequired: false }, '/leave?id=3')).toBe(
      '/leave?id=3',
    );
  });

  it('never carries an outside address along', () => {
    expect(withNext('/two-step', 'https://evil.example')).toBe('/two-step');
    expect(withNext('/two-step', '//evil.example')).toBe('/two-step');
    expect(pathAfterSignIn(signedIn, '/sign-in')).toBe('/');
  });
});

describe('code helpers', () => {
  it('keeps only the digits of a pasted code', () => {
    expect(normalizeCode('492 039')).toBe('492039');
    expect(normalizeCode('49-20-39-77')).toBe('492039');
  });

  it('groups the setup key in fours for typing by hand', () => {
    expect(formatSecret('JBSWY3DPEHPK3PXPQ')).toBe('JBSW Y3DP EHPK 3PXP Q');
  });

  it('draws the QR code with its finder squares inside a light quiet zone', () => {
    const uri = 'otpauth://totp/fiberglass-aa:FG-0001?secret=JBSWY3DPEHPK3PXP&issuer=fiberglass-aa';
    const { path, size } = qrPath(uri);
    const dark = new Set(path.match(/M\d+ \d+/g));
    const symbol = size - 8;
    expect((symbol - 17) % 4).toBe(0);
    // The 7×7 finder pattern in the top-left corner: a dark ring around a light ring around a dark 3×3 centre.
    expect(dark.has('M4 4')).toBe(true);
    expect(dark.has('M10 10')).toBe(true);
    expect(dark.has('M5 5')).toBe(false);
    expect(dark.has('M7 7')).toBe(true);
    // Nothing is drawn in the four-module margin.
    expect(
      [...dark].every((m) =>
        m
          .split(/[M ]/)
          .slice(1)
          .every((n) => Number(n) >= 4 && Number(n) < size - 4),
      ),
    ).toBe(true);
  });
});

describe('SignInForm', () => {
  async function fillAndSubmit(password = 'wrong-password') {
    await userEvent.type(screen.getByLabelText('Email or employee ID'), 'FG-0001');
    await userEvent.type(screen.getByLabelText('Password'), password);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  }

  it('asks for both fields before sending anything', async () => {
    const calls = stubAuthRoutes({});
    renderAuth(<SignInForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your email or employee ID.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('says how many attempts are left once three or fewer remain', async () => {
    stubAuthRoutes({
      '/api/auth/login': [
        { status: 401, body: { status: 401, code: 'AUTH_INVALID_CREDENTIALS', remainingAttempts: 2 } },
      ],
    });
    renderAuth(<SignInForm />);
    await fillAndSubmit();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Email, employee ID or password is incorrect');
    expect(alert).toHaveTextContent('2 attempts left before this account is locked for a while.');
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(screen.getByLabelText('Password')).toHaveFocus());
  });

  it('does not count down while many attempts remain', async () => {
    stubAuthRoutes({
      '/api/auth/login': [
        { status: 401, body: { status: 401, code: 'AUTH_INVALID_CREDENTIALS', remainingAttempts: 7 } },
      ],
    });
    renderAuth(<SignInForm />);
    await fillAndSubmit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your details and try again.');
  });

  it('shows the locked account and the reference of server failures', async () => {
    stubAuthRoutes({
      '/api/auth/login': [
        { status: 423, body: { status: 423, code: 'AUTH_ACCOUNT_LOCKED' } },
        { status: 503, body: { status: 503, code: 'INTERNAL_ERROR', reference: 'req-7f3a' } },
      ],
    });
    renderAuth(<SignInForm />);
    await fillAndSubmit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Account locked');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Reference req-7f3a')).toBeInTheDocument();
  });

  it('sends the password step to the dashboard server and opens the page asked for', async () => {
    const calls = stubAuthRoutes({
      '/api/auth/login': [{ status: 200, body: { ...signedIn, language: 'de' } }],
    });
    renderAuth(<SignInForm next="/leave" />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Remember me on this device' }));
    await fillAndSubmit('fiberglass-dev');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/leave'));
    expect(calls[0]).toEqual({
      path: '/api/auth/login',
      body: { login: 'FG-0001', password: 'fiberglass-dev', remember: true },
    });
    expect(document.cookie).toContain('fg_locale=de');
    expect(screen.getByRole('button', { name: /Signing in/ })).toBeDisabled();
    expect(screen.getByLabelText('Email or employee ID')).toBeDisabled();
  });

  it('explains an expired temporary password without treating it as signed out', async () => {
    stubAuthRoutes({
      '/api/auth/login': [{ status: 403, body: { status: 403, code: 'AUTH_TEMPORARY_PASSWORD_EXPIRED' } }],
    });
    renderAuth(<SignInForm />);
    await fillAndSubmit();
    expect(await screen.findByText('Temporary password expired')).toBeInTheDocument();
    expect(screen.getByText(/Ask your administrator for a new temporary password/)).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('continues with the code step when the account uses two-step sign-in', async () => {
    stubAuthRoutes({
      '/api/auth/login': [{ status: 403, body: { status: 403, code: 'AUTH_MFA_REQUIRED' } }],
    });
    renderAuth(<SignInForm next="/leave" />);
    await fillAndSubmit('fiberglass-dev');
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/two-step?next=%2Fleave'));
  });

  it('takes the last failure away while the next attempt is under way', async () => {
    stubAuthRoutes({
      '/api/auth/login': [{ status: 401, body: { status: 401, code: 'AUTH_INVALID_CREDENTIALS' } }],
    });
    renderAuth(<SignInForm />);
    await fillAndSubmit();
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('button', { name: /Signing in/ })).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('explains a session that ended until the next attempt', async () => {
    stubAuthRoutes({
      '/api/auth/login': [{ status: 401, body: { status: 401, code: 'AUTH_INVALID_CREDENTIALS' } }],
    });
    renderAuth(<SignInForm sessionExpired />);
    expect(screen.getByRole('status')).toHaveTextContent('You were signed out');
    await fillAndSubmit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Email, employee ID or password is incorrect');
    expect(screen.queryByText('You were signed out')).not.toBeInTheDocument();
  });
});

describe('signed out after inactivity', () => {
  it('names the window the browser waited for', () => {
    const { unmount } = renderAuth(<SignInForm sessionExpired idleMinutes={30} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'After 30 minutes without activity you were signed out to protect the account.',
    );
    unmount();
    renderAuth(<SignInForm sessionExpired idleMinutes={90} />);
    expect(screen.getByRole('status')).toHaveTextContent('After 1 hour and 30 minutes without activity');
  });

  it('reads only a plain number of minutes from the address', async () => {
    const params = (idle: string | string[] | undefined) => Promise.resolve({ idle });
    expect(await readIdleMinutes(params('720'))).toBe(720);
    expect(await readIdleMinutes(params(['15', '30']))).toBe(15);
    expect(await readIdleMinutes(params('0'))).toBeUndefined();
    expect(await readIdleMinutes(params('-5'))).toBeUndefined();
    expect(await readIdleMinutes(params('30m'))).toBeUndefined();
    expect(await readIdleMinutes(params(undefined))).toBeUndefined();
  });
});

describe('TwoStepForm', () => {
  it('sends a pasted code as six digits and opens the next page', async () => {
    const calls = stubAuthRoutes({ '/api/auth/mfa/verify': [{ status: 200, body: signedIn }] });
    renderAuth(<TwoStepForm next="/attendance" />);
    const input = screen.getByLabelText('6-digit code');
    await userEvent.click(input);
    await userEvent.paste('492 039');
    expect(input).toHaveValue('492039');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/attendance'));
    expect(calls[0]?.body).toEqual({ code: '492039' });
  });

  it('asks for all six digits', async () => {
    const calls = stubAuthRoutes({});
    renderAuth(<TwoStepForm />);
    await userEvent.type(screen.getByLabelText('6-digit code'), '4921');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(screen.getByText('Enter all 6 digits.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('counts down wrong codes and starts over when none are left', async () => {
    stubAuthRoutes({
      '/api/auth/mfa/verify': [
        { status: 401, body: { status: 401, code: 'AUTH_MFA_INVALID', remainingAttempts: 2 } },
        { status: 401, body: { status: 401, code: 'AUTH_MFA_INVALID', remainingAttempts: 0 } },
      ],
    });
    renderAuth(<TwoStepForm next="/attendance" />);
    const input = screen.getByLabelText('6-digit code');
    await userEvent.type(input, '111111');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This code is not correct');
    expect(alert).toHaveTextContent('2 attempts left.');
    expect(input).toHaveValue('');

    await userEvent.type(input, '222222');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(await screen.findByText('Sign in again')).toBeInTheDocument();
    expect(screen.queryByLabelText('6-digit code')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute(
      'href',
      '/sign-in?next=%2Fattendance',
    );
  });

  it('takes a recovery code instead', async () => {
    const calls = stubAuthRoutes({ '/api/auth/mfa/verify': [{ status: 200, body: signedIn }] });
    renderAuth(<TwoStepForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Use a recovery code' }));
    await userEvent.type(screen.getByLabelText('Recovery code'), ' 7KQ4M-X2PRT ');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(calls[0]?.body).toEqual({ recoveryCode: '7KQ4M-X2PRT' });
  });
});

describe('TwoStepSetup', () => {
  const setup = {
    secret: 'JBSWY3DPEHPK3PXP',
    otpauthUri: 'otpauth://totp/fiberglass-aa:sabine?secret=JBSWY3DPEHPK3PXP&issuer=fiberglass-aa',
    issuer: 'fiberglass-aa',
    accountName: 'sabine.krueger@example.com',
    digits: 6,
    periodSeconds: 30,
    algorithm: 'SHA1',
  };

  it('shows the key, confirms a code, shows the recovery codes once and continues', async () => {
    backendPost.mockImplementation(async (path: string, init?: { body?: { code: string } }) => {
      if (path === '/api/v1/auth/mfa/setup') return backendReply(200, setup);
      if (init?.body?.code === '000000') {
        return backendReply(400, {
          status: 400,
          code: 'VALIDATION_FAILED',
          fieldErrors: [{ field: 'code', code: 'INVALID' }],
        });
      }
      return backendReply(200, {
        generatedAt: '2026-12-03T08:15:00Z',
        recoveryCodes: ['7KQ4M-X2PRT', 'H8WZN-3CDJF'],
      });
    });
    const calls = stubAuthRoutes({ '/api/auth/session/refresh': [{ status: 204 }] });
    renderAuth(<TwoStepSetup next="/settings" />);

    expect(await screen.findByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'QR code for your authenticator app' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in authenticator app' })).toHaveAttribute(
      'href',
      setup.otpauthUri,
    );
    expect(backendPost).toHaveBeenCalledTimes(1);

    const code = screen.getByLabelText('2. Enter the 6-digit code the app shows');
    await userEvent.type(code, '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Turn on two-step sign-in' }));
    expect(await screen.findByText(/This code is not correct/)).toBeInTheDocument();

    await userEvent.type(code, '492039');
    await userEvent.click(screen.getByRole('button', { name: 'Turn on two-step sign-in' }));
    const list = await screen.findByRole('list', { name: 'Recovery codes' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['7KQ4M-X2PRT', 'H8WZN-3CDJF']);

    const continueButton = screen.getByRole('button', { name: 'Continue' });
    expect(continueButton).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'I have saved my recovery codes' }));
    await userEvent.click(continueButton);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/settings'));
    expect(calls.map((c) => c.path)).toEqual(['/api/auth/session/refresh']);
  });
});

describe('ChangePasswordForm', () => {
  async function fill(current: string, next: string, repeat = next) {
    await userEvent.type(screen.getByLabelText('Current password'), current);
    await userEvent.type(screen.getByLabelText('New password'), next);
    await userEvent.type(screen.getByLabelText('Repeat new password'), repeat);
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
  }

  it('checks the new password against the company’s rules before sending it', async () => {
    stubAuthRoutes({});
    renderAuth(<ChangePasswordForm />);
    expect(await screen.findByText(/^10 to 64 characters\./)).toBeInTheDocument();
    await fill('temporary-1', 'too-short', 'shorter');
    expect(await screen.findByText('Use at least 10 characters.')).toBeInTheDocument();
    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument();
    expect(backendPost).not.toHaveBeenCalled();
  });

  it('marks a wrong current password from the backend', async () => {
    backendPost.mockResolvedValue(
      backendReply(400, {
        status: 400,
        code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'currentPassword', code: 'INVALID' }],
      }),
    );
    stubAuthRoutes({});
    renderAuth(<ChangePasswordForm />);
    await fill('temporary-1', 'a-new-password');
    expect(await screen.findByText('The current password is not correct.')).toBeInTheDocument();
  });

  it('says why the backend refuses a new password that is easy to guess', async () => {
    backendPost.mockResolvedValue(
      backendReply(400, {
        status: 400,
        code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'newPassword', code: 'INVALID' }],
      }),
    );
    stubAuthRoutes({});
    renderAuth(<ChangePasswordForm />);
    await fill('temporary-1', 'password1234');
    expect(await screen.findByText(/This password is too easy to guess/)).toBeInTheDocument();
  });

  it('explains an expired temporary password', async () => {
    backendPost.mockResolvedValue(
      backendReply(403, { status: 403, code: 'AUTH_TEMPORARY_PASSWORD_EXPIRED' }),
    );
    stubAuthRoutes({});
    renderAuth(<ChangePasswordForm />);
    await fill('temporary-1', 'a-new-password');
    expect(await screen.findByText('Temporary password expired')).toBeInTheDocument();
    expect(screen.getByText(/Ask your administrator for a new temporary password/)).toBeInTheDocument();
  });

  it('changes the password, refreshes the session and continues', async () => {
    backendPost.mockResolvedValue(backendReply(204));
    const calls = stubAuthRoutes({ '/api/auth/session/refresh': [{ status: 204 }] });
    renderAuth(<ChangePasswordForm next="/teams" />);
    await fill('temporary-1', 'a-new-password');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/teams'));
    expect(backendPost).toHaveBeenCalledWith('/api/v1/auth/password', {
      body: { currentPassword: 'temporary-1', newPassword: 'a-new-password' },
    });
    expect(calls.map((c) => c.path)).toEqual(['/api/auth/session/refresh']);
  });
});

describe('password links', () => {
  it('reads the token from the address fragment', () => {
    expect(tokenFromHash('#token=abc-123')).toBe('abc-123');
    expect(tokenFromHash('#token=')).toBeUndefined();
    expect(tokenFromHash('')).toBeUndefined();
  });

  it('counts the resend wait down in minutes and seconds', () => {
    expect(formatCountdown(60)).toBe('1:00');
    expect(formatCountdown(9.2)).toBe('0:10');
    expect(formatCountdown(-3)).toBe('0:00');
  });
});

describe('ForgotPasswordForm', () => {
  it('asks for the login before sending anything', async () => {
    const calls = stubAuthRoutes({});
    renderAuth(<ForgotPasswordForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Enter your email or employee ID.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('sends the link in the page language and waits before offering another', async () => {
    const calls = stubAuthRoutes({ '/api/auth/password/forgot': [{ status: 202 }] });
    renderAuth(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText('Email or employee ID'), '  FG-0042 ');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('heading', { name: 'Check your inbox' })).toBeInTheDocument();
    expect(screen.getByText(/If FG-0042 belongs to an account/)).toHaveTextContent('for 45 minutes.');
    expect(screen.getByText('Send again in 1:00')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send again' })).not.toBeInTheDocument();
    expect(calls).toEqual([
      { path: '/api/auth/password/forgot', body: { login: 'FG-0042', language: 'en' } },
    ]);
  });

  it('explains too many requests', async () => {
    stubAuthRoutes({
      '/api/auth/password/forgot': [{ status: 429, body: { status: 429, code: 'RATE_LIMITED' } }],
    });
    renderAuth(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText('Email or employee ID'), 'FG-0042');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Too many requests')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Check your inbox' })).not.toBeInTheDocument();
  });
});

describe('SetPasswordForm', () => {
  const info = {
    displayName: 'Arben Krasniqi',
    login: 'arben@example.test',
    employeeNumber: 'FG-2041',
    purpose: 'INVITATION',
    expiresAt: '2026-12-10T12:00:00Z',
    passwordMinLength: 10,
    passwordMaxLength: 64,
    companyName: 'Fiberglass AA',
    dashboardAccess: true,
  };

  function openLink(path: string) {
    window.history.replaceState(null, '', path);
  }

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('takes the token out of the address, greets the new employee and sets the password', async () => {
    openLink('/accept-invitation#token=invite-1');
    const calls = stubAuthRoutes({
      '/api/auth/password/token-info': [{ status: 200, body: info }],
      '/api/auth/password/reset': [{ status: 204 }],
    });
    renderAuth(<SetPasswordForm purpose="INVITATION" />);
    expect(await screen.findByRole('heading', { name: 'Welcome, Arben Krasniqi' })).toBeInTheDocument();
    expect(screen.getByText(/Fiberglass AA set up an account for you/)).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/accept-invitation');

    await userEvent.type(screen.getByLabelText('New password'), 'a-new-password');
    await userEvent.type(screen.getByLabelText('Repeat new password'), 'a-new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(await screen.findByRole('heading', { name: 'Your account is ready' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/sign-in');
    expect(calls).toEqual([
      { path: '/api/auth/password/token-info', body: { token: 'invite-1' } },
      { path: '/api/auth/password/reset', body: { token: 'invite-1', newPassword: 'a-new-password' } },
    ]);
  });

  it('checks the new password before sending it', async () => {
    openLink('/reset-password#token=reset-1');
    const calls = stubAuthRoutes({
      '/api/auth/password/token-info': [{ status: 200, body: { ...info, purpose: 'PASSWORD_RESET' } }],
    });
    renderAuth(<SetPasswordForm purpose="PASSWORD_RESET" />);
    expect(await screen.findByText(/^10 to 64 characters\./)).toBeInTheDocument();
    await userEvent.type(await screen.findByLabelText('New password'), 'too-short');
    await userEvent.type(screen.getByLabelText('Repeat new password'), 'shorter');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText('Use at least 10 characters.')).toBeInTheDocument();
    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument();
    expect(calls).toHaveLength(1);
  });

  it('shows the backend rule for a password that is too short', async () => {
    openLink('/reset-password#token=reset-1');
    stubAuthRoutes({
      '/api/auth/password/token-info': [{ status: 200, body: { ...info, purpose: 'PASSWORD_RESET' } }],
      '/api/auth/password/reset': [
        {
          status: 400,
          body: {
            status: 400,
            code: 'VALIDATION_FAILED',
            fieldErrors: [{ field: 'newPassword', code: 'TOO_SHORT' }],
          },
        },
      ],
    });
    renderAuth(<SetPasswordForm purpose="PASSWORD_RESET" />);
    await userEvent.type(await screen.findByLabelText('New password'), 'ten-chars!');
    await userEvent.type(screen.getByLabelText('Repeat new password'), 'ten-chars!');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText('Use at least 10 characters.')).toBeInTheDocument();
  });

  it('sends an employee without dashboard access to the app once the password is set', async () => {
    openLink('/accept-invitation#token=invite-2');
    stubAuthRoutes({
      '/api/auth/password/token-info': [{ status: 200, body: { ...info, dashboardAccess: false } }],
      '/api/auth/password/reset': [{ status: 204 }],
    });
    renderAuth(<SetPasswordForm purpose="INVITATION" />);
    await userEvent.type(await screen.findByLabelText('New password'), 'a-new-password');
    await userEvent.type(screen.getByLabelText('Repeat new password'), 'a-new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(await screen.findByRole('heading', { name: 'Your account is ready' })).toBeInTheDocument();
    expect(
      screen.getByText('Open the mobile app and sign in with FG-2041 and your new password.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to sign in' })).not.toBeInTheDocument();
  });

  it('explains too many attempts with the link', async () => {
    openLink('/reset-password#token=reset-1');
    stubAuthRoutes({
      '/api/auth/password/token-info': [{ status: 429, body: { status: 429, code: 'RATE_LIMITED' } }],
    });
    renderAuth(<SetPasswordForm purpose="PASSWORD_RESET" />);
    expect(await screen.findByText('Too many attempts')).toBeInTheDocument();
  });

  it('offers a new link when the reset link is spent', async () => {
    openLink('/reset-password#token=old');
    stubAuthRoutes({
      '/api/auth/password/token-info': [
        { status: 400, body: { status: 400, code: 'AUTH_RESET_TOKEN_INVALID' } },
      ],
    });
    renderAuth(<SetPasswordForm purpose="PASSWORD_RESET" />);
    expect(await screen.findByRole('heading', { name: 'This link no longer works' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('treats an address without a token as a broken invitation without asking the server', async () => {
    openLink('/accept-invitation');
    const calls = stubAuthRoutes({});
    renderAuth(<SetPasswordForm purpose="INVITATION" />);
    expect(await screen.findByRole('heading', { name: 'This link no longer works' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Request a new link' })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('reads a newer link opened in the same tab, where only the fragment changes', async () => {
    openLink('/accept-invitation#token=emailed');
    const calls = stubAuthRoutes({
      '/api/auth/password/token-info': [
        { status: 400, body: { status: 400, code: 'AUTH_RESET_TOKEN_INVALID' } },
        { status: 200, body: info },
      ],
    });
    renderAuth(<SetPasswordForm purpose="INVITATION" />);
    expect(await screen.findByRole('heading', { name: 'This link no longer works' })).toBeInTheDocument();

    window.location.hash = '#token=copied';
    expect(await screen.findByRole('heading', { name: 'Welcome, Arben Krasniqi' })).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(calls.map((call) => call.body)).toEqual([{ token: 'emailed' }, { token: 'copied' }]);
  });
});
