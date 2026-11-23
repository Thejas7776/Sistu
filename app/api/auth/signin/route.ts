import { authError, sessionResponse, createAuthClient } from '@/lib/supabaseAuthServer';

export async function POST(request: Request) {
  try {
    const body = await request.json() as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase();
    const password = body.password ?? '';
    if (!email || !password) return authError('Enter your email and password.');

    const { data, error } = await createAuthClient().auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) return authError('That email and password did not match.');
    return sessionResponse(data.session, data.user);
  } catch {
    return authError('Sign-in is unavailable. Check the Supabase setup and try again.', 503);
  }
}
