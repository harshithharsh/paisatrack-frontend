import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type BudgetAccountInput, type BudgetKind, type RecurringDirection, type RecurringInput, type RewardEntryInput, type RewardProgramInput, type BudgetLineInput, type BudgetTransactionInput, type BudgetTransferInput, type GoalInput, type GoalsResponse, type ManualInvestmentInput, type ManualLiabilityInput } from '@/lib/api';

export const useSummary = () => useQuery({ queryKey: ['summary'], queryFn: api.summary });
export const useHoldings = () => useQuery({ queryKey: ['holdings'], queryFn: api.holdings });
export const useAllocation = () => useQuery({ queryKey: ['allocation'], queryFn: api.allocation });
export const useLiabilities = () => useQuery({ queryKey: ['liabilities'], queryFn: api.liabilities });
export const usePerformance = () => useQuery({ queryKey: ['performance'], queryFn: api.performance });
/** Money in and out per month from the Budget (last 6 months). Under 'budget' so recording a transaction refreshes it. */
export const useCashflow = () => useQuery({ queryKey: ['budget', 'cashflow'], queryFn: () => api.cashflow(6) });
export const useConnection = () =>
  useQuery({
    queryKey: ['connection'],
    queryFn: api.connection,
    // Poll briefly while a sync is running so the status updates without a reload.
    refetchInterval: (q) => (q.state.data?.syncInProgress ? 2000 : false),
  });

/** Triggers POST /api/sync/refresh, then reloads every dashboard query. */
export function useRefresh() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['refresh'],
    mutationFn: api.refresh,
    onSettled: () => qc.invalidateQueries(),
  });
}

export const useGoals = () => useQuery({ queryKey: ['goals'], queryFn: api.goals });

/** Create (no id) or update (with id) a goal, then reload goal progress. */
export function useSaveGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, goal }: { id?: number; goal: GoalInput }) => (id ? api.updateGoal(id, goal) : api.createGoal(goal)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.deleteGoal, onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }) });
}

export function useCloseGoal() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.closeGoal, onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }) });
}

export function useReopenGoal() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.reopenGoal, onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }) });
}

/** Switch a goal on or off, updating the list immediately and rolling back on error. */
/** Saves a new goal order, showing it at once and putting the old order back if saving fails. */
export function useReorderGoals() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.reorderGoals,
    onMutate: async (ids: number[]) => {
      await qc.cancelQueries({ queryKey: ['goals'] });
      const prev = qc.getQueryData<GoalsResponse>(['goals']);
      if (prev) {
        const at = new Map(ids.map((id, i) => [id, i]));
        const pos = (id: number) => at.get(id) ?? Infinity;
        qc.setQueryData<GoalsResponse>(['goals'], { ...prev, goals: [...prev.goals].sort((a, b) => pos(a.id) - pos(b.id)) });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(['goals'], ctx.prev),
    onSuccess: (data) => qc.setQueryData(['goals'], data),
  });
}

export function useToggleGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => api.setGoalEnabled(id, enabled),
    onMutate: async ({ id, enabled }) => {
      await qc.cancelQueries({ queryKey: ['goals'] });
      const prev = qc.getQueryData<GoalsResponse>(['goals']);
      if (prev) {
        qc.setQueryData<GoalsResponse>(['goals'], {
          ...prev,
          goals: prev.goals.map((g) => (g.id === id ? { ...g, enabled, status: enabled ? g.status : 'paused' } : g)),
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(['goals'], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  });
}

export const useManualInvestments = () => useQuery({ queryKey: ['manual'], queryFn: api.manualInvestments });

/** Manual investments feed every total, chart and goal, so saving one reloads everything. */
export function useSaveManualInvestment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, investment }: { id?: number; investment: ManualInvestmentInput }) =>
      id ? api.updateManualInvestment(id, investment) : api.createManualInvestment(investment),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDeleteManualInvestment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.deleteManualInvestment, onSuccess: () => qc.invalidateQueries() });
}

export const useManualLiabilities = () => useQuery({ queryKey: ['manualLiabilities'], queryFn: api.manualLiabilities });

