import { useQueryClient } from '@tanstack/react-query';
import { LogIn, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AUTH_KEY, useAuth, useCreateLogin, useLogIn } from '@/hooks/useAuth';
import { SIGNED_OUT_EVENT } from '@/lib/api';
import { LogoMark, Tagline, Wordmark } from './Logo';

const field = 'block space-y-1 text-sm font-medium';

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

/** First run: choose the name shown in the app and the password that protects it. */
function CreateLogin() {
  const create = useCreateLogin();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter your name');
    if (password.length < 8) return setError('Use at least 8 characters for the password');
    if (password !== again) return setError('The two passwords don’t match');
    setError(null);
    create.mutate({ name: name.trim(), password });
  };
  return (
    <Shell title="Create your login" hint="PaisaTrack holds your finances. Choose a password so only you can open it on this computer.">
      <form onSubmit={submit} noValidate className="space-y-3">
        <label className={field}>Your name
          <Input className="w-full font-normal" value={name} maxLength={40} autoComplete="name" placeholder="e.g. Harshith" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={field}>Password
          <Input className="w-full font-normal" type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className={field}>Password again
          <Input className="w-full font-normal" type="password" value={again} autoComplete="new-password" onChange={(e) => setAgain(e.target.value)} />
        </label>
        {(error ?? create.error?.message) && <p className="text-sm text-loss-ink" role="alert">{error ?? create.error?.message}</p>}
        <Button type="submit" className="w-full" disabled={create.isPending}><ShieldCheck /> {create.isPending ? 'Creating…' : 'Create login'}</Button>
        <p className="text-center text-xs text-muted">By creating a login you confirm you’re 18 or older and agree to the <a href="/api/legal/privacy" target="_blank" rel="noreferrer" className="font-medium text-brand-ink underline">Privacy Policy</a>.</p>
        <p className="text-xs text-muted">There is no “forgot password”. Keep it somewhere safe, such as a password manager.</p>
      </form>
    </Shell>
  );
}

function LogInScreen({ name }: { name: string | null }) {
  const logIn = useLogIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <Shell title={name ? `Welcome back, ${name}` : 'Welcome back'} hint="Enter your email and password to open PaisaTrack.">
      <form onSubmit={(e) => { e.preventDefault(); if (password) logIn.mutate({ email, password }, { onError: () => setPassword('') }); }} className="space-y-3">
        <label className={field}>Email
          <Input className="w-full font-normal" type="email" value={email} autoComplete="username" autoFocus placeholder="Leave empty if your account has none" onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className={field}>Password
          <Input className="w-full font-normal" type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
        </label>
        {logIn.error && <p className="text-sm text-loss-ink" role="alert">{logIn.error.message}</p>}
        <Button type="submit" className="w-full" disabled={!password || logIn.isPending}><LogIn /> {logIn.isPending ? 'Logging in…' : 'Log in'}</Button>
      </form>
    </Shell>
  );
}

/** Shows the app only to a signed-in user: the create-login screen on first run, the login screen after that. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { data, isLoading, error } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    const signedOut = () => qc.invalidateQueries({ queryKey: AUTH_KEY });
    window.addEventListener(SIGNED_OUT_EVENT, signedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signedOut);
  }, [qc]);

  if (isLoading) return <div className="min-h-screen bg-background" />;
  // The backend can't be reached: let the app render so its own error messages explain what is wrong.
  if (error || !data) return <>{children}</>;
  if (!data.configured) return <CreateLogin />;
  if (!data.authenticated) return <LogInScreen name={data.name} />;
  return <>{children}</>;
}
