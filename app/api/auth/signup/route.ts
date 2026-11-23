import { authError, sessionResponse, createAuthClient } from '@/lib/supabaseAuthServer';

export async function POST(request: Request) {
  try {
    const body = await request.json() as { email?: string; password?: string; name?: string };
    const email = body.email?.trim().toLowerCase();
    const password = body.password ?? '';
    if (!email || !email.includes('@')) return authError('Enter a valid email address.');
    if (password.length < 8) return authError('Use a password with at least 8 characters.');

    const supabase = createAuthClient();
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: body.name?.trim().slice(0, 50) ?? '' } } });
    if (error) return authError(error.message);
    if (data.session && data.user) return sessionResponse(data.session, data.user);
    return Response.json({ user: null, needsEmailConfirmation: true, message: 'Check your email to confirm your account, then sign in.' });
  } catch {
    return authError('Account creation is unavailable. Check the Supabase setup and try again.', 503);
  }
}
