export type DataSource = 'indmoney' | 'mock';

export interface Holding {
  id: string;
  assetName: string;
  assetType: string;
  symbol: string | null;
  broker: string | null;
  currency: string;
  currencyAssumed: boolean;
  quantity: number | null;
  investedAmount: number | null;
  currentValue: number | null;
  profitLoss: number | null;
  returnPct: number | null;
  /** Change since the previous trading day, as INDmoney reports it. */
  dayChange?: number | null;
  /** 'manual' for investments added by hand in this app. */
  source?: 'indmoney' | 'manual' | 'upstox';
  /** Hand-added fixed deposits: the terms and the figures worked out from them. */
  deposit?: DepositInfo;
}

/** Fixed deposit terms: start (optional), maturity date (YYYY-MM-DD) and interest rate, % a year. */
export interface DepositTerms {
  startDate: string | null;
  maturityDate: string;
  interestRate: number;
}
export interface DepositInfo extends DepositTerms {
  termDays: number | null;
  /** 0 or less once it has matured. */
  daysToMaturity: number;
  /** Estimated amount at maturity; null without the invested amount or start date. */
  maturityValue: number | null;
  valueToday: number | null;
}

/** Totals over financial assets only (real estate and vehicles excluded). */
export interface FinancialTotals {
  totalCurrentValue: number | null;
  totalInvested: number | null;
  totalProfitLoss: number | null;
  /** Absolute return since purchase, not per year. */
  returnPct: number | null;
  withCurrentValue: number;
  withCostBasis: number;
}

export interface Summary {
  currency: 'INR';
  holdingsCount: number;
  totalCurrentValue: number | null;
  totalInvested: number | null;
  totalProfitLoss: number | null;
  returnPct: number | null;
  coverage: { withCurrentValue: number; withCostBasis: number; excludedOtherCurrency: number };
  netWorth: { value: number; source: string; assets?: number; liabilities?: number } | null;
  financial?: FinancialTotals | null;
  dayChange?: number | null;
  dayChangePct?: number | null;
  /** How many holdings report a day change. */
  dayChangeCoverage?: number;
  /** Hand-entered investments included in the totals (INDmoney's net worth does not include them). */
  manual?: { count: number; currentValue: number };
  /** Debts you added; the dashboard adds these to INDmoney's liabilities. */
  manualLiabilities?: { count: number; total: number };
  /** Bank, cash and wallet balances from the Budget page, included in net worth's assets. */
  accounts?: { count: number; total: number };
  liabilities: { value: number; source: string } | null;
}

interface Envelope {
  available: boolean;
  reason?: string;
  dataSource: DataSource;
  asOf?: string;
}

export interface SummaryResponse extends Envelope {
  summary?: Summary;
  notes?: string[];
}
export interface HoldingsResponse extends Envelope {
  holdings: Holding[];
}
export interface AllocationSlice {
  assetType: string;
  currentValue: number;
  percentage: number;
  holdingsCount: number;
}
export interface AllocationResponse extends Envelope {
  basis?: string;
  allocation: AllocationSlice[];
}
export interface PerformancePoint {
  capturedAt: string;
  totalCurrentValue: number | null;
  totalInvested: number | null;
  totalProfitLoss: number | null;
  /** Everything except real estate and vehicles. */
  financialCurrentValue?: number | null;
  /** null for syncs made before financial totals were recorded. */
  financialInvested?: number | null;
}
export interface PerformanceResponse extends Envelope {
  source: string;
  note: string;
  points: PerformancePoint[];
}

