import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Landmark, Pencil, Plus, Scale, Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { parseAmount } from '@/components/GoalForm';
import { LoanDetailFields, loanDetailsOf, loanDetailsToEdit, ManualLiabilitiesCard, ManualLiabilityDialog, validateLoanDetails, type LoanDetails } from '@/components/ManualLiabilities';
import { Money } from '@/components/Money';
import { LoadError, NoData, Unavailable } from '@/components/states';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useDeleteManualLiability, useLiabilities } from '@/hooks/usePortfolio';
import { api, type Liability, type LoanEditInput, type LoanStatus, type ManualLiabilityKind } from '@/lib/api';
import { formatDate, formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

function Stat({ label, icon, value, hint }: { label: string; icon: ReactNode; value: number | null | undefined; hint?: string }) {
  return (
    <Card className="flex items-center gap-3 px-4 py-3">
      <span className="hidden size-8 shrink-0 items-center sm:flex justify-center rounded-lg bg-loss-soft text-loss-ink [&_svg]:size-4">{icon}</span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <p className="truncate">
          <span className="text-lg font-semibold tracking-tight"><Money value={value} /></span>
          {hint && <span className="ml-2 hidden text-xs text-muted sm:inline">{hint}</span>}
        </p>
      </div>
    </Card>
  );
}

/** Days until a due date; negative when overdue. */
function daysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${isoDate}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
}

/** INDmoney sends a due date only while a bill is outstanding, so a card with ₹0 due has nothing to pay. */
function DueBadge({ date, amount }: { date: string | null; amount: number | null }) {
  if (!date) return amount === 0 ? <span className="text-muted">No bill due</span> : <span className="italic text-muted">Unavailable</span>;
  const d = daysUntil(date);
  const note = d < 0 ? `${-d} day${d === -1 ? '' : 's'} ago` : d === 0 ? 'today' : `in ${d} day${d === 1 ? '' : 's'}`;
  return (
    <span className="whitespace-nowrap">
      {formatDate(date)}{' '}
      <span className={cn('text-xs', d <= 3 ? 'font-medium text-loss-ink' : 'text-muted')}>({note})</span>
    </span>
  );
}

const LOAN_STATUS: Record<LoanStatus, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'bg-brand-soft text-brand-ink' },
  closing_soon: { label: 'Closing soon', tone: 'bg-warn-soft text-warn-ink' },
  closed: { label: 'Closed', tone: 'bg-background text-muted' },
  overdue: { label: 'Overdue', tone: 'bg-loss-soft text-loss-ink' },
};

/** Your own status for a loan, as a coloured pill. It is changed in the loan's dialog (the pencil). */
function LoanStatusPill({ l }: { l: Liability }) {
  if (!l.status) return <span className="text-muted">—</span>;
  return <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium', LOAN_STATUS[l.status].tone)}>{LOAN_STATUS[l.status].label}</span>;
}

/** The status choice inside a loan's dialog. Picking one saves it straight away. */
function LoanStatusField({ l }: { l: Liability }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (status: LoanStatus) => api.setLoanStatus(l.statusKey!, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['liabilities'] }),
  });
  const current = save.isPending && save.variables ? save.variables : l.status!;
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-medium text-muted">Status</span>
      <Select aria-label={`Status of ${l.name}`} value={current} onChange={(e) => save.mutate(e.target.value as LoanStatus)} className="w-full">
        {(Object.keys(LOAN_STATUS) as LoanStatus[]).map((k) => <option key={k} value={k}>{LOAN_STATUS[k].label}</option>)}
      </Select>
      {save.error && <span className="block text-xs text-loss-ink" role="alert">{save.error.message}</span>}
    </label>
  );
}

/**
 * A synced loan's dialog. INDmoney supplies it, but you can set its loan type, loan amount and interest, and
 * change the outstanding (say after a payment INDmoney hasn't picked up yet). Your outstanding is then used in
 * every total, net worth and goal; clearing it goes back to INDmoney's figure.
 */
