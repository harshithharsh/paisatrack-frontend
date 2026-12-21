import { useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Check, FileText, Loader2, Maximize2, MessageSquareText, Minimize2, Plus, SquarePen, Undo2, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useAssistantSettings } from '@/hooks/useAssistant';
import { useAuth } from '@/hooks/useAuth';
import { chatStorageKey as storageKey } from '@/lib/chatStorage';
import { api, ApiError, type AssistantChange, type AssistantProvider, type ChatMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { RupaLogo } from './RupaLogo';



/** The only files the chat takes; anything else is blocked here and again on the server. */
const ALLOWED = ['png', 'jpg', 'jpeg', 'txt', 'pdf', 'docx'];
/** Extensions plus MIME types, so every browser's file picker lets PDF and Word files be chosen. */
const ACCEPT = [
  '.png', '.jpg', '.jpeg', '.txt', '.pdf', '.docx',
  'image/png', 'image/jpeg', 'text/plain', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');
const MAX_FILES = 5;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;

interface Attached { name: string; size: number; data: string }

/** A file's bytes as base64 (without the "data:…;base64," prefix). */
const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

interface Turn {
  role: 'user' | 'assistant';
  text: string;
  /** Names of the files sent with a user message. */
  files?: string[];
  error?: boolean;
  changes?: (AssistantChange & { undone?: boolean })[];
}
interface Saved {
  /** Which provider wrote the history: a conversation can't move between providers. */
  provider?: AssistantProvider;
  /** What the server needs next time (the provider's own message blocks, unchanged). */
  history: ChatMessage[];
  /** What the panel shows. */
  turns: Turn[];
}

function load(account: string): Saved {
  if (!account) return { history: [], turns: [] };
  try {
    localStorage.removeItem('assistant-chat'); // the old key, shared by every account
    const s = JSON.parse(localStorage.getItem(storageKey(account)) ?? 'null');
    if (s && Array.isArray(s.history) && Array.isArray(s.turns)) return s;
  } catch {
    /* storage unavailable or corrupt: start fresh */
  }
  return { history: [], turns: [] };
}
function store(account: string, s: Saved) {
  if (!account) return;
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(s));
  } catch {
    /* storage unavailable: the chat lasts for this visit only */
  }
}

/** Light formatting for replies: **bold**, and lines starting with "- " as bullets. */
function Rich({ text }: { text: string }) {
  const inline = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
    );
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) out.push(<ul key={`u${out.length}`} className="my-1 list-disc space-y-0.5 pl-4">{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>);
    bullets = [];
  };
  text.split('\n').forEach((line) => {
    const m = /^\s*[-•*]\s+(.*)$/.exec(line);
    if (m) return void bullets.push(m[1]);
    flush();
    out.push(line.trim() ? <p key={`p${out.length}`}>{inline(line)}</p> : <div key={`s${out.length}`} className="h-1.5" />);
  });
  flush();
  return <div className="space-y-0.5">{out}</div>;
}

const EXAMPLES = ['What is left to spend this month?', 'Are we on track with our goals?', 'Is there any risk I should know about?'];

/** A floating button that opens a chat with the assistant, which records transactions and answers budget questions. */
const EXPANDED_KEY = 'pt.rupa.expanded';

