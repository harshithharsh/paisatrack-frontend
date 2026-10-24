import { CreditCard, Landmark, Scale } from 'lucide-react';
import type { ReactNode } from 'react';
import { Money } from '@/components/Money';
import { LoadError, NoData, Unavailable } from '@/components/states';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLiabilities } from '@/hooks/usePortfolio';
import type { Liability } from '@/lib/api';
import { formatDate, formatDateTime, formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';

function Stat({ label, icon, value, hint }: { label: string; icon: ReactNode; value: number | null | undefined; hint?: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <span className="flex size-8 items-center justify-center rounded-lg bg-loss-soft text-loss-ink [&_svg]:size-4">{icon}</span>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight"><Money value={value} /></div>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

/** Days until a due date; negative when overdue. */
function daysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${isoDate}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
}

function DueBadge({ date }: { date: string | null }) {
  if (!date) return <span className="italic text-muted">Unavailable</span>;
  const d = daysUntil(date);
  const note = d < 0 ? `${-d} day${d === -1 ? '' : 's'} ago` : d === 0 ? 'today' : `in ${d} day${d === 1 ? '' : 's'}`;
  return (
    <span className="whitespace-nowrap">
      {formatDate(date)}{' '}
      <span className={cn('text-xs', d <= 3 ? 'font-medium text-loss-ink' : 'text-muted')}>({note})</span>
    </span>
  );
}

function ItemsTable({ items, kind }: { items: Liability[]; kind: Liability['kind'] }) {
  const loan = kind === 'loan';
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{loan ? 'Lender' : 'Card'}</TableHead>
          <TableHead>{loan ? 'Loan type' : 'Variant'}</TableHead>
          {!loan && <TableHead>Due date</TableHead>}
          <TableHead className="text-right">{loan ? 'Outstanding balance' : 'Amount due'}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {items.map((l) => (
          <TableRow key={l.id}>
            <TableCell className="font-medium">{l.name}</TableCell>
            <TableCell className={cn(!l.detail && 'italic text-muted')}>{l.detail ?? 'Not specified'}</TableCell>
            {!loan && <TableCell><DueBadge date={l.dueDate} /></TableCell>}
            <TableCell className="text-right font-medium"><Money value={l.amount} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function LiabilitiesPage() {
  const { data, isLoading, error } = useLiabilities();
  if (error) return <LoadError error={error} />;
  if (isLoading || !data) return <Skeleton className="h-72 w-full" />;
  if (!data.available) {
    return data.reason?.startsWith('No data') ? <NoData reason={data.reason} /> : <Alert variant="warning" title="Liabilities unavailable">{data.reason}</Alert>;
  }

  const loans = data.items.filter((i) => i.kind === 'loan');
  const cards = data.items.filter((i) => i.kind === 'credit_card');
  const mismatch =
    data.total != null && data.itemsTotal != null && Math.abs(data.total - data.itemsTotal) > 1;

  return (
    <>
      <p className="text-sm text-muted">As reported by INDmoney · {formatDateTime(data.asOf)}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total liabilities" icon={<Scale />} value={data.total} hint={`${data.items.length} account${data.items.length === 1 ? '' : 's'}`} />
        <Stat label="Loans" icon={<Landmark />} value={data.loansTotal} hint={`${loans.length} loan${loans.length === 1 ? '' : 's'}`} />
        <Stat label="Credit card dues" icon={<CreditCard />} value={data.creditCardsTotal} hint={`${cards.length} card${cards.length === 1 ? '' : 's'}`} />
      </div>

      {mismatch && (
        <Alert variant="warning" title="Listed accounts don't add up to the reported total">
          Accounts below sum to {formatINR(data.itemsTotal)}, while INDmoney reports {formatINR(data.total)}. Some accounts may be missing a balance.
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Loans</CardTitle>
          <CardDescription>Outstanding balance per loan</CardDescription>
        </CardHeader>
        <CardContent>{loans.length ? <ItemsTable items={loans} kind="loan" /> : <Unavailable>No loans reported.</Unavailable>}</CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Credit cards</CardTitle>
          <CardDescription>Current amount due and due date</CardDescription>
        </CardHeader>
        <CardContent>{cards.length ? <ItemsTable items={cards} kind="credit_card" /> : <Unavailable>No credit cards reported.</Unavailable>}</CardContent>
      </Card>
    </>
  );
}
