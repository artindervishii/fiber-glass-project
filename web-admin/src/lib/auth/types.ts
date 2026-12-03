/** What POST /api/auth/login tells the browser. Tokens stay in HttpOnly cookies and never reach it. */
export interface SignInResult {
  mustChangePassword: boolean;
  language: 'en' | 'de' | 'sq';
}