export function AssistantChat() {
  const auth = useAuth();
  const account = auth.data?.authenticated ? (auth.data.email ?? auth.data.name ?? '') : '';
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(() => localStorage.getItem(EXPANDED_KEY) === '1');
  useEffect(() => localStorage.setItem(EXPANDED_KEY, expanded ? '1' : '0'), [expanded]);
  const [chat, setChat] = useState<Saved>(() => load(account));
  // Another account signed in on this page: show that account's own chat, never the previous one.
  const [shownFor, setShownFor] = useState(account);
  if (shownFor !== account) {
    setShownFor(account);
    setChat(load(account));
  }
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [files, setFiles] = useState<Attached[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const addFiles = async (picked: File[]) => {
    setFileError(null);
    const next = [...files];
    for (const f of picked) {
      const ext = /\.([a-z0-9]+)$/i.exec(f.name)?.[1]?.toLowerCase() ?? '';
      if (!ALLOWED.includes(ext)) { setFileError(`“${f.name}” can’t be attached. Only PNG, JPG, TXT, PDF and DOCX files are allowed.`); continue; }
      if (f.size === 0) { setFileError(`“${f.name}” is empty.`); continue; }
      if (f.size > MAX_FILE_BYTES) { setFileError(`“${f.name}” is too big. Each file can be up to 4 MB.`); continue; }
      if (next.length >= MAX_FILES) { setFileError(`Attach at most ${MAX_FILES} files at a time.`); break; }
      if (next.reduce((a, x) => a + x.size, 0) + f.size > MAX_TOTAL_BYTES) { setFileError('Those files are too big together. Attach up to 8 MB at a time.'); break; }
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      try {
        next.push({ name: f.name, size: f.size, data: await toBase64(f) });
      } catch {
        setFileError(`“${f.name}” couldn’t be read.`);
      }
    }
    setFiles(next);
  };
  const settings = useAssistantSettings();
  const qc = useQueryClient();
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const provider = settings.data?.provider ?? 'anthropic';
  const configured = settings.data ? (provider === 'gemini' ? settings.data.gemini.apiKey.configured : settings.data.apiKey.configured) : undefined;

  useEffect(() => store(shownFor, chat), [shownFor, chat]);
  useEffect(() => {
    if (open) {
      bottom.current?.scrollIntoView?.({ block: 'end' });
      input.current?.focus();
    }
  }, [open, chat.turns.length, pending]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const send = async (message = text) => {
    const sending = files;
    const msg = message.trim() || (sending.length ? (sending.length === 1 ? 'Please read the attached file.' : 'Please read the attached files.') : '');
    if (!msg || pending) return;
    setText('');
    setFiles([]);
    setFileError(null);
    // After switching provider in Settings, the old conversation can't continue: start fresh (the screen keeps it).
    const prior = chat.provider && chat.provider !== provider ? [] : chat.history;
    const userMessage: ChatMessage = provider === 'gemini' ? { role: 'user', parts: [{ text: msg }] } : { role: 'user', content: msg };
    const history: ChatMessage[] = [...prior, userMessage];
    setChat((c) => ({ ...c, turns: [...c.turns, { role: 'user', text: msg, ...(sending.length ? { files: sending.map((f) => f.name) } : {}) }] }));
    setPending(true);
    try {
      const res = await api.chat(provider, history, sending.map(({ name, data }) => ({ name, data })));
      setChat((c) => ({ provider: res.provider, history: res.messages, turns: [...c.turns, { role: 'assistant', text: res.reply, changes: res.changes }] }));
      if (res.changes.length) qc.invalidateQueries();
    } catch (err) {
      const code = err instanceof ApiError ? (err.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
      if (code === 'no_api_key' || code === 'bad_api_key' || code === 'provider_changed') qc.invalidateQueries({ queryKey: ['assistant-settings'] });
      // The failed message stays on screen but not in the history, so you can simply send it again.
      setChat((c) => ({ ...c, turns: [...c.turns, { role: 'assistant', text: (err as Error).message, error: true }] }));
    } finally {
      setPending(false);
    }
  };

  const undo = async (turn: number, index: number) => {
    const change = chat.turns[turn].changes?.[index];
    if (!change?.undo || change.undone) return;
    try {
      await api.undoChange(change.undo);
      setChat((c) => ({
        ...c,
        turns: c.turns.map((t, i) => (i !== turn ? t : { ...t, changes: t.changes?.map((ch, j) => (j === index ? { ...ch, undone: true } : ch)) })),
      }));
      qc.invalidateQueries();
    } catch (err) {
      setChat((c) => ({ ...c, turns: [...c.turns, { role: 'assistant', text: `Couldn’t undo: ${(err as Error).message}`, error: true }] }));
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-label="Rupa"
          className={cn(
            'fixed bottom-[8.5rem] right-4 z-[55] flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl sm:bottom-20 sm:right-6',
            expanded
              ? 'h-[min(48rem,calc(100dvh-13rem))] w-[min(44rem,calc(100vw-2rem))] sm:h-[min(48rem,calc(100dvh-7rem))]'
              : 'h-[min(38rem,calc(100dvh-13rem))] w-[min(26rem,calc(100vw-2rem))] sm:h-[min(38rem,calc(100dvh-7rem))]',
          )}
        >
          <header className="flex items-center gap-2 px-4 py-3">
            <RupaLogo className="size-7" />
            <h2 className="text-base font-semibold tracking-tight">Rupa</h2>
            <span className="ml-auto flex items-center gap-1">
              {chat.turns.length > 0 && (
                <button type="button" onClick={() => setChat({ history: [], turns: [] })} title="New chat" aria-label="New chat"
                  className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-background hover:text-ink">
                  <SquarePen className="size-4" />
                </button>
              )}
              <button type="button" onClick={() => setExpanded((e) => !e)} title={expanded ? 'Shrink' : 'Expand'}
                aria-label={expanded ? 'Shrink Rupa' : 'Expand Rupa'} aria-pressed={expanded}
                className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-background hover:text-ink">
                {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
              <button type="button" onClick={() => setOpen(false)} title="Close" aria-label="Close Rupa"
                className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-background hover:text-ink">
                <X className="size-4" />
              </button>
            </span>
          </header>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm" aria-live="polite">
            {settings.data && !configured && (
              <div className="rounded-lg border border-border bg-background/60 p-3 text-sm">
                Rupa isn’t set up yet. An AI key needs to be added on the PaisaTrack server before you can chat.
              </div>
            )}
            {chat.turns.length === 0 && configured && (
              <div className="flex min-h-[calc(100%-0.75rem)] flex-col justify-end gap-5">
                <div className="flex flex-1 flex-col items-center justify-center gap-4 pt-6 text-center">
                  <RupaLogo className="size-14" />
                  <p className="text-xl font-semibold tracking-tight text-ink">How can I help?</p>
                </div>
                <ul className="space-y-1" aria-label="Suggestions">
                  {EXAMPLES.map((ex) => (
                    <li key={ex}>
                      <button type="button" onClick={() => { setText(ex); input.current?.focus(); }}
                        className="group flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left text-sm text-ink hover:bg-background">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted group-hover:text-ink">
                          <MessageSquareText className="size-4" />
                        </span>
                        {ex}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="text-center text-[11px] leading-snug text-muted">Rupa shares insights from your own numbers. It is not investment, tax or legal advice, and PaisaTrack is not a SEBI-registered investment adviser.</p>
              </div>
            )}
            {chat.turns.map((t, i) =>
              t.role === 'user' ? (
                <div key={i} className="ml-8 whitespace-pre-wrap rounded-xl rounded-br-sm bg-navy px-3 py-2 text-white">
                  {t.files && t.files.length > 0 && (
                    <ul className="mb-1.5 space-y-1" aria-label="Attached files">
                      {t.files.map((name) => (
                        <li key={name} className="flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-xs">
                          <FileText className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{name}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {t.text}
                </div>
              ) : (
                <div key={i} className="mr-6 space-y-2">
                  <div className={cn('rounded-xl rounded-bl-sm px-3 py-2', t.error ? 'bg-loss-soft text-loss-ink' : 'bg-background')}>
                    {t.error ? t.text : <Rich text={t.text} />}
                  </div>
                  {t.changes && t.changes.length > 0 && (
                    <ul className="space-y-1" aria-label="Changes made">
                      {t.changes.map((c, j) => (
                        <li key={j} className={cn('flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-xs', c.undone && 'opacity-60')}>
                          <Check className="size-3.5 shrink-0 text-gain-ink" aria-hidden />
                          <span className={cn('min-w-0 flex-1', c.undone && 'line-through')}>{c.summary}</span>
                          {c.undo && (c.undone ? (
                            <span className="shrink-0 text-muted">Undone</span>
                          ) : (
                            <button type="button" onClick={() => void undo(i, j)} aria-label={`Undo: ${c.summary}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-muted hover:bg-background hover:text-ink">
                              <Undo2 className="size-3" /> Undo
                            </button>
                          ))}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ),
            )}
            {pending && (
              <div className="mr-6 inline-flex items-center gap-2 rounded-xl bg-background px-3 py-2 text-muted">
                <Loader2 className="size-3.5 animate-spin" /> Working on it…
              </div>
            )}
            <div ref={bottom} />
          </div>

          {/* The message box: what you type on top, attach on the left and send on the right underneath. */}
          <form
            onSubmit={(e) => { e.preventDefault(); void send(); }}
            className="m-3 mt-1 rounded-2xl border border-border bg-surface shadow-sm focus-within:border-brand/50 focus-within:ring-2 focus-within:ring-brand/20"
          >
            {(files.length > 0 || fileError) && (
              <div className="space-y-1.5 px-3 pt-3">
                {files.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5" aria-label="Files to send">
                    {files.map((f) => (
                      <li key={f.name + f.size} className="flex max-w-full items-center gap-1.5 rounded-md border border-border bg-background/60 py-1 pl-2 pr-1 text-xs">
                        <FileText className="size-3.5 shrink-0 text-muted" aria-hidden />
                        <span className="truncate">{f.name}</span>
                        <button type="button" onClick={() => setFiles((all) => all.filter((x) => x !== f))} aria-label={`Remove ${f.name}`}
                          className="flex size-5 shrink-0 items-center justify-center rounded text-muted hover:bg-background hover:text-ink">
                          <X className="size-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {fileError && <p className="text-xs text-loss-ink" role="alert">{fileError}</p>}
              </div>
            )}
            <textarea
              ref={input}
              rows={Math.min(4, Math.max(1, text.split('\n').length))}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={configured ? 'Ask, or tell me what you spent or received' : 'Rupa isn’t set up yet'}
              disabled={!configured}
              aria-label="Message Rupa"
              className="block max-h-28 w-full resize-none bg-transparent px-4 pb-1 pt-3 text-sm text-ink placeholder:text-muted focus:outline-none disabled:opacity-60"
            />
            <div className="flex items-center justify-between px-2 pb-2">
              <input
                ref={picker}
                type="file"
                multiple
                accept={ACCEPT}
                className="hidden"
                aria-label="Choose files to attach"
                onChange={(e) => {
                  void addFiles([...(e.target.files ?? [])]);
                  e.target.value = '';
                }}
              />
              <button type="button" onClick={() => picker.current?.click()} disabled={!configured || pending}
                aria-label="Attach a file" title="Attach a file: PNG, JPG, TXT, PDF or DOCX, up to 4 MB each"
                className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-background hover:text-ink disabled:opacity-40">
                <Plus className="size-5" />
              </button>
              <button type="submit" disabled={(!text.trim() && files.length === 0) || pending || !configured} aria-label="Send"
                className="flex size-8 items-center justify-center rounded-lg bg-navy text-white disabled:bg-background disabled:text-muted">
                <ArrowUp className="size-4" />
              </button>
            </div>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Hide Rupa' : 'Open Rupa'}
        aria-expanded={open}
        title="Rupa, your AI assistant"
        className="fixed bottom-[4.5rem] right-4 z-[55] flex size-12 items-center justify-center rounded-full bg-navy text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/40 sm:bottom-6 sm:right-6"
      >
        {open ? <X className="size-5" /> : <RupaLogo plain className="size-8" />}
      </button>
    </>
  );
}
