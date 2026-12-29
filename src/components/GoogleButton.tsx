import { useEffect, useRef, useState } from 'react';
import { apiUrl } from '@/lib/api';
import { useAuth, useGoogleSignIn } from '@/hooks/useAuth';

/** Google Identity Services, loaded once from Google when a sign-in screen first needs it. */
interface GoogleId {
  initialize: (o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: 'popup'; auto_select?: boolean }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

const SCRIPT = 'https://accounts.google.com/gsi/client';
let loading: Promise<GoogleId> | null = null;
function loadGoogle(): Promise<GoogleId> {
  loading ??= new Promise((resolve, reject) => {
    const ready = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('Google sign-in didn’t load')));
    if (window.google?.accounts?.id) return ready();
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      loading = null;
      reject(new Error('Google sign-in couldn’t load. Check your connection.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** The web's Google client ID (public, from VITE_GOOGLE_CLIENT_ID). Without it the Google button isn't shown. */
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

/**
 * "or · Continue with Google": Google's own button. It hands back an ID token, which the server checks with Google
 * before signing in (same as the phone). Shown only when the server has Google sign-in on and this app has a client ID.
 * On an invite-only server a new person's invite code goes along.
 */
export function GoogleSignIn({ inviteCode, signUp, needsConsent }: {
  inviteCode?: string;
  /** "Sign up with Google" on the create-account screen. */
  signUp?: boolean;
  /** On the sign-up screen: the consent box must be ticked first (this says why when it isn't). */
  needsConsent?: () => string | null;
}) {
  const { data: auth } = useAuth();
  const google = useGoogleSignIn();
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  // Google calls back once, from its own popup: read the latest invite code and consent then.
  const latest = useRef({ inviteCode, needsConsent });
  latest.current = { inviteCode, needsConsent };
  const enabled = !!auth?.googleEnabled && !!GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!enabled || !box.current) return;
    let cancelled = false;
    loadGoogle()
      .then((id) => {
        if (cancelled || !box.current) return;
        id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: 'popup',
          auto_select: false,
          callback: ({ credential }) => {
            if (!credential) return setError('Google sign-in didn’t go through. Try again.');
            const missing = latest.current.needsConsent?.();
            if (missing) return setError(missing);
            setError(null);
            const code = latest.current.inviteCode?.trim();
            google.mutate({ idToken: credential, consent: true, ...(code ? { inviteCode: code } : {}) });
          },
        });
        id.renderButton(box.current, {
          type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular', logo_alignment: 'center',
          text: signUp ? 'signup_with' : 'continue_with', width: box.current.clientWidth || 320,
        });
      })
      .catch((err: Error) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
    // google.mutate is stable; the button is drawn once per screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, signUp]);

  if (!enabled) return null;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <div ref={box} className="flex min-h-[44px] w-full justify-center" aria-busy={google.isPending} />
      {google.isPending && <p className="text-center text-sm text-muted">Signing in with Google…</p>}
      {(error ?? google.error?.message) && <p className="text-sm text-loss-ink" role="alert">{error ?? google.error?.message}</p>}
      {!needsConsent && (
        <p className="text-center text-xs text-muted">
          New here? Continuing with Google creates an account; by doing so you agree to the{' '}
          <a href={apiUrl('/legal/privacy')} target="_blank" rel="noreferrer" className="font-medium text-brand-ink underline">Privacy Policy</a>.
        </p>
      )}
    </div>
  );
}