export interface Liability {
  id: string;
  kind: 'loan' | 'credit_card' | 'other';
  name: string;
  detail: string | null;
  amount: number | null;
  dueDate: string | null;
  /** 'manual' for debts you added; absent means INDmoney reported it. */
  source?: 'manual';
  manualId?: number;
  /** Your own loan marked Closed: amount is 0 (counts ₹0) and this is the amount you had typed. */
  typedAmount?: number;
  /** Loans only: your own label, 'active' until you change it; statusKey is what to send to change it. */
  status?: LoanStatus;
  statusKey?: string;
  /** Loans only, what you set yourself: how much was borrowed, the type you typed, and interest (% a year). */
  loanAmount?: number | null;
  loanType?: string | null;
  interestRate?: number | null;
  /** A synced loan whose outstanding you changed: INDmoney's own figure. */
  reportedAmount?: number | null;
}
/** What you can set on a loan. null clears a field; a field left out is kept. Outstanding is for synced loans. */
export interface LoanEditInput {
  key: string;
  loanAmount?: number | null;
  loanType?: string | null;
  interestRate?: number | null;
  outstanding?: number | null;
}
export type LoanStatus = 'active' | 'closing_soon' | 'closed' | 'overdue';
export type ManualLiabilityKind = 'loan' | 'credit_card' | 'other';
export interface ManualLiabilityInput {
  name: string;
  kind: ManualLiabilityKind;
  lender: string | null;
  amount: number;
  dueDate: string | null;
}
export interface ManualLiability extends ManualLiabilityInput {
  id: number;
  createdAt: string;
  updatedAt: string;
}
export interface LiabilitiesResponse extends Envelope {
  source?: 'reported_by_indmoney';
  total?: number | null;
  loansTotal?: number | null;
  creditCardsTotal?: number | null;
  /** Combined totals above include your own entries; these keep the sources apart. */
  otherTotal?: number | null;
  reportedTotal?: number | null;
  reportedItemsTotal?: number | null;
  manualTotal?: number;
  /** What was borrowed across loans with a loan amount; null when none has one. */
  loanAmountTotal?: number | null;
  items: Liability[];
}

export interface ManualInvestmentInput {
  name: string;
  assetType: string;
  quantity: number | null;
  investedAmount: number | null;
  currentValue: number;
  /** Omitted on an edit keeps the current terms; null removes them. */
  deposit?: DepositTerms | null;
}
export interface ManualInvestment extends ManualInvestmentInput {
  id: number;
  createdAt: string;
  updatedAt: string;
}

export interface GoalHolding {
  key: string;
  name: string;
  assetType: string;
}
/** A loan or card a pay-off goal clears. key: 'indmoney:<kind>:<name>' or 'manual:<id>'. */
export interface GoalLiability {
  key: string;
  name: string;
  kind: 'loan' | 'credit_card' | 'other';
}
export interface Debt extends GoalLiability {
  source: 'indmoney' | 'manual';
  amount: number | null;
}
/** 'save' builds up assets to a target; 'payoff' clears linked debts; 'receive' collects money owed to you on Budget income lines. */
export type GoalKind = 'save' | 'payoff' | 'receive';
/** One month of a 'receive' goal; received is null for months that haven't come yet. */
export interface GoalScheduleMonth { month: string; planned: number; received: number | null }
export interface GoalInput {
  name: string;
  kind: GoalKind;
  /** For pay-off goals the server sets this to what the debts owe when the goal starts. */
  targetAmount: number;
  targetDate: string;
  assetTypes: string[];
  /** Specific holdings that count, in addition to whole asset types. */
  holdings: GoalHolding[];
  /** Pay-off goals: the debts to clear. */
  liabilities: GoalLiability[];
  /** Pay-off goals: Budget lines that pay the debts each month. */
  budgetItemIds: number[];
}
export interface GoalBudgetLink {
  lines: { id: number; name: string; planned: number; paidThisMonth: number }[];
  planned: number;
  paidThisMonth: number;
}
export type GoalStatus = 'achieved' | 'on_track' | 'behind' | 'past_target_date' | 'no_data' | 'closed' | 'paused';
export interface GoalProgress extends GoalInput {
  id: number;
  createdAt: string;
  updatedAt: string;
  currentAmount: number | null;
  progressPct: number | null;
  remainingAmount: number | null;
  monthsLeft: number | null;
  monthlyNeeded: number | null;
  status: GoalStatus;
  missingAssetTypes: string[];
  missingHoldings: string[];
  /** Pay-off goals: still owed on the linked debts. currentAmount is what has been paid off. */
  outstandingAmount: number | null;
  missingLiabilities: string[];
  budget: GoalBudgetLink | null;
  /** Receive goals: every month from the start to the target date. */
  schedule?: GoalScheduleMonth[];
  startAmount: number | null;
  startDate: string;
  closedAt: string | null;
  closedAmount: number | null;
  /** false = switched off (paused). */
  enabled: boolean;
  /** Where a straight line from the start amount to the target says you should be today. */
  expectedAmount: number | null;
  expectedPct: number | null;
  shortfall: number | null;
}
export interface GoalsResponse {
  dataSource: DataSource;
  asOf: string | null;
  basis: string;
  goals: GoalProgress[];
  overlappingAssetTypes: string[];
  availableAssetTypes: { assetType: string; currentValue: number }[];
  availableHoldings: { key: string; name: string; assetType: string; broker: string | null; currentValue: number }[];
  availableLiabilities: Debt[];
  /** Expense Budget lines a pay-off goal can link, Debt Repayment ones first. */
  availableBudgetLines: { id: number; name: string; planned: number; category: string; kind?: 'income' | 'expense' }[];
}

export interface ToolInfo {
  name: string;
  description: string | null;
  inputSchema: unknown;
  usedForSync: boolean;
}

export type ConnectionState =
  | 'connected'
  | 'authorized'
  | 'authorization_required'
  | 'not_configured'
  | 'error'
  | 'mock';

export interface ConnectionResponse {
  provider: string;
  dataSource: DataSource;
  mode: 'live' | 'mock';
  serverUrl: string;
  authMethod: 'oauth' | 'static_token' | 'mock' | 'not_configured';
  scopes: string[];
  status: ConnectionState;
  authorized: boolean;
  syncInProgress: boolean;
  missingConfig: string[];
  lastSync: {
    id: number;
    status: 'running' | 'success' | 'partial' | 'failed';
    startedAt: string;
    finishedAt: string | null;
    error: string | null;
    warnings: string[];
    report: { holdingsFound: number; duplicatesRemoved: number; mergedLots: number; unmappedFields: string[] } | null;
  } | null;
  lastSuccessfulSyncAt: string | null;
  tools: ToolInfo[];
}

export interface UpstoxStatus {
  provider: 'Upstox';
  configured: boolean;
  tokenExpiresAt: string | null;
  /** synced: a copy is stored and every sync uses it; Upstox itself is only called by "Sync once". */
  status: 'not_configured' | 'configured' | 'synced';
  snapshot: { fetchedAt: string; holdings: number } | null;
  lastSync: { at: string | null; status: 'ok'; holdings: number; replaced: number; added?: number; snapshotAt?: string | null; error: string | null } | null;
  endpoint: string;
}
export interface UpstoxSyncOnce {
  ok: boolean;
  holdings?: number;
  fetchedAt?: string;
  refreshed?: boolean;
  error?: { code: string; message: string };
}

export interface TestResponse {
  ok: boolean;
  latencyMs: number;
  toolCount?: number;
  tools?: ToolInfo[];
  error?: { code: string; message: string };
}

export interface RefreshResponse {
  ok: boolean;
  sync?: { id: number; status: string; error: string | null; warnings: string[]; finishedAt: string | null };
  error?: { code: string; message: string };
}

export type BudgetKind = 'income' | 'expense';
export interface BudgetLine {
  id: number;
  categoryId: number;
  name: string;
  planned: number;
  note: string | null;
  position: number;
  /** Sum of this month's transactions on the line. */
  actual: number;
  count: number;
}
export interface BudgetCategoryView {
  id: number;
  name: string;
  kind: BudgetKind;
  position: number;
  items: BudgetLine[];
  planned: number;
  /** Sum of this month's transactions in the category, with or without a line. */
  actual: number;
  count: number;
  /** Transactions recorded against the category without a line. */
  unassigned: number;
}
export type AccountKind = 'bank' | 'credit_card' | 'cash' | 'wallet' | 'other';
export interface AccountRef {
  kind: AccountKind;
  name: string;
}
/** Totals are always in INR; USD is kept alongside for dollar entries and wallets. */
/** An ISO currency code: INR, USD, SGD, EUR… (every code the backend knows). */
export type Currency = string;

export type RecurringDirection = 'out' | 'in';
export interface RecurringPayment { month: string; date: string; amount: number }
/** A monthly payment out or in, as it stands in one month. */
export interface RecurringItem {
  id: number;
  direction: RecurringDirection;
  name: string;
  amount: number;
  day: number;
  dueDate: string;
  paid: RecurringPayment | null;
  overdue: boolean;
  streak: number;
  count: number;
  total: number;
}
export interface RecurringInput { name: string; amount: number; day: number }

export type StrengthBand = 'strong' | 'good' | 'fair' | 'weak';
export interface StrengthPart {
  key: 'savings' | 'cushion' | 'debt' | 'cards' | 'bills' | 'growth' | 'goals';
  label: string;
  weight: number;
  points: number | null;
  share: number | null;
  value: string;
  note: string;
}
/** PaisaTrack's 0–100 Strength Score, its seven parts, and last month's score. */
export interface Strength {
  score: number | null;
  band: StrengthBand | null;
  parts: StrengthPart[];
  month: string;
  previous: number | null;
  previousMonth: string;
}
export interface BudgetTransactionInput {
  date: string;
  /** INR. For a dollar entry the server works it out from foreignAmount × fxRate. */
  amount: number;
  currency: Currency;
  foreignAmount: number | null;
  /** INR per dollar used for this entry. */
  fxRate: number | null;
  categoryId: number;
  itemId: number | null;
  account: AccountRef | null;
  description: string | null;
}
export interface BudgetTransaction extends BudgetTransactionInput {
  id: number;
  createdAt: string;
}
/** Money moved between two of your own accounts (a card bill paid from savings). Not income or spending. */
export interface BudgetTransferInput {
  date: string;
  /** INR */
  amount: number;
  from: AccountRef;
  to: AccountRef;
  note: string | null;
}
export interface BudgetTransfer extends BudgetTransferInput {
  id: number;
  createdAt: string;
}
export interface BudgetAccount extends AccountRef {
  /** null for an account that only appears on transactions (not in your list). */
  id: number | null;
  /** Your own figure, in the account's currency: money in it, or what a card owes. */
  balance: number | null;
  currency: Currency;
  /** The balance in INR (a dollar account converted at today's rate; null without a rate). */
  balanceInr: number | null;
  balanceUpdatedAt: string | null;
  /** The figure you last typed; `balance` adds what you recorded on the account since then. */
  enteredBalance?: number | null;
  /** How the transactions recorded since you typed the balance moved it (a card: + means it owes more). */
  sinceEntered?: { change: number; count: number };
  /** INDmoney's figure for the same account, for reference only. */
  reference: { amount: number | null; dueDate: string | null; at: string | null; source: 'indmoney' | 'manual' } | null;
  spent: number;
  received: number;
  count: number;
}
export interface BudgetAccountInput extends AccountRef {
  balance: number | null;
  currency: Currency;
}
export interface SavingsSummary {
  source: 'indmoney';
  assetType: string;
  accounts: { name: string; balance: number }[];
  latestTotal: number | null;
  latestAt: string | null;
  startTotal: number | null;
  startAt: string | null;
  change: number | null;
}
export interface BudgetResponse {
  month: string;
  hasPlan: boolean;
  categories: BudgetCategoryView[];
  transactions: BudgetTransaction[];
  /** Transfers dated in this month. */
  transfers?: BudgetTransfer[];
  totals: {
    plannedIncome: number;
    plannedExpense: number;
    unallocated: number;
    actualIncome: number;
    actualExpense: number;
    transactions: number;
  };
  accounts: BudgetAccount[];
  /** Today's USD → INR (null if it couldn't be fetched). */
  fx: { usdInr: number | null; asOf: string | null };
  savings: SavingsSummary;
}
export interface BudgetLineInput {
  name: string;
  planned: number;
  note: string | null;
}
/** Loyalty and reward points. Never counted in money totals. */
export interface RewardEntry {
  id: number;
  date: string;
  /** Earned (positive) or used (negative). */
  points: number;
  note: string | null;
}
export interface RewardProgramInput {
  name: string;
  points: number;
  /** ₹ value as you estimate it; null if unknown. */
  value: number | null;
  expiresOn: string | null;
}
export interface RewardProgram extends RewardProgramInput {
  id: number;
  /** Newest first. */
  history: RewardEntry[];
  updatedAt: string;
}
export interface RewardEntryInput {
  date: string;
  points: number;
  note: string | null;
  expiresOn: string | null;
}
export interface BudgetLineHistory {
  item: { id: number; name: string; planned: number };
  /** Only months that have transactions, oldest first. */
  months: { month: string; amount: number; count: number }[];
}
/** The dashboard's AI brief, as last written. */
export interface Brief {
  headline: string;
  progress: string[];
  attention: string[];
  generatedAt: string;
  provider: AssistantProvider;
  model: string;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly body?: unknown) {
    super(message);
  }
}

