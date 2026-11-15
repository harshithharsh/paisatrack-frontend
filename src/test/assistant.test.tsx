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

describe('<SettingsPage> tabs', () => {
  it('opens on Data connections and switches to Assistant', async () => {
    const user = userEvent.setup();
    // Connection endpoints are unavailable here; the Data connections tab shows its error state.
    serve((url) => (url.includes('/settings/assistant') ? { body: settings(false) } : { status: 503, body: { error: { message: 'Unavailable' } } }));
    renderWith(<SettingsPage />, '/settings');
    expect(screen.getByRole('tab', { name: 'Data connections' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: 'Rupa' }));
    expect(screen.getByRole('tab', { name: 'Rupa' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Not set')).toBeInTheDocument();
  });
});

describe('<SettingsPage>', () => {
  it('saves the API key without ever showing it, and changes the model', async () => {
    const user = userEvent.setup();
    let current = settings(false);
    const fetchMock = serve((url, init) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        current = body.apiKey ? settings(true) : body.model ? { ...current, model: body.model } : current;
        return { body: current };
      }
      return { body: current };
    });
    renderWith(<SettingsPage />, '/settings?tab=assistant');
    expect(await screen.findByText('Not set')).toBeInTheDocument();
    const field = screen.getByLabelText('Anthropic API key');
    expect(field).toHaveAttribute('type', 'password');
    await user.type(field, 'sk-ant-test-key-1234');
    await user.click(screen.getByRole('button', { name: /Save key/ }));
    expect(await screen.findByText(/Set · ends in 1234/)).toBeInTheDocument();
    expect(field).toHaveValue('');
    expect(JSON.parse(String(fetchMock.mock.calls.find((c) => c[1]?.method === 'PUT')![1]!.body))).toEqual({ apiKey: 'sk-ant-test-key-1234' });

    await user.selectOptions(screen.getByRole('combobox'), 'claude-haiku-5-5');
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)![1]!.body))).toEqual({ model: 'claude-haiku-5-5' });
  });
});

describe('<AssistantChat>', () => {
  it('points to Settings when there is no key', async () => {
    const user = userEvent.setup();
    serve(() => ({ body: settings(false) }));
    renderWith(<AssistantChat />);
    await user.click(screen.getByRole('button', { name: 'Open Rupa' }));
    const panel = screen.getByRole('dialog', { name: 'Rupa' });
    expect(await within(panel).findByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(within(panel).getByRole('textbox', { name: 'Message Rupa' })).toBeDisabled();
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

describe('Gemini in Settings and the chat', () => {
  const gSettings = (configured: boolean, model: string | null = null) => ({
    ...settings(false), provider: 'gemini',
    gemini: { apiKey: { configured, source: configured ? 'settings' : null, last4: configured ? 'mnop' : null }, model },
  });

  it('switches provider, saves the Gemini key, and lists models from Google', async () => {
    const user = userEvent.setup();
    let current: object = settings(false);
    const puts: unknown[] = [];
    serve((url, init) => {
      if (url.endsWith('/gemini-models')) return { body: { models: [{ id: 'gemini-9-flash', label: 'Gemini 9 Flash' }, { id: 'gemini-9-pro', label: 'Gemini 9 Pro' }], model: 'gemini-9-flash' } };
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        puts.push(body);
        current = body.provider ? gSettings(false) : body.geminiApiKey ? gSettings(true, 'gemini-9-flash') : current;
      }
      return { body: { gemini: { apiKey: { configured: false, source: null, last4: null }, model: null }, ...current } };
    });
    renderWith(<SettingsPage />, '/settings?tab=assistant');
    await user.click(await screen.findByRole('button', { name: 'Gemini' }));
    const field = await screen.findByLabelText('Gemini API key');
    expect(screen.getByText(/free tier has daily limits/)).toBeInTheDocument();
    await user.type(field, 'AIzaSyTestKey0123456789abcdefghijklmnop');
    await user.click(screen.getByRole('button', { name: /Save key/ }));
    expect(await screen.findByText(/Set · ends in mnop/)).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: 'Gemini 9 Pro' })).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveValue('gemini-9-flash');
    expect(puts).toEqual([{ provider: 'gemini' }, { geminiApiKey: 'AIzaSyTestKey0123456789abcdefghijklmnop' }]);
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
});
