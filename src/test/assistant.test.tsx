import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AssistantChat } from '@/components/assistant/AssistantChat';
import { SettingsPage } from '@/pages/SettingsPage';

const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'Most capable (default)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'Cheapest' },
];
const settings = (configured: boolean, extra: object = {}) => ({
  apiKey: { configured, source: configured ? 'settings' : null, last4: configured ? '1234' : null },
  model: 'claude-opus-5-5', models: MODELS, notes: '', ...extra,
});

type Handler = (url: string, init?: RequestInit) => unknown;
function serve(handler: Handler) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const out = handler(url, init) as { status?: number; body?: unknown } | undefined;
    return new Response(out?.body === undefined ? null : JSON.stringify(out.body), { status: out?.status ?? 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const renderWith = (ui: React.ReactNode, path = '/') => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></QueryClientProvider>);
};

beforeEach(() => localStorage.clear());

describe('<SettingsPage>', () => {
  const me = (isOwner: boolean) => ({ name: 'Asha', email: 'asha@example.com', isOwner });

  it('shows your account, theme, data and your own INDmoney connection; no Rupa, AI keys or Upstox for other users', async () => {
    const connection = { provider: 'INDmoney MCP', dataSource: 'indmoney', mode: 'live', serverUrl: 'https://mcp.indmoney.com/mcp', authMethod: 'oauth',
      scopes: ['portfolio:read'], status: 'authorization_required', authorized: false, syncInProgress: false, missingConfig: [], lastSync: null,
      lastSuccessfulSyncAt: null, tools: [] };
    serve((url) => (url.includes('/auth') ? { body: me(false) } : url.includes('/connections/indmoney') ? { body: connection } : { status: 404, body: {} }));
    renderWith(<SettingsPage />, '/settings');
    expect(await screen.findByText('asha@example.com')).toBeInTheDocument();
    expect(screen.getByText('Theme')).toBeInTheDocument();
    expect(screen.getByText('Your data')).toBeInTheDocument();
    expect(screen.getByText('Delete account')).toBeInTheDocument();
    // Everyone connects their own INDmoney account.
    expect(screen.getByText('INDmoney')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Connect/ })).toBeInTheDocument();
    expect(screen.queryByText(/Rupa|API key|Upstox/)).not.toBeInTheDocument();
  });

  it('edits your name', async () => {
    const user = userEvent.setup();
    let current = me(false);
    const fetchMock = serve((url, init) => {
      if (url.includes('/auth/name')) current = { ...current, name: JSON.parse(String(init!.body)).name };
      return url.includes('/auth') ? { body: current } : { status: 404, body: {} };
    });
    renderWith(<SettingsPage />, '/settings');
    await user.click(await screen.findByRole('button', { name: 'Edit name' }));
    const field = screen.getByLabelText('Your name');
    expect(field).toHaveValue('Asha');
    await user.clear(field);
    await user.type(field, 'Asha Menon{Enter}');
    expect(await screen.findByText('Asha Menon')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your name')).not.toBeInTheDocument();
    const put = fetchMock.mock.calls.find(([u]) => String(u).includes('/auth/name'));
    expect(put![1]!.method).toBe('PUT');
    expect(JSON.parse(String(put![1]!.body))).toEqual({ name: 'Asha Menon' });
  });

  it('switches between light, dark and system, and remembers it', async () => {
    const user = userEvent.setup();
    serve((url) => (url.includes('/auth') ? { body: me(false) } : { status: 404, body: {} }));
    renderWith(<SettingsPage />, '/settings');
    const group = await screen.findByRole('radiogroup', { name: 'Theme' });
    expect(within(group).getByRole('radio', { name: /System/ })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(group).getByRole('radio', { name: /Dark/ }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('pt.theme')).toBe('dark');
    await user.click(within(group).getByRole('radio', { name: /Light/ }));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('pt.theme')).toBe('light');
  });

  it('shows INDmoney on the owner account', async () => {
    serve((url) => {
      if (url.includes('/auth')) return { body: me(true) };
      if (url.includes('/connections/indmoney')) return { body: { provider: 'INDmoney', status: 'connected', authMethod: 'oauth', authorized: true, lastSuccessfulSyncAt: '2026-12-21T04:00:00Z', lastSync: null, missingConfig: [], scopes: [], serverUrl: 'x', dataSource: 'indmoney' } };
      return { status: 404, body: {} };
    });
    renderWith(<SettingsPage />, '/settings');
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Disconnect/ })).toBeInTheDocument();
    expect(screen.queryByText('Delete account')).not.toBeInTheDocument();
  });
});

