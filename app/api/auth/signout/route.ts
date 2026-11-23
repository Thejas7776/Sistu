import { clearSessionResponse, createAuthClient, tokenCookies } from '@/lib/supabaseAuthServer';

export async function POST(request: Request) {
  try {
    const { accessToken, refreshToken } = tokenCookies(request);
    if (accessToken && refreshToken) {
      const client = createAuthClient();
      await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      await client.auth.signOut({ scope: 'local' });
    }
  } catch {
    // The local session is cleared even if Supabase cannot be reached.
  }
  return clearSessionResponse({ signedOut: true });
}