/** Fired on window when the server says the session is no longer signed in. */
export const SIGNED_OUT_EVENT = 'paisatrack:signed-out';
/** Who is using the app: whether a login exists, whether this browser is signed in, and the name to show. */
export interface AuthState {
  configured: boolean;
  authenticated: boolean;
  name: string | null;
  /** The signed-in account's email (null when signed out, or for an owner account made before emails). */
  email?: string | null;
  /** true for the owner's account (the one with INDmoney); it can't be deleted from the app. */
  isOwner?: boolean;
  /** New people can create an account (open, or with an invite code). */
  signupOpen?: boolean;
  /** Creating an account needs the invite code. */
  inviteRequired?: boolean;
  /** The server accepts Sign in with Google. */
  googleEnabled?: boolean;
  /** Minutes without use after which you are signed out. */
  idleMinutes?: number;
}

/**
 * Where the API lives. Unset (local development, or the API served on the same address) → the relative /api path.
 * Set VITE_API_BASE_URL (e.g. https://api.example.com) when the API is on its own address; it's built into the bundle.
 */
export const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').trim().replace(/\/+$/, '');

/** The full address of an API path, for fetches and for plain links (privacy policy, data export). */
export function apiUrl(path: string): string {
  return `${API_BASE}/api${path.startsWith('/') ? path : `/${path}`}`;
}

async function request<T>(path: string, init?: RequestInit & { allowErrorBody?: boolean }): Promise<T> {
  let res: Response;
  try {
    // credentials: 'include' sends the session cookie when the API is on another address (same-site subdomain).
    res = await fetch(apiUrl(path), { headers: { 'Content-Type': 'application/json' }, credentials: 'include', ...init });
  } catch {
    throw new ApiError(API_BASE ? `Cannot reach the backend API at ${API_BASE}.` : 'Cannot reach the backend API. Is it running on port 4000?', 0);
  }
  const body = await res.json().catch(() => null);
  // The session ended (or a login was created elsewhere): tell the app so it shows the login screen.
  if (res.status === 401 && body?.error?.code === 'unauthenticated') window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  if (!res.ok && !init?.allowErrorBody) {
    throw new ApiError(body?.error?.message ?? `Request failed (${res.status})`, res.status, body);
  }
  return body as T;
}

export type AssistantProvider = 'anthropic' | 'gemini';
/** The key itself never comes back from the server: only whether one is set and its last 4 characters. */
export interface KeyStatus { configured: boolean; source: 'settings' | 'environment' | 'shared' | null; last4: string | null }
export interface AssistantSettings {
  provider: AssistantProvider;
  apiKey: KeyStatus;
  model: string;
  models: { id: string; label: string; note: string }[];
  gemini: { apiKey: KeyStatus; model: string | null };
  notes: string;
}
export interface AssistantSettingsInput {
  provider?: AssistantProvider;
  apiKey?: string | null;
  model?: string;
  geminiApiKey?: string | null;
  geminiModel?: string;
  notes?: string;
}
/** One message as the provider's API sees it (Claude: role + content; Gemini: role + parts). Sent back unchanged. */
export type ChatMessage =
  | { role: 'user' | 'assistant'; content: string | ({ type: string; text?: string } & Record<string, unknown>)[] }
  | { role: 'user' | 'model'; parts: Record<string, unknown>[] };
export interface AssistantChange {
  summary: string;
  undo: { method: 'POST' | 'PUT' | 'DELETE'; path: string; body?: unknown } | null;
}
export interface ChatResponse {
  provider: AssistantProvider;
  messages: ChatMessage[];
  reply: string;
  changes: AssistantChange[];
}

export interface CashFlowMonth {
  month: string;
  income: number;
  expense: number;
  saved: number;
  transactions: number;
  /** A month that hasn't come yet: shown blank on the chart. */
  upcoming?: boolean;
}