describe('<AssistantChat>', () => {
  it('says Rupa isn’t set up yet when the server has no key', async () => {
    const user = userEvent.setup();
    serve(() => ({ body: settings(false) }));
    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    const panel = screen.getByRole('dialog', { name: 'Rupa' });
    expect(await within(panel).findByText(/An AI key needs to be added on the PaisaTrack server/)).toBeInTheDocument();
    expect(within(panel).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
    expect(within(panel).getByRole('textbox', { name: 'Message Rupa' })).toBeDisabled();
  });

  it('expands and shrinks, and remembers the choice the next time it opens', async () => {
    const user = userEvent.setup();
    serve(() => ({ body: settings(true) }));
    const { unmount } = renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    const panel = screen.getByRole('dialog', { name: 'Rupa' });
    expect(panel.className).toContain('w-[min(26rem');
    await user.click(within(panel).getByRole('button', { name: 'Expand Rupa' }));
    expect(panel.className).toContain('w-[min(44rem');
    expect(within(panel).getByRole('button', { name: 'Shrink Rupa' })).toHaveAttribute('aria-pressed', 'true');
    unmount();

    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    const again = screen.getByRole('dialog', { name: 'Rupa' });
    expect(again.className).toContain('w-[min(44rem');
    await user.click(within(again).getByRole('button', { name: 'Shrink Rupa' }));
    expect(again.className).toContain('w-[min(26rem');
  });

  it('sends a note, shows the reply and what changed, sends the history back, and undoes a change', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const fetchMock = serve((url, init) => {
      if (url.endsWith('/settings/assistant')) return { body: settings(true) };
      if (url.endsWith('/assistant/chat')) {
        const { messages } = JSON.parse(String(init!.body));
        sent.push(messages);
        const reply = sent.length === 1 ? 'Added **₹87** for tea.\n- Eating out now ₹1,198 of ₹2,000' : 'Okay.';
        return {
          body: {
            reply,
            messages: [...messages, { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: reply }] }],
            changes: sent.length === 1 ? [{ summary: 'Added ₹87 · Daily Living → Eating out · Union Bank Of India · 2026-11-14', undo: { method: 'DELETE', path: '/budget/transactions/53' } }] : [],
          },
        };
      }
      if (url.endsWith('/budget/transactions/53') && init?.method === 'DELETE') return { status: 204 };
      return { status: 404, body: { error: { message: 'Not found' } } };
    });
    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    const box = await screen.findByRole('textbox', { name: 'Message Rupa' });
    await screen.findByText('How can I help?');
    await user.type(box, '87 for tea union bank{Enter}');

    expect(await screen.findByText('₹87', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('Eating out now ₹1,198 of ₹2,000').tagName).toBe('LI');
    const changes = screen.getByRole('list', { name: 'Changes made' });
    expect(within(changes).getByText(/Added ₹87/)).toBeInTheDocument();
    expect(sent[0]).toEqual([{ role: 'user', content: '87 for tea union bank' }]);

    // The next message carries the whole history back, Claude's blocks unchanged.
    await user.type(box, 'thanks{Enter}');
    await screen.findByText('Okay.');
    expect(sent[1]).toEqual([
      { role: 'user', content: '87 for tea union bank' },
      { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: 'Added **₹87** for tea.\n- Eating out now ₹1,198 of ₹2,000' }] },
      { role: 'user', content: 'thanks' },
    ]);

    await user.click(within(changes).getByRole('button', { name: /^Undo:/ }));
    expect(await within(changes).findByText('Undone')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/budget/transactions/53', expect.objectContaining({ method: 'DELETE' }));

    // New chat clears it.
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.queryByText('Okay.')).not.toBeInTheDocument();
  });

  it('keeps a failed message out of the history so it can be sent again', async () => {
    const user = userEvent.setup();
    let fail = true;
    const sent: unknown[] = [];
    serve((url, init) => {
      if (url.endsWith('/settings/assistant')) return { body: settings(true) };
      const { messages } = JSON.parse(String(init!.body));
      sent.push(messages);
      if (fail) return { status: 502, body: { error: { code: 'unreachable', message: 'Couldn’t reach Anthropic.' } } };
      return { body: { reply: 'Done.', messages: [...messages, { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] }], changes: [] } };
    });
    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    const box = await screen.findByRole('textbox', { name: 'Message Rupa' });
    await screen.findByText('How can I help?');
    await user.type(box, '200 newspaper{Enter}');
    expect(await screen.findByText('Couldn’t reach Anthropic.')).toBeInTheDocument();
    fail = false;
    await user.type(box, '200 newspaper{Enter}');
    await screen.findByText('Done.');
    expect(sent[1]).toEqual([{ role: 'user', content: '200 newspaper' }]);
  });
});

