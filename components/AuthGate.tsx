'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { activateSistuAccount, clearActiveSistuAccount } from '@/store/useSistu';
import GestureStyles from '@/components/GestureStyles';

type User = { id: string; email: string; name: string };
type Screen = 'checking' | 'signed-out' | 'loading-data' | 'signed-in';

export default function AuthGate({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<Screen>('checking');
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current = true;
    async function restoreSession() {
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? 'Could not check your sign-in.');
        if (result.user) {
          if (current) setScreen('loading-data');
          await activateSistuAccount(result.user.id);
          if (current) { setUser(result.user); setScreen('signed-in'); }
        } else if (current) setScreen('signed-out');
      } catch {
        if (current) { setError('Could not connect to sign-in. Please try again.'); setScreen('signed-out'); }
      }
    }
    void restoreSession();
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Please try again.');
      if (result.user) {
        setScreen('loading-data');
        await activateSistuAccount(result.user.id);
        setUser(result.user);
        setScreen('signed-in');
        setPassword('');
      } else if (result.needsEmailConfirmation) {
        setMessage(result.message ?? 'Check your email to confirm your account, then sign in.');
        setMode('signin');
        setPassword('');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try { await fetch('/api/auth/signout', { method: 'POST' }); } catch { /* Still clear the visible account if the network is down. */ } finally {
      clearActiveSistuAccount();
      setUser(null);
      setPassword('');
      setMode('signin');
      setMenuOpen(false);
      setScreen('signed-out');
      setBusy(false);
    }
  }

  if (screen === 'checking' || screen === 'loading-data') return <main className="auth-loading"><span className="brand-mark">s</span><b>{screen === 'checking' ? 'Opening your Sistu…' : 'Loading your personal plan…'}</b></main>;

  if (screen === 'signed-out') return <main className="auth-page">
    <section className="auth-card" aria-labelledby="auth-title">
      <div className="auth-brand"><span className="brand-mark">s</span><b>śistu</b></div>
      <span className="auth-kicker">YOUR ROUTINE, YOUR SPACE</span>
      <h1 id="auth-title">{mode === 'signin' ? 'Welcome back.' : 'Make your own account.'}</h1>
      <p className="auth-intro">Keep your health tasks, daily plan, Money, and leave checklist separate from everyone else.</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'signup' && <label>Your name <span>optional</span><input autoComplete="name" maxLength={50} value={name} onChange={(event) => setName(event.target.value)} placeholder="Name shown in Sistu" /></label>}
        <label>Email address<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
        <label>Password<input required type="password" minLength={mode === 'signup' ? 8 : undefined} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {message && <p className="auth-message" role="status">{message}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</button>
      </form>
      <p className="auth-switch">{mode === 'signin' ? 'New to Sistu?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setMessage(''); }}> {mode === 'signin' ? 'Create an account' : 'Sign in'}</button></p>
      <small className="auth-storage-note">Each account has its own saved plan on this device.</small>
    </section>
  </main>;

  const greeting = user?.name || user?.email || 'Your account';
  return <>
    <GestureStyles />
    <div className="account-wrap" ref={menuRef}>
      {menuOpen && <div className="account-menu" role="menu">
        <small>SIGNED IN AS</small>
        <b>{greeting}</b>
        {user?.name && user.email && <span>{user.email}</span>}
        <button role="menuitem" disabled={busy} onClick={signOut}>{busy ? 'Signing out…' : 'Sign out'}</button>
      </div>}
      <button
        className="account-fab"
        type="button"
        aria-label={`Account menu for ${greeting}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >{greeting.charAt(0).toUpperCase()}</button>
    </div>
    {children}
  </>;
}