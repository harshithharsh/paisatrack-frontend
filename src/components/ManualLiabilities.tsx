import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { parseAmount } from '@/components/GoalForm';
import { Money } from '@/components/Money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDeleteManualLiability, useManualLiabilities, useSaveManualLiability } from '@/hooks/usePortfolio';
import type { ManualLiability, ManualLiabilityInput, ManualLiabilityKind } from '@/lib/api';
import { formatDate, formatINR } from '@/lib/format';

export const KIND_LABEL: Record<ManualLiabilityKind, string> = { loan: 'Loan', credit_card: 'Credit card', other: 'Other' };

const fmtAmount = (n: number | undefined) =>
  n === undefined ? '' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n);

export function validateLiability(v: { name: string; amount: string; dueDate: string }) {
  const e: Record<string, string> = {};
  if (!v.name.trim()) e.name = 'Give it a name, e.g. Car loan';
  const zero = /^\s*₹?\s*0+(\.0+)?\s*$/.test(v.amount);
  if (!zero && parseAmount(v.amount) === null) e.amount = 'Enter the outstanding amount in ₹';
  if (v.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(v.dueDate)) e.dueDate = 'Pick a date';
  return e;
}

export function ManualLiabilityForm({ initial, submitting, serverError, onSubmit, onCancel }: {
  initial?: ManualLiabilityInput;
  submitting?: boolean;
  serverError?: string | null;
  onSubmit: (l: ManualLiabilityInput) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<ManualLiabilityKind>(initial?.kind ?? 'loan');
  const [lender, setLender] = useState(initial?.lender ?? '');
  const [amount, setAmount] = useState(fmtAmount(initial?.amount));
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e = validateLiability({ name, amount, dueDate });
    setErrors(e);
    if (Object.keys(e).length) return;
    onSubmit({ name: name.trim(), kind, lender: lender.trim() || null, amount: parseAmount(amount) ?? 0, dueDate: dueDate || null });
  };
  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-loss-ink">{errors[k]}</p>;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block lg:col-span-2">
          <span className="text-sm font-medium">Name</span>
          <Input className="mt-1 w-full" placeholder="e.g. Car loan" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          {err('name')}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Type</span>
          <Select aria-label="Type" className="mt-1 w-full" value={kind} onChange={(e) => setKind(e.target.value as ManualLiabilityKind)}>
            {(Object.keys(KIND_LABEL) as ManualLiabilityKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </Select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Outstanding (₹)</span>
          <Input className="mt-1 w-full" inputMode="decimal" placeholder="e.g. 3,20,000" value={amount} onChange={(e) => setAmount(e.target.value)} />
          {err('amount')}
        </label>
        <label className="block">
          <span className="text-sm font-medium">Lender <span className="font-normal text-muted">optional</span></span>
          <Input className="mt-1 w-full" placeholder="e.g. SBI" value={lender} maxLength={120} onChange={(e) => setLender(e.target.value)} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Due date <span className="font-normal text-muted">optional</span></span>
          <Input className="mt-1 w-full" type="date" aria-label="Due date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          {err('dueDate')}
        </label>
      </div>
      {serverError && <p className="text-sm text-loss-ink" role="alert">{serverError}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : initial ? 'Save changes' : 'Add liability'}</Button>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function Row({ m, onEdit }: { m: ManualLiability; onEdit: () => void }) {
  const del = useDeleteManualLiability();
  const [confirming, setConfirming] = useState(false);
  return (
    <TableRow>
      <TableCell className="font-medium">{m.name}</TableCell>
      <TableCell><Badge variant="neutral">{KIND_LABEL[m.kind]}</Badge></TableCell>
      <TableCell className={m.lender ? '' : 'text-muted'}>{m.lender ?? '—'}</TableCell>
      <TableCell className={m.dueDate ? 'whitespace-nowrap' : 'text-muted'}>{m.dueDate ? formatDate(m.dueDate) : '—'}</TableCell>
      <TableCell className="text-right font-medium"><Money value={m.amount} /></TableCell>
      <TableCell className="text-right">
        {confirming ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Button size="sm" variant="destructive" onClick={() => del.mutate(m.id)} disabled={del.isPending}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep</Button>
          </span>
        ) : (
          <span className="inline-flex gap-1">
            <Button size="icon" variant="ghost" aria-label={`Edit ${m.name}`} onClick={onEdit}><Pencil /></Button>
            <Button size="icon" variant="ghost" aria-label={`Delete ${m.name}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

/** Loans, card dues and other debts you add yourself. They count in every liabilities total. */
export function ManualLiabilitiesCard() {
  const { data, isLoading, error } = useManualLiabilities();
  const save = useSaveManualLiability();
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const items = data?.liabilities ?? [];
  const editingItem = typeof editing === 'number' ? items.find((m) => m.id === editing) : undefined;
  const close = () => {
    setEditing(null);
    save.reset();
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4">
        <CardTitle>Your liabilities</CardTitle>
        {editing === null && <Button size="sm" onClick={() => setEditing('new')}><Plus /> Add liability</Button>}
      </CardHeader>
      <CardContent className="space-y-4">
        {editing !== null && (
          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="mb-3 text-sm font-semibold">{editingItem ? `Edit “${editingItem.name}”` : 'New liability'}</p>
            <ManualLiabilityForm
              key={editing}
              initial={editingItem}
              submitting={save.isPending}
              serverError={save.error?.message ?? null}
              onCancel={close}
              onSubmit={(liability) => save.mutate({ id: editingItem?.id, liability }, { onSuccess: close })}
            />
          </div>
        )}
        {isLoading && <Skeleton className="h-16 w-full" />}
        {error && <p className="text-sm text-loss-ink">{error.message}</p>}
        {items.length > 0 && (
          <>
            <Table>
              <TableHeader>
                <tr>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Lender</TableHead>
                  <TableHead>Due date</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </tr>
              </TableHeader>
              <TableBody>{items.map((m) => <Row key={m.id} m={m} onEdit={() => setEditing(m.id)} />)}</TableBody>
            </Table>
            <p className="text-xs text-muted tabular">
              {formatINR(items.reduce((a, m) => a + m.amount, 0), { whole: true })} across {items.length} entr{items.length === 1 ? 'y' : 'ies'}, included in the totals above.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
