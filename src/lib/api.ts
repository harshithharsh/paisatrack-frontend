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
  source?: 'indmoney' | 'manual';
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
  netWorth: { value: number; source: string } | null;
  financial?: FinancialTotals | null;
  dayChange?: number | null;
  dayChangePct?: number | null;
  /** How many holdings report a day change. */
  dayChangeCoverage?: number;
  /** Hand-entered investments included in the totals (INDmoney's net worth does not include them). */
  manual?: { count: number; currentValue: number };
  /** Debts you added; the dashboard adds these to INDmoney's liabilities. */
  manualLiabilities?: { count: number; total: number };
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
}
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
  items: Liability[];
}

export interface ManualInvestmentInput {
  name: string;
  assetType: string;
  quantity: number | null;
  investedAmount: number | null;
  currentValue: number;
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
export interface GoalInput {
  name: string;
  targetAmount: number;
  targetDate: string;
  assetTypes: string[];
  /** Specific holdings that count, in addition to whole asset types. */
  holdings: GoalHolding[];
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
  status: 'not_configured' | 'configured' | 'connected' | 'error';
  lastSync: { at: string | null; status: 'ok' | 'error' | 'not_configured'; holdings: number; replaced: number; error: string | null } | null;
  endpoint: string;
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

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly body?: unknown) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit & { allowErrorBody?: boolean }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  } catch {
    throw new ApiError('Cannot reach the backend API. Is it running on port 4000?', 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok && !init?.allowErrorBody) {
    throw new ApiError(body?.error?.message ?? `Request failed (${res.status})`, res.status, body);
  }
  return body as T;
}

export const api = {
  health: () => request<{ status: string; database: string; mode: string }>('/health'),
  summary: () => request<SummaryResponse>('/dashboard/summary'),
  holdings: () => request<HoldingsResponse>('/portfolio/holdings'),
  allocation: () => request<AllocationResponse>('/portfolio/allocation'),
  performance: () => request<PerformanceResponse>('/portfolio/performance'),
  liabilities: () => request<LiabilitiesResponse>('/portfolio/liabilities'),
  manualInvestments: () => request<{ investments: ManualInvestment[] }>('/investments/manual'),
  createManualInvestment: (m: ManualInvestmentInput) =>
    request<ManualInvestment>('/investments/manual', { method: 'POST', body: JSON.stringify(m) }),
  updateManualInvestment: (id: number, m: ManualInvestmentInput) =>
    request<ManualInvestment>(`/investments/manual/${id}`, { method: 'PUT', body: JSON.stringify(m) }),
  deleteManualInvestment: (id: number) => request<null>(`/investments/manual/${id}`, { method: 'DELETE' }),
  manualLiabilities: () => request<{ liabilities: ManualLiability[] }>('/liabilities/manual'),
  createManualLiability: (m: ManualLiabilityInput) =>
    request<ManualLiability>('/liabilities/manual', { method: 'POST', body: JSON.stringify(m) }),
  updateManualLiability: (id: number, m: ManualLiabilityInput) =>
    request<ManualLiability>(`/liabilities/manual/${id}`, { method: 'PUT', body: JSON.stringify(m) }),
  deleteManualLiability: (id: number) => request<null>(`/liabilities/manual/${id}`, { method: 'DELETE' }),
  goals: () => request<GoalsResponse>('/goals'),
  createGoal: (g: GoalInput) => request<GoalProgress>('/goals', { method: 'POST', body: JSON.stringify(g) }),
  updateGoal: (id: number, g: GoalInput) => request<GoalProgress>(`/goals/${id}`, { method: 'PUT', body: JSON.stringify(g) }),
  deleteGoal: (id: number) => request<null>(`/goals/${id}`, { method: 'DELETE' }),
  closeGoal: (id: number) => request<GoalProgress>(`/goals/${id}/close`, { method: 'POST' }),
  setGoalEnabled: (id: number, enabled: boolean) =>
    request<GoalProgress>(`/goals/${id}/enabled`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
  reopenGoal: (id: number) => request<GoalProgress>(`/goals/${id}/reopen`, { method: 'POST' }),
  connection: () => request<ConnectionResponse>('/connections/indmoney'),
  upstox: () => request<UpstoxStatus>('/connections/upstox'),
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