function LoanEditDialog({ l, onClose }: { l: Liability; onClose: () => void }) {
  const qc = useQueryClient();
  const indmoney = l.reportedAmount ?? l.amount;
  const [details, setDetails] = useState<LoanDetails>(() => ({ ...loanDetailsOf(l), loanType: l.loanType ?? l.detail ?? '' }));
  const [outstanding, setOutstanding] = useState(() => (l.amount === null ? '' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(l.amount)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (e: LoanEditInput) => api.saveLoanEdits(e),
    onSuccess: async () => { await qc.invalidateQueries(); onClose(); },
  });
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const zero = /^\s*₹?\s*0+(\.0+)?\s*$/.test(outstanding);
    const owed = zero ? 0 : parseAmount(outstanding);
    const e = { ...validateLoanDetails(details), ...(outstanding.trim() && owed === null ? { outstanding: 'Enter the outstanding amount in ₹' } : {}) };
    setErrors(e);
    if (Object.keys(e).length) return;
    const edit = loanDetailsToEdit(details);
    save.mutate({
      key: l.statusKey!,
      ...edit,
      // The type INDmoney already gives isn't saved as your own, so it keeps following INDmoney.
      loanType: edit.loanType === (l.loanType ? null : l.detail) ? null : edit.loanType,
      // Empty, or the same as INDmoney's, means "use INDmoney's figure".
      outstanding: !outstanding.trim() || owed === indmoney ? null : owed,
    });
  };
  return (
    <Dialog title={l.name} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <LoanStatusField l={l} />
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <label className="block">
            <span className="block text-xs font-medium text-muted">Outstanding (₹)</span>
            <Input className="mt-1 h-9 w-full" inputMode="decimal" value={outstanding} onChange={(e) => setOutstanding(e.target.value)} aria-label="Outstanding (₹)" />
            {errors.outstanding && <p className="mt-1 text-xs text-loss-ink">{errors.outstanding}</p>}
            <span className="mt-1 block text-xs text-muted">
              INDmoney says <Money value={indmoney} />
              {l.reportedAmount != null && (
                <> · <button type="button" className="font-medium text-brand-ink underline" onClick={() => setOutstanding(new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(indmoney ?? 0))}>Use INDmoney’s</button></>
              )}
            </span>
          </label>
          <LoanDetailFields value={details} onChange={setDetails} errors={errors} />
        </div>
        {save.error && <p className="text-sm text-loss-ink" role="alert">{save.error.message}</p>}
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button size="sm" type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button size="sm" type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Confirms deleting a debt you added. (Synced loans and cards come from INDmoney and can't be deleted here.) */
function RemoveLiabilityDialog({ l, onClose }: { l: Liability; onClose: () => void }) {
  const del = useDeleteManualLiability();
  return (
    <Dialog title={`Delete “${l.name}”?`} onClose={onClose} className="max-w-md">
      <p className="text-sm text-muted">This removes it from PaisaTrack for good, along with its amount in every total.</p>
      {del.error && <p className="mt-2 text-sm text-loss-ink" role="alert">{del.error.message}</p>}
      <div className="mt-4 flex justify-end gap-2 border-t border-border pt-3">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(l.manualId!, { onSuccess: onClose })}>
          {del.isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </div>
    </Dialog>
  );
}

const th = 'whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-ink first:pl-5 last:pr-5';
const td = 'px-3 py-2.5 first:pl-5 last:pr-5';
const action = 'inline-flex size-7 items-center justify-center rounded-md text-muted';

/** Same table design as Holdings: sticky grey header, hairline rows, and an Actions column at the end. */
function ItemsTable({ items, kind, onEdit, onDelete }: {
  items: Liability[];
  kind: Liability['kind'];
  onEdit: (l: Liability) => void;
  onDelete: (l: Liability) => void;
}) {
  const loan = kind === 'loan';
  return (
    <table className={cn('w-full text-sm', loan ? 'min-w-[54rem]' : 'min-w-[40rem]')}>
      <thead className="sticky top-0 z-10 bg-background shadow-[inset_0_-1px_0_var(--color-border)]">
        <tr>
          <th scope="col" className={cn(th, 'text-left')}>{loan ? 'Lender' : 'Card'}</th>
          <th scope="col" className={cn(th, 'text-left')}>{loan ? 'Loan type' : 'Variant'}</th>
          <th scope="col" className={cn(th, 'text-left')}>{loan ? 'Status' : 'Due date'}</th>
          {loan && <th scope="col" className={cn(th, 'text-right')}>Interest %</th>}
          {loan && <th scope="col" className={cn(th, 'text-right')}>Loan amount</th>}
          <th scope="col" className={cn(th, 'text-right')}>{loan ? 'Outstanding' : 'Amount due'}</th>
          <th scope="col" className={cn(th, 'w-24 text-center')}>Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {items.map((l) => {
          const mine = l.manualId !== undefined;
          const canEdit = mine || !!l.statusKey;
          return (
            <tr key={l.id} className="hover:bg-background/60">
              <td className={cn(td, 'font-medium')}>
                {l.name}
                {l.source === 'manual' && <Badge variant="brand" className="ml-2 px-1.5 py-0 text-[0.6875rem]">Manual</Badge>}
              </td>
              <td className={cn(td, !l.detail && 'italic text-muted')}>{l.detail ?? 'Not specified'}</td>
              <td className={td}>{loan ? <LoanStatusPill l={l} /> : <DueBadge date={l.dueDate} amount={l.amount} />}</td>
              {loan && <td className={cn(td, 'whitespace-nowrap text-right tabular', l.interestRate == null && 'text-muted')}>{l.interestRate == null ? '—' : `${l.interestRate}%`}</td>}
              {loan && <td className={cn(td, 'whitespace-nowrap text-right tabular', l.loanAmount == null && 'text-muted')}>{l.loanAmount == null ? '—' : <Money value={l.loanAmount} />}</td>}
              <td className={cn(td, 'whitespace-nowrap text-right font-semibold')}>
                <Money value={l.amount} />
                {l.typedAmount !== undefined && <span className="block text-xs font-normal text-muted">Paid off · was <Money value={l.typedAmount} /></span>}
              </td>
              <td className={td}>
                <span className="flex items-center justify-center gap-0.5">
                  {canEdit ? (
                    <button type="button" onClick={() => onEdit(l)} aria-label={`Edit ${l.name}`} title="Edit" className={cn(action, 'hover:bg-background hover:text-ink')}>
                      <Pencil className="size-3.5" />
                    </button>
                  ) : (
                    <span className={cn(action, 'opacity-30')} title="Synced from INDmoney; nothing to edit"><Pencil className="size-3.5" /></span>
                  )}
                  {mine ? (
                    <button type="button" onClick={() => onDelete(l)} aria-label={`Delete ${l.name}`} title="Delete" className={cn(action, 'hover:bg-loss-soft hover:text-loss-ink')}>
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : (
                    <span className={cn(action, 'opacity-30')} title="Synced from INDmoney; it can’t be deleted here"><Trash2 className="size-3.5" /></span>
                  )}
                </span>
              </td>
            </tr>
          );
        })}
        <tr className="bg-background/60">
          <td colSpan={loan ? 4 : 3} className={cn(td, 'text-right text-xs font-semibold uppercase tracking-wide text-muted')}>Total</td>
          {loan && (
            <td className={cn(td, 'whitespace-nowrap text-right font-semibold')}>
              {items.some((l) => l.loanAmount != null) ? <Money value={items.reduce((a, l) => a + (l.loanAmount ?? 0), 0)} /> : <span className="text-muted">—</span>}
            </td>
          )}
          <td className={cn(td, 'whitespace-nowrap text-right font-semibold')}><Money value={items.reduce((a, l) => a + (l.amount ?? 0), 0)} /></td>
          <td />
        </tr>
      </tbody>
    </table>
  );
}

const SHOW_CLOSED_KEY = 'pt.liabilities.showClosed';

export function LiabilitiesPage() {
  const { data, isLoading, error } = useLiabilities();
  const [editing, setEditing] = useState<{ id?: number; kind: ManualLiabilityKind; statusId?: string } | null>(null);
  const [removing, setRemoving] = useState<Liability | null>(null);
  // Whether closed loans are listed; remembered on this browser. Hidden unless you turn them on.
  const [showClosed, setShowClosed] = useState(() => localStorage.getItem(SHOW_CLOSED_KEY) === 'true');
  const toggleClosed = (next: boolean) => {
    setShowClosed(next);
    localStorage.setItem(SHOW_CLOSED_KEY, String(next));
  };
  if (error) return <LoadError error={error} />;
  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;
  if (!data.available) {
    return (
      <>
        {data.reason?.startsWith('No data') ? <NoData reason={data.reason} /> : <Alert variant="warning" title="Liabilities unavailable">{data.reason}</Alert>}
        <ManualLiabilitiesCard />
      </>
    );
  }

  // Your 'Other' debts sit with the loans.
  const loans = data.items.filter((i) => i.kind !== 'credit_card');
  const cards = data.items.filter((i) => i.kind === 'credit_card');
  // The count follows each loan's status: closed loans are counted apart.
  const closedLoans = loans.filter((l) => l.status === 'closed').length;
  const activeLoans = loans.length - closedLoans;
  const shownLoans = showClosed ? loans : loans.filter((l) => l.status !== 'closed');
  // Compare INDmoney's own total with INDmoney's own rows; your entries are added on top of both.
  const mismatch =
    data.reportedTotal != null && data.reportedItemsTotal != null && Math.abs(data.reportedTotal - data.reportedItemsTotal) > 1;
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // Each card is as tall as its table (no empty space under the rows), and only shrinks and scrolls when the window is too short.
  const card = 'min-w-0 lg:flex lg:min-h-0 lg:flex-[0_1_auto] lg:flex-col';
  const scroll = 'overflow-x-auto p-0 lg:min-h-0 lg:overflow-y-auto';

  return (
    // On large screens the page fits the window above the footer; a long table scrolls inside its card.
    <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:basis-0 lg:flex-col lg:space-y-0 lg:gap-4">
      <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 [&>:first-child]:col-span-2 sm:[&>:first-child]:col-span-1">
        <Stat
          label="Total liabilities"
          icon={<Scale />}
          value={data.total}
        />
        <Stat
          label="Loans" icon={<Landmark />} value={data.loansTotal}
          hint={`${count(activeLoans, 'active loan')}${closedLoans ? ` · ${closedLoans} closed` : ''}`}
        />
        <Stat label="Credit card dues" icon={<CreditCard />} value={data.creditCardsTotal} hint={count(cards.length, 'card')} />
      </div>

      {mismatch && (
        <Alert variant="warning" title="INDmoney's accounts don't add up to its reported total">
          INDmoney's accounts sum to {formatINR(data.reportedItemsTotal)}, while it reports {formatINR(data.reportedTotal)}. Some accounts may be missing a balance.
        </Alert>
      )}

      <Card className={card}>
        <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-5 py-1.5">
          <CardTitle className="text-sm">Loans</CardTitle>
          <span className="flex items-center gap-3">
            {closedLoans > 0 && (
              <span className="flex items-center gap-2 text-xs font-medium text-muted">
                <span aria-hidden>Show closed ({closedLoans})</span>
                <Switch checked={showClosed} onChange={toggleClosed} label={showClosed ? 'Hide closed loans' : 'Show closed loans'} />
              </span>
            )}
            <IconButton label="Add liability" icon={<Plus />} variant="outline" className="size-7" onClick={() => setEditing({ kind: 'loan' })} />
          </span>
        </CardHeader>
        <CardContent className={scroll}>
          {shownLoans.length ? (
            <ItemsTable items={shownLoans} kind="loan" onEdit={(l) => setEditing({ id: l.manualId, kind: 'loan', statusId: l.id })} onDelete={setRemoving} />
          ) : (
            <Unavailable>{loans.length ? 'All your loans are closed. Turn on Show closed to see them.' : 'No loans.'}</Unavailable>
          )}
        </CardContent>
      </Card>

      <Card className={card}>
        <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-5 py-1.5">
          <CardTitle className="text-sm">Credit cards</CardTitle>
          <IconButton label="Add credit card" icon={<Plus />} variant="outline" className="size-7" onClick={() => setEditing({ kind: 'credit_card' })} />
        </CardHeader>
        <CardContent className={scroll}>
          {cards.length ? (
            <ItemsTable items={cards} kind="credit_card" onEdit={(l) => setEditing({ id: l.manualId, kind: 'credit_card' })} onDelete={setRemoving} />
          ) : (
            <Unavailable>No credit cards.</Unavailable>
          )}
        </CardContent>
      </Card>

      {removing && <RemoveLiabilityDialog l={removing} onClose={() => setRemoving(null)} />}
      {editing && (() => {
        // The loan being edited, read fresh so the dialog shows a status change as soon as it is saved.
        const loan = editing.statusId ? data.items.find((i) => i.id === editing.statusId && i.statusKey) : undefined;
        const close = () => setEditing(null);
        if (loan && editing.id === undefined) return <LoanEditDialog l={loan} onClose={close} />;
        return (
          <ManualLiabilityDialog
            id={editing.id}
            kind={editing.kind}
            loan={loan}
            onClose={close}
            header={loan && <div className="mb-4 border-b border-border pb-4"><LoanStatusField l={loan} /></div>}
          />
        );
      })()}
    </div>
  );
}
