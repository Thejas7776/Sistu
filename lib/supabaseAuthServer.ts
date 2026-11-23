import { createClient, type Session, type User } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const accessCookie = 'sistu-access-token';
const refreshCookie = 'sistu-refresh-token';

export function createAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase authentication is not configured.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
}

export function publicUser(user: User) {
  return { id: user.id, email: user.email ?? '', name: String(user.user_metadata?.display_name ?? '') };
}

export function sessionResponse(session: Session, user: User) {
  const response = NextResponse.json({ user: publicUser(user) });
  const secure = process.env.NODE_ENV === 'production';
  response.cookies.set(accessCookie, session.access_token, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: session.expires_in });
  response.cookies.set(refreshCookie, session.refresh_token, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  return response;
}

export function clearSessionResponse(body: Record<string, unknown> = { user: null }) {
  const response = NextResponse.json(body);
  response.cookies.set(accessCookie, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
  response.cookies.set(refreshCookie, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
  return response;
}

export function authError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function tokenCookies(request: Request) {
  const cookie = request.headers.get('cookie') ?? '';
  const read = (name: string) => cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
  return { accessToken: read(accessCookie), refreshToken: read(refreshCookie) };
}