/** Saving a debt changes the Liabilities totals and the Dashboard, so reload everything. */
export function useSaveManualLiability() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, liability }: { id?: number; liability: ManualLiabilityInput }) =>
      id ? api.updateManualLiability(id, liability) : api.createManualLiability(liability),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDeleteManualLiability() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.deleteManualLiability, onSuccess: () => qc.invalidateQueries() });
}

/** Kept under the 'budget' key so any Budget change (a new transaction, say) refreshes it too. */
export const useBudgetLineHistory = (id: number | null) =>
  useQuery({ queryKey: ['budget', 'line-history', id], queryFn: () => api.budgetLineHistory(id!), enabled: id !== null });

export const useBudget = (month: string) =>
  useQuery({ queryKey: ['budget', month], queryFn: () => api.budget(month), placeholderData: (prev) => prev });

const useBudgetMutation = <V,>(fn: (v: V) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['budget'] }) });
};

export const useSaveTransaction = () =>
  useBudgetMutation(({ id, txn }: { id?: number; txn: BudgetTransactionInput }) =>
    id ? api.updateBudgetTransaction(id, txn) : api.createBudgetTransaction(txn));

export const useDeleteTransaction = () => useBudgetMutation(api.deleteBudgetTransaction);

export const useSaveTransfer = () =>
  useBudgetMutation(({ id, transfer }: { id?: number; transfer: BudgetTransferInput }) =>
    id ? api.updateBudgetTransfer(id, transfer) : api.createBudgetTransfer(transfer));

export const useDeleteTransfer = () => useBudgetMutation(api.deleteBudgetTransfer);

export const useSaveBudgetAccount = () =>
  useBudgetMutation(({ id, account }: { id?: number; account: BudgetAccountInput }) =>
    id ? api.updateBudgetAccount(id, account) : api.createBudgetAccount(account));

export const useDeleteBudgetAccount = () => useBudgetMutation(api.deleteBudgetAccount);

export const useSaveBudgetLine = () =>
  useBudgetMutation(({ id, categoryId, line }: { id?: number; categoryId: number; line: BudgetLineInput }) =>
    id ? api.updateBudgetLine(id, line) : api.createBudgetLine(categoryId, line));

export const useSaveBudgetCategory = () =>
  useBudgetMutation(({ id, category }: { id?: number; category: { name: string; kind: BudgetKind } }) =>
    id ? api.updateBudgetCategory(id, category) : api.createBudgetCategory(category));

export const useDeleteBudgetCategory = () => useBudgetMutation(api.deleteBudgetCategory);

export const useDeleteBudgetLine = () => useBudgetMutation(api.deleteBudgetLine);


export const useRecurring = (month: string) => useQuery({ queryKey: ['recurring', month], queryFn: () => api.recurring(month) });
const useRecurringMutation = <V,>(fn: (v: V) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['recurring'] }) });
};
export const useSaveRecurring = () =>
  useRecurringMutation(({ id, direction, item }: { id?: number; direction: RecurringDirection; item: RecurringInput }) =>
    id ? api.updateRecurring(id, item) : api.createRecurring({ ...item, direction }));
export const useDeleteRecurring = () => useRecurringMutation(api.deleteRecurring);
export const useMarkRecurring = () =>
  useRecurringMutation(({ id, month, paid }: { id: number; month: string; paid: boolean }) =>
    paid ? api.markRecurring(id, month) : api.unmarkRecurring(id, month));

export const useRewards = () => useQuery({ queryKey: ['rewards'], queryFn: api.rewards });

const useRewardMutation = <V,>(fn: (v: V) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['rewards'] }) });
};

export const useSaveReward = () =>
  useRewardMutation(({ id, program }: { id?: number; program: RewardProgramInput }) => (id ? api.updateReward(id, program) : api.createReward(program)));
export const useDeleteReward = () => useRewardMutation(api.deleteReward);
export const useAddRewardEntry = () => useRewardMutation(({ id, entry }: { id: number; entry: RewardEntryInput }) => api.addRewardEntry(id, entry));
