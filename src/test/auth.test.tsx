import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthGate } from '@/components/AuthGate';
import { UserMenu } from '@/components/UserMenu';

type State = { configured: boolean; authenticated: boolean; name: string | null };
function serve(initial: State) {
  let state = initial;
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, body });
    if (url.endsWith('/auth/setup')) state = { configured: true, authenticated: true, name: body.name };
    else if (url.endsWith('/auth/login')) {
      if (body.password !== 'right-test-phrase') return new Response(JSON.stringify({ error: { code: 'wrong_password', message: 'That password isn’t right.' } }), { status: 401 });
      state = { ...state, authenticated: true };
    } else if (url.endsWith('/auth/logout')) state = { ...state, authenticated: false };
    else if (!url.endsWith('/auth/me')) return new Response('{}', { status: 503 });
    return new Response(JSON.stringify(state));
  }));
  return calls;
}
const renderGate = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter><AuthGate><UserMenu /><p>the app</p></AuthGate></MemoryRouter>
    </QueryClientProvider>,
  );
};

describe('login', () => {
  it('asks you to create a login on first run, then opens the app with your name', async () => {
    const user = userEvent.setup();
    const calls = serve({ configured: false, authenticated: false, name: null });
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Create your login' })).toBeInTheDocument();
    expect(screen.queryByText('the app')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Your name'), 'Harshith');
    await user.type(screen.getByLabelText('Password'), 'right-test-phrase');
    await user.type(screen.getByLabelText('Password again'), 'different');
    await user.click(screen.getByRole('button', { name: 'Create login' }));
    expect(screen.getByRole('alert')).toHaveTextContent('don’t match');

    await user.clear(screen.getByLabelText('Password again'));
    await user.type(screen.getByLabelText('Password again'), 'right-test-phrase');
    await user.click(screen.getByRole('button', { name: 'Create login' }));
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Account: Harshith' })).toBeInTheDocument();
    expect(calls.find((c) => c.url.endsWith('/auth/setup'))?.body).toEqual({ name: 'Harshith', password: 'right-test-phrase', consent: true });
  });

  it('shows the login screen when signed out, rejects a wrong password, and logs out from the menu', async () => {
    const user = userEvent.setup();
    serve({ configured: true, authenticated: false, name: 'Harshith' });
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Welcome back, Harshith' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Password'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('isn’t right');

    await user.type(screen.getByLabelText('Password'), 'right-test-phrase');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('the app')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Account: Harshith' }));
    expect(screen.getByRole('menuitem', { name: 'Refresh data' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back, Harshith' })).toBeInTheDocument();
    expect(screen.queryByText('the app')).not.toBeInTheDocument();
  });

  it('sends the email with the password when one is typed, and the password alone when it is left empty', async () => {
    const user = userEvent.setup();
    const calls = serve({ configured: true, authenticated: false, name: null });
    renderGate();
    await screen.findByRole('heading', { name: 'Welcome back' });
    await user.type(screen.getByLabelText('Password'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    await screen.findByRole('alert');
    expect(calls.filter((c) => c.url.endsWith('/auth/login')).at(-1)?.body).toEqual({ password: 'nope' });

    await user.type(screen.getByLabelText('Email'), 'me@example.test');
    await user.type(screen.getByLabelText('Password'), 'right-test-phrase');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(calls.filter((c) => c.url.endsWith('/auth/login')).at(-1)?.body).toEqual({ email: 'me@example.test', password: 'right-test-phrase' });
  });
});
