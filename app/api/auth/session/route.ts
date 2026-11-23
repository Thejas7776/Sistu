import { clearSessionResponse, createAuthClient, sessionResponse, tokenCookies } from '@/lib/supabaseAuthServer';

export async function GET(request: Request) {
  try {
    const { accessToken, refreshToken } = tokenCookies(request);
    if (!accessToken && !refreshToken) return Response.json({ user: null });
    const supabase = createAuthClient();

    if (accessToken) {
      const { data } = await supabase.auth.getUser(accessToken);
      if (data.user) {
        return Response.json({ user: { id: data.user.id, email: data.user.email ?? '', name: String(data.user.user_metadata?.display_name ?? '') } });
      }
    }

    if (refreshToken) {
      const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
      if (!error && data.session && data.user) return sessionResponse(data.session, data.user);
    }
    return clearSessionResponse();
  } catch {
    return Response.json({ error: 'Could not check your sign-in.' }, { status: 503 });
  }
}