describe('Gemini in the chat', () => {
  const gSettings = (configured: boolean, model: string | null = null) => ({
    ...settings(false), provider: 'gemini',
    gemini: { apiKey: { configured, source: configured ? 'settings' : null, last4: configured ? 'mnop' : null }, model },
  });

  it('sends Gemini-shaped messages with the provider named', async () => {
    const user = userEvent.setup();
    const sent: { provider: string; messages: unknown[] }[] = [];
    serve((url, init) => {
      if (url.endsWith('/settings/assistant')) return { body: gSettings(true, 'gemini-9-flash') };
      const body = JSON.parse(String(init!.body));
      sent.push(body);
      return { body: { provider: 'gemini', reply: 'Added.', messages: [...body.messages, { role: 'model', parts: [{ text: 'Added.' }] }], changes: [] } };
    });
    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    await screen.findByText('How can I help?');
    await user.type(screen.getByRole('textbox', { name: 'Message Rupa' }), '87 tea{Enter}');
    await screen.findByText('Added.');
    expect(sent[0]).toEqual({ provider: 'gemini', messages: [{ role: 'user', parts: [{ text: '87 tea' }] }] });
  });
});

describe('chat attachments', () => {
  it('blocks other file types and sends allowed files with the message', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const bodies: { messages: unknown[]; attachments?: { name: string; data: string }[] }[] = [];
    serve((url, init) => {
      if (url.endsWith('/settings/assistant')) return { body: settings(true) };
      if (url.endsWith('/assistant/chat')) {
        const body = JSON.parse(String(init?.body));
        bodies.push(body);
        return { body: { provider: 'anthropic', reply: 'Read it.', messages: [...body.messages, { role: 'assistant', content: [{ type: 'text', text: 'Read it.' }] }], changes: [] } };
      }
      return { status: 404, body: { error: { message: 'Not found' } } };
    });
    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    await screen.findByText('How can I help?');
    const picker = screen.getByLabelText('Choose files to attach');

    await user.upload(picker, new File(['MZ'], 'setup.exe', { type: 'application/octet-stream' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only PNG, JPG, TXT, PDF and DOCX files are allowed');
    expect(screen.queryByRole('list', { name: 'Files to send' })).not.toBeInTheDocument();

    await user.upload(picker, new File(['tea 87'], 'note.txt', { type: 'text/plain' }));
    expect(await within(await screen.findByRole('list', { name: 'Files to send' })).findByText('note.txt')).toBeInTheDocument();

    // A file can be sent on its own; the chat shows its name and the server gets its bytes.
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Read it.');
    expect(bodies[0].attachments).toEqual([{ name: 'note.txt', data: btoa('tea 87') }]);
    expect(bodies[0].messages).toEqual([{ role: 'user', content: 'Please read the attached file.' }]);
    expect(within(screen.getByRole('list', { name: 'Attached files' })).getByText('note.txt')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Files to send' })).not.toBeInTheDocument();
  });

  it('lets the picker choose PDF and Word files, and attaches them', async () => {
    const user = userEvent.setup(); // the picker's accept list applies here
    serve(() => ({ body: settings(true) }));
    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    await screen.findByText('How can I help?');
    const picker = screen.getByLabelText('Choose files to attach');
    expect(picker.getAttribute('accept')).toContain('application/pdf');
    expect(picker.getAttribute('accept')).toContain('application/vnd.openxmlformats-officedocument.wordprocessingml.document');

    await user.upload(picker, [
      new File(['%PDF-1.4'], 'Statement.PDF', { type: 'application/pdf' }),
      new File(['PK'], 'notes.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
    ]);
    const list = await screen.findByRole('list', { name: 'Files to send' });
    expect(await within(list).findByText('Statement.PDF')).toBeInTheDocument();
    expect(within(list).getByText('notes.docx')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
