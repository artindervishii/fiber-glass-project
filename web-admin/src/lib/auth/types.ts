/** What POST /api/auth/login tells the browser. Tokens stay in HttpOnly cookies and never reach it. */
export interface SignInResult {
  /** After an admin reset: choose a new password before anything else. */
  mustChangePassword: boolean;
  /** The company requires two-step sign-in and this account has not set it up yet. */
  mfaSetupRequired: boolean;
  language: 'en' | 'de' | 'sq';
}
