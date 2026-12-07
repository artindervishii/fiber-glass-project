import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { installFetch, jsonResponse, problemResponse } from '@/api/__tests__/testServer';
import { clearTestClients, renderScreen } from '@/features/hours/__tests__/renderScreen';
import { i18next } from '@/i18n';

import { ForgotPasswordSheet } from '../components/ForgotPasswordSheet';

jest.mock('@/api/config', () => ({
  ...jest.requireActual('@/api/config'),
  getApiBaseUrl: () => 'http://api.test',
}));

const POLICY = { minLength: 8, maxLength: 64, resetLinkValidMinutes: 60 };
const FORGOT = 'POST /api/v1/auth/password/forgot';

const renderSheet = renderScreen;

/** Everything the "sent" step says, to compare outcomes. */
function sentText(): string {
  return within(screen.getByTestId('forgot-sent'))
    .getAllByText(/.+/)
    .map((node) => String(node.props.children))
    .join('\n');
}

afterEach(async () => {
  clearTestClients();
  await i18next.changeLanguage('en');
});

describe('ForgotPasswordSheet', () => {
  it('sends the login with the app language and answers with the neutral text', async () => {
    const server = installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [FORGOT]: () => jsonResponse(202, undefined),
    });
    await renderSheet(<ForgotPasswordSheet visible onClose={jest.fn()} defaultLogin="FG-2041" />);

    expect(screen.getByLabelText('Employee ID or email').props.value).toBe('FG-2041');
    expect(screen.getByText('No email address? Ask your administrator.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Send link' }));

    expect(await screen.findByText('Check your email')).toBeTruthy();
    const request = server.calls.find((c) => c.url.endsWith('/auth/password/forgot'));
    expect(await request?.json()).toEqual({ login: 'FG-2041', language: 'en' });
    expect(sentText()).toContain(
      'If an account with an email address matches what you entered, we’ve sent a link to that address.',
    );
    await waitFor(() => expect(sentText()).toContain('for 60 minutes'));
    expect(sentText()).toContain('No email address? Ask your administrator.');
  });

  it('says the same whatever was entered, so nobody learns which accounts exist', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [FORGOT]: () => jsonResponse(202, undefined),
    });
    const texts: string[] = [];
    for (const login of ['FG-2041', 'nobody@example.test']) {
      const view = await renderSheet(<ForgotPasswordSheet visible onClose={jest.fn()} defaultLogin="" />);
      await fireEvent.changeText(screen.getByLabelText('Employee ID or email'), `  ${login} `);
      await fireEvent.press(screen.getByRole('button', { name: 'Send link' }));
      await screen.findByText('Check your email');
      await waitFor(() => expect(sentText()).toContain('60 minutes'));
      texts.push(sentText());
      expect(sentText()).not.toContain(login);
      await view.unmount();
    }
    expect(texts[0]).toBe(texts[1]);
  });

  it('uses the language the app is in', async () => {
    await i18next.changeLanguage('de');
    const server = installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [FORGOT]: () => jsonResponse(202, undefined),
    });
    await renderSheet(<ForgotPasswordSheet visible onClose={jest.fn()} defaultLogin="anna@example.test" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Link senden' }));

    expect(await screen.findByText('Schau in dein Postfach')).toBeTruthy();
    const request = server.calls.find((c) => c.url.endsWith('/auth/password/forgot'));
    expect(await request?.json()).toEqual({ login: 'anna@example.test', language: 'de' });
  });

  it('checks the field before asking the server', async () => {
    const server = installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
    });
    await renderSheet(<ForgotPasswordSheet visible onClose={jest.fn()} defaultLogin="" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText('Enter your employee ID or email.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Employee ID or email'), 'anna@');
    await fireEvent.press(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText('Enter a valid email or employee ID, e.g. FG-2041.')).toBeTruthy();
    expect(server.count(FORGOT)).toBe(0);
  });

  it('asks to wait when the server limits requests, and stays on the form', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [FORGOT]: () => problemResponse(429, 'RATE_LIMITED'),
    });
    await renderSheet(<ForgotPasswordSheet visible onClose={jest.fn()} defaultLogin="FG-2041" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Send link' }));

    expect(await screen.findByText('Too many requests')).toBeTruthy();
    expect(screen.getByText('Wait a few minutes, then try again.')).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
    expect(screen.getByLabelText('Employee ID or email').props.value).toBe('FG-2041');
  });

  it('says when the server cannot be reached instead of pretending it sent something', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [FORGOT]: () => {
        throw new TypeError('Network request failed');
      },
    });
    await renderSheet(<ForgotPasswordSheet visible onClose={jest.fn()} defaultLogin="FG-2041" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Send link' }));

    expect(await screen.findByText('Couldn’t send the link')).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
  });

  it('starts over each time it opens', async () => {
    installFetch({
      'GET /api/v1/auth/password/policy': () => jsonResponse(200, POLICY),
      [FORGOT]: () => jsonResponse(202, undefined),
    });
    function LoginStandIn() {
      const [open, setOpen] = useState(true);
      const [login, setLogin] = useState('FG-2041');
      return (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open again"
            onPress={() => {
              setLogin('FG-2042');
              setOpen(true);
            }}
          />
          <ForgotPasswordSheet visible={open} onClose={() => setOpen(false)} defaultLogin={login} />
        </>
      );
    }
    await renderSheet(<LoginStandIn />);
    await fireEvent.press(screen.getByRole('button', { name: 'Send link' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Back to sign-in' }));
    await waitFor(() => expect(screen.queryByText('Check your email')).toBeNull());

    await fireEvent.press(screen.getByRole('button', { name: 'Open again' }));

    expect(await screen.findByRole('button', { name: 'Send link' })).toBeTruthy();
    expect(screen.getByLabelText('Employee ID or email').props.value).toBe('FG-2042');
  });
});
