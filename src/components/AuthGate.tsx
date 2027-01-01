import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AUTH_KEY, useAuth, useCreateLogin, useLogIn, useLogOut, useSignUp } from '@/hooks/useAuth';
import { takeIdleNotice, useIdleLogout } from '@/hooks/useIdleLogout';
import { SIGNED_OUT_EVENT, type AuthState, apiUrl } from '@/lib/api';
import { GoogleSignIn } from './GoogleButton';
import { LogoMark, Tagline, Wordmark } from './Logo';

const field = 'block space-y-1 text-sm font-medium';
const privacyLink = <a href={apiUrl('/legal/privacy')} target="_blank" rel="noreferrer" className="font-medium text-brand-ink underline">Privacy Policy</a>;

function Shell({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm p-6">
        <div className="mb-5 flex items-center gap-3">
          <LogoMark className="size-10" />
          <div><Wordmark /><Tagline /></div>
        </div>
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        <p className="mb-4 mt-1 text-sm text-muted">{hint}</p>
        {children}
      </Card>
    </div>
  );
}

/** A password field with a show/hide button, like the phone's. */
function PasswordInput({ value, onChange, autoComplete, label }: { value: string; onChange: (v: string) => void; autoComplete: string; label: string }) {
  const [shown, setShown] = useState(false);
  return (
    <label className={field}>{label}
      <span className="relative block">
        <Input className="w-full pr-10 font-normal" type={shown ? 'text' : 'password'} value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted hover:text-ink"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
        >
          {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </label>
  );
}

/** First run: choose the name shown in the app and the password that protects it. */
function CreateLogin() {
  const create = useCreateLogin();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter your name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address');
    if (password.length < 8) return setError('Use at least 8 characters for the password');
    if (password !== again) return setError('The two passwords don’t match');
    setError(null);
    create.mutate({ name: name.trim(), email: email.trim(), password });
  };
  return (
    <Shell title="Create your login" hint="PaisaTrack holds your finances. Choose a password so only you can open it on this computer.">
      <form onSubmit={submit} noValidate className="space-y-3">
        <label className={field}>Your name
          <Input className="w-full font-normal" value={name} maxLength={40} autoComplete="name" placeholder="e.g. Harshith" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={field}>Email
          <Input className="w-full font-normal" type="email" value={email} maxLength={254} autoComplete="email" placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} />
        </label>
        <PasswordInput label="Password" value={password} onChange={setPassword} autoComplete="new-password" />
        <PasswordInput label="Password again" value={again} onChange={setAgain} autoComplete="new-password" />
        {(error ?? create.error?.message) && <p className="text-sm text-loss-ink" role="alert">{error ?? create.error?.message}</p>}
        <Button type="submit" className="w-full" disabled={create.isPending}><ShieldCheck /> {create.isPending ? 'Creating…' : 'Create login'}</Button>
        <p className="text-center text-xs text-muted">By creating a login you confirm you’re 18 or older and agree to the {privacyLink}.</p>
        <p className="text-xs text-muted">There is no “forgot password”. Keep it somewhere safe, such as a password manager.</p>
      </form>
    </Shell>
  );
}