export const api = {
  auth: () => request<AuthState>('/auth/me'),
  // Creating the login also records that the person agreed to the privacy policy (shown on the form).
  createLogin: (name: string, email: string, password: string) => request<AuthState>('/auth/setup', { method: 'POST', body: JSON.stringify({ name, email, password, consent: true }) }),
  /** The email is sent only when typed: an owner account made before emails logs in with the password alone. */
  logIn: (password: string, email = '') =>
    request<AuthState>('/auth/login', { method: 'POST', body: JSON.stringify(email.trim() ? { email: email.trim(), password } : { password }) }),
  logOut: () => request<AuthState>('/auth/logout', { method: 'POST' }),
  setName: (name: string) => request<AuthState>('/auth/name', { method: 'PUT', body: JSON.stringify({ name }) }),
  signUp: (v: { name: string; email: string; password: string; inviteCode?: string }) =>
    request<AuthState>('/auth/signup', { method: 'POST', body: JSON.stringify({ ...v, consent: true }) }),
  /** Google's ID token from Sign in with Google; the server checks it with Google before signing in. */
  googleSignIn: (v: { idToken: string; inviteCode?: string; consent?: boolean }) =>
    request<AuthState>('/auth/google', { method: 'POST', body: JSON.stringify(v) }),
  /** Deletes this account and everything in it (the server refuses the owner's). */
  deleteAccount: () => request<AuthState>('/auth/delete-account', { method: 'POST', body: JSON.stringify({ confirm: 'DELETE' }) }),
  cashflow: (months = 6) => request<{ months: CashFlowMonth[] }>(`/budget/cashflow?months=${months}`),
  assistantSettings: () => request<AssistantSettings>('/settings/assistant'),
  saveAssistantSettings: (s: AssistantSettingsInput) =>
    request<AssistantSettings>('/settings/assistant', { method: 'PUT', body: JSON.stringify(s) }),
  brief: () => request<{ brief: Brief | null }>('/assistant/brief'),
  writeBrief: () => request<{ brief: Brief }>('/assistant/brief', { method: 'POST' }),
  geminiModels: () => request<{ models: { id: string; label: string }[]; model: string | null }>('/settings/assistant/gemini-models'),
  /** `attachments` go with the newest message: each file's name and its bytes as base64. */
  chat: (provider: AssistantProvider, messages: ChatMessage[], attachments: { name: string; data: string }[] = []) =>
    request<ChatResponse>('/assistant/chat', { method: 'POST', body: JSON.stringify({ provider, messages, ...(attachments.length ? { attachments } : {}) }) }),
  /** Runs a change's undo: only ever a call into this app's own budget, goals or investments API. */
  undoChange: (u: NonNullable<AssistantChange['undo']>) => {
    if (!/^\/(budget|goals|investments\/manual)\//.test(u.path)) throw new ApiError('That change can’t be undone here', 400);
    return request<unknown>(u.path, { method: u.method, body: u.body === undefined ? undefined : JSON.stringify(u.body) });
  },
  health: () => request<{ status: string; database: string; mode: string }>('/health'),
  summary: () => request<SummaryResponse>('/dashboard/summary'),
  holdings: () => request<HoldingsResponse>('/portfolio/holdings'),
  allocation: () => request<AllocationResponse>('/portfolio/allocation'),
  performance: () => request<PerformanceResponse>('/portfolio/performance'),
  setLoanStatus: (key: string, status: LoanStatus) =>
    request<{ key: string; status: LoanStatus }>('/liabilities/status', { method: 'PUT', body: JSON.stringify({ key, status }) }),
  liabilities: () => request<LiabilitiesResponse>('/portfolio/liabilities'),
  saveLoanEdits: (e: LoanEditInput) => request<LoanEditInput>('/liabilities/edits', { method: 'PUT', body: JSON.stringify(e) }),
  manualInvestments: () => request<{ investments: ManualInvestment[] }>('/investments/manual'),
  createManualInvestment: (m: ManualInvestmentInput) =>
    request<ManualInvestment>('/investments/manual', { method: 'POST', body: JSON.stringify(m) }),
  updateManualInvestment: (id: number, m: ManualInvestmentInput) =>
    request<ManualInvestment>(`/investments/manual/${id}`, { method: 'PUT', body: JSON.stringify(m) }),
  deleteManualInvestment: (id: number) => request<null>(`/investments/manual/${id}`, { method: 'DELETE' }),
  /** Leaves a synced holding out of PaisaTrack (it stays in INDmoney / Upstox), including after future syncs. */
  hideHolding: (name: string, broker: string | null) =>
    request<{ hidden: { name: string; broker: string | null }[] }>('/portfolio/hidden', { method: 'POST', body: JSON.stringify({ name, broker }) }),
  /** Renames an asset class, or merges it into an existing one; synced holdings keep syncing under the new name. */
  renameAssetType: (from: string, to: string) =>
    request<{ ok: boolean; manual: number }>('/portfolio/asset-types/rename', { method: 'POST', body: JSON.stringify({ from, to }) }),
  manualLiabilities: () => request<{ liabilities: ManualLiability[] }>('/liabilities/manual'),
  createManualLiability: (m: ManualLiabilityInput) =>
    request<ManualLiability>('/liabilities/manual', { method: 'POST', body: JSON.stringify(m) }),
  updateManualLiability: (id: number, m: ManualLiabilityInput) =>
    request<ManualLiability>(`/liabilities/manual/${id}`, { method: 'PUT', body: JSON.stringify(m) }),
  deleteManualLiability: (id: number) => request<null>(`/liabilities/manual/${id}`, { method: 'DELETE' }),
  budget: (month: string) => request<BudgetResponse>(`/budget?month=${month}`),
  createBudgetAccount: (a: BudgetAccountInput) =>
    request<BudgetAccount>('/budget/accounts', { method: 'POST', body: JSON.stringify(a) }),
  updateBudgetAccount: (id: number, a: BudgetAccountInput) =>
    request<BudgetAccount>(`/budget/accounts/${id}`, { method: 'PUT', body: JSON.stringify(a) }),
  deleteBudgetAccount: (id: number) => request<null>(`/budget/accounts/${id}`, { method: 'DELETE' }),
  createBudgetTransaction: (t: BudgetTransactionInput) =>
    request<BudgetTransaction>('/budget/transactions', { method: 'POST', body: JSON.stringify(t) }),
  updateBudgetTransaction: (id: number, t: BudgetTransactionInput) =>
    request<BudgetTransaction>(`/budget/transactions/${id}`, { method: 'PUT', body: JSON.stringify(t) }),
  deleteBudgetTransaction: (id: number) => request<null>(`/budget/transactions/${id}`, { method: 'DELETE' }),
  createBudgetTransfer: (t: BudgetTransferInput) =>
    request<BudgetTransfer>('/budget/transfers', { method: 'POST', body: JSON.stringify(t) }),
  updateBudgetTransfer: (id: number, t: BudgetTransferInput) =>
    request<BudgetTransfer>(`/budget/transfers/${id}`, { method: 'PUT', body: JSON.stringify(t) }),
  deleteBudgetTransfer: (id: number) => request<null>(`/budget/transfers/${id}`, { method: 'DELETE' }),
  createBudgetCategory: (c: { name: string; kind: BudgetKind }) =>
    request<BudgetCategoryView>('/budget/categories', { method: 'POST', body: JSON.stringify(c) }),
  updateBudgetCategory: (id: number, c: { name: string; kind: BudgetKind }) =>
    request<BudgetCategoryView>(`/budget/categories/${id}`, { method: 'PUT', body: JSON.stringify(c) }),
  deleteBudgetCategory: (id: number) => request<null>(`/budget/categories/${id}`, { method: 'DELETE' }),
  budgetLineHistory: (id: number) => request<BudgetLineHistory>(`/budget/items/${id}/history`),
  createBudgetLine: (categoryId: number, line: BudgetLineInput) =>
    request<BudgetLine>('/budget/items', { method: 'POST', body: JSON.stringify({ categoryId, ...line }) }),
  updateBudgetLine: (id: number, line: BudgetLineInput) =>
    request<BudgetLine>(`/budget/items/${id}`, { method: 'PUT', body: JSON.stringify(line) }),
  deleteBudgetLine: (id: number) => request<null>(`/budget/items/${id}`, { method: 'DELETE' }),
  rewards: () => request<{ programs: RewardProgram[] }>('/rewards'),
  /** Today's rates: ₹ per one unit of each currency. */
  fx: () => request<{ usdInr: number | null; rates: Record<string, number>; asOf: string | null; currencies: Currency[] }>('/budget/fx'),
  /** Default currency: every page shows amounts in it. */
  displayCurrency: () => request<{ currency: Currency }>('/budget/display'),
  setDisplayCurrency: (currency: Currency) => request<{ currency: Currency }>('/budget/display', { method: 'PUT', body: JSON.stringify({ currency }) }),
  /** Budget currency: the Budget page shows amounts in it, and new entries start in it. */
  budgetCurrency: () => request<{ currency: Currency }>('/budget/currency'),
  setBudgetCurrency: (currency: Currency) => request<{ currency: Currency }>('/budget/currency', { method: 'PUT', body: JSON.stringify({ currency }) }),
  strength: () => request<Strength>('/strength'),
  recurring: (month: string) => request<{ month: string; items: RecurringItem[] }>(`/recurring?month=${month}`),
  createRecurring: (r: RecurringInput & { direction: RecurringDirection }) =>
    request<RecurringItem>('/recurring', { method: 'POST', body: JSON.stringify(r) }),
  updateRecurring: (id: number, r: RecurringInput) => request<RecurringItem>(`/recurring/${id}`, { method: 'PUT', body: JSON.stringify(r) }),
  deleteRecurring: (id: number) => request<null>(`/recurring/${id}`, { method: 'DELETE' }),
  markRecurring: (id: number, month: string, amount?: number) =>
    request<RecurringItem>(`/recurring/${id}/payments`, { method: 'POST', body: JSON.stringify({ month, amount }) }),
  unmarkRecurring: (id: number, month: string) => request<RecurringItem>(`/recurring/${id}/payments/${month}`, { method: 'DELETE' }),
  createReward: (p: RewardProgramInput) => request<RewardProgram>('/rewards', { method: 'POST', body: JSON.stringify(p) }),
  updateReward: (id: number, p: RewardProgramInput) => request<RewardProgram>(`/rewards/${id}`, { method: 'PUT', body: JSON.stringify(p) }),
  deleteReward: (id: number) => request<null>(`/rewards/${id}`, { method: 'DELETE' }),
  addRewardEntry: (id: number, e: RewardEntryInput) =>
    request<RewardProgram>(`/rewards/${id}/entries`, { method: 'POST', body: JSON.stringify(e) }),
  goals: () => request<GoalsResponse>('/goals'),
  createGoal: (g: GoalInput) => request<GoalProgress>('/goals', { method: 'POST', body: JSON.stringify(g) }),
  updateGoal: (id: number, g: GoalInput) => request<GoalProgress>(`/goals/${id}`, { method: 'PUT', body: JSON.stringify(g) }),
  deleteGoal: (id: number) => request<null>(`/goals/${id}`, { method: 'DELETE' }),
  /** Saves the order goals are listed in. */
  reorderGoals: (ids: number[]) => request<GoalsResponse>('/goals/order', { method: 'PUT', body: JSON.stringify({ ids }) }),
  closeGoal: (id: number) => request<GoalProgress>(`/goals/${id}/close`, { method: 'POST' }),
  setGoalEnabled: (id: number, enabled: boolean) =>
    request<GoalProgress>(`/goals/${id}/enabled`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
  reopenGoal: (id: number) => request<GoalProgress>(`/goals/${id}/reopen`, { method: 'POST' }),
  connection: () => request<ConnectionResponse>('/connections/indmoney'),
  upstox: () => request<UpstoxStatus>('/connections/upstox'),
  syncUpstoxOnce: () => request<UpstoxSyncOnce>('/connections/upstox/sync-once', { method: 'POST', allowErrorBody: true }),
  testUpstox: () =>
    request<{ ok: boolean; latencyMs: number; holdings?: number; error?: { code: string; message: string } }>('/connections/upstox/test', {
      method: 'POST',
      allowErrorBody: true,
    }),
  testConnection: () => request<TestResponse>('/connections/indmoney/test', { method: 'POST', allowErrorBody: true }),
  authorize: () =>
    request<{ authorized: boolean; authorizationUrl?: string }>('/connections/indmoney/authorize', { method: 'POST' }),
  disconnect: () => request<{ ok: boolean }>('/connections/indmoney/disconnect', { method: 'POST' }),
  refresh: () => request<RefreshResponse>('/sync/refresh', { method: 'POST', allowErrorBody: true }),
};