const formatIdle = (m: number) => (m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minutes`);

function LogInScreen({ auth, onSignUp }: { auth: AuthState; onSignUp: () => void }) {
  const logIn = useLogIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [idle] = useState(takeIdleNotice);
  return (
    <Shell title={auth.name ? `Welcome back, ${auth.name}` : 'Welcome back'} hint="Log in to see your money, all in one place.">
      {idle && (
        <p className="mb-3 rounded-lg bg-background px-3 py-2 text-sm text-muted" role="status">
          You were logged out after {formatIdle(auth.idleMinutes ?? 60)} without activity, to keep your money private.
        </p>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (password) logIn.mutate({ email, password }, { onError: () => setPassword('') }); }} className="space-y-3">
        <label className={field}>Email
          <Input className="w-full font-normal" type="email" value={email} autoComplete="username" autoFocus placeholder="Enter your email" onChange={(e) => setEmail(e.target.value)} />
        </label>
        <PasswordInput label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        {logIn.error && <p className="text-sm text-loss-ink" role="alert">{logIn.error.message}</p>}
        <Button type="submit" className="w-full" disabled={!password || logIn.isPending}><LogIn /> {logIn.isPending ? 'Logging in…' : 'Log in'}</Button>
      </form>
      <div className="mt-4 space-y-4">
        <GoogleSignIn />
        {auth.signupOpen && (
          <p className="text-center text-sm text-muted">
            New to PaisaTrack?{' '}
            <button type="button" onClick={onSignUp} className="font-semibold text-brand-ink hover:underline">Create an account</button>
          </p>
        )}
        <p className="text-center text-xs text-muted">Forgot your password? There’s no reset yet. A password manager keeps it safe.</p>
      </div>
    </Shell>
  );
}

/** Sign-up with email and password (or Google). An invite code is asked for only when the server is invite-only. */
function SignUpScreen({ auth, onLogIn }: { auth: AuthState; onLogIn: () => void }) {
  const signUp = useSignUp();
  // Older servers don't say, and were always invite-only.
  const needsInvite = auth.inviteRequired ?? true;
  const [v, setV] = useState({ name: '', email: '', password: '', inviteCode: '' });
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (value: string) => setV((x) => ({ ...x, [k]: value }));
  const consentMissing = () => (agreed ? null : 'Tick the box to agree to the Privacy Policy');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!v.name.trim()) return setError('Enter your name');
    if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) return setError('Enter a valid email address');
    if (v.password.length < 8) return setError('Use at least 8 characters for the password');
    if (needsInvite && !v.inviteCode.trim()) return setError('Enter your invite code');
    const missing = consentMissing();
    if (missing) return setError(missing);
    setError(null);
    signUp.mutate({ name: v.name.trim(), email: v.email.trim(), password: v.password, ...(needsInvite ? { inviteCode: v.inviteCode.trim() } : {}) });
  };
  return (
    <Shell
      title="Create your account"
      hint={needsInvite ? 'PaisaTrack is invite-only. Your money stays private: nobody else sees your account.' : 'Your money stays private: nobody else sees your account.'}
    >
      <form onSubmit={submit} noValidate className="space-y-3">
        {needsInvite && (
          <label className={field}>Invite code
            <Input className="w-full font-normal" value={v.inviteCode} autoComplete="off" placeholder="From the person who invited you" onChange={(e) => set('inviteCode')(e.target.value)} />
          </label>
        )}
        <label className={field}>Your name
          <Input className="w-full font-normal" value={v.name} maxLength={40} autoComplete="name" onChange={(e) => set('name')(e.target.value)} />
        </label>
        <label className={field}>Email
          <Input className="w-full font-normal" type="email" value={v.email} autoComplete="email" onChange={(e) => set('email')(e.target.value)} />
        </label>
        <PasswordInput label="Password" value={v.password} onChange={set('password')} autoComplete="new-password" />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand)]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>I’m 18 or older and agree to the {privacyLink}.</span>
        </label>
        {(error ?? signUp.error?.message) && <p className="text-sm text-loss-ink" role="alert">{error ?? signUp.error?.message}</p>}
        <Button type="submit" className="w-full" disabled={signUp.isPending}><UserPlus /> {signUp.isPending ? 'Creating…' : 'Create account'}</Button>
      </form>
      <div className="mt-4 space-y-4">
        <GoogleSignIn signUp inviteCode={needsInvite ? v.inviteCode : undefined} needsConsent={consentMissing} />
        <p className="text-center text-sm text-muted">
          Already have an account?{' '}
          <button type="button" onClick={onLogIn} className="font-semibold text-brand-ink hover:underline">Log in</button>
        </p>
      </div>
    </Shell>
  );
}

/**
 * Shows the app only to a signed-in user: the create-login screen on first run, then log in (email and password, or
 * Google) or create an account.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { data, isLoading, error } = useAuth();
  const qc = useQueryClient();
  const [signingUp, setSigningUp] = useState(false);
  const logOut = useLogOut();
  // Signed in but untouched for an hour (by default): sign out, in every open tab.
  // If the server can't be reached the screen still locks; the server ends that sign-in on its own too.
  useIdleLogout(!!data?.configured && !!data.authenticated, data?.idleMinutes ?? 60, () => logOut.mutate(undefined, {
    onError: () => {
      qc.setQueryData<AuthState>(AUTH_KEY, (s) => (s ? { ...s, authenticated: false } : s));
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
    },
  }));
  useEffect(() => {
    const signedOut = () => qc.invalidateQueries({ queryKey: AUTH_KEY });
    window.addEventListener(SIGNED_OUT_EVENT, signedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signedOut);
  }, [qc]);

  if (isLoading) return <div className="min-h-screen bg-background" />;
  // The backend can't be reached: let the app render so its own error messages explain what is wrong.
  if (error || !data) return <>{children}</>;
  if (!data.configured) return <CreateLogin />;
  if (!data.authenticated) {
    return signingUp && data.signupOpen
      ? <SignUpScreen auth={data} onLogIn={() => setSigningUp(false)} />
      : <LogInScreen auth={data} onSignUp={() => setSigningUp(true)} />;
  }
  return <>{children}</>;
}
