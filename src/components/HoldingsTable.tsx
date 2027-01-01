import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Holding } from '@/lib/api';
import { formatQuantity, UNAVAILABLE } from '@/lib/format';
import { assetTypesOf, queryHoldings, type SortDir, type SortKey } from '@/lib/holdings';
import { maturityPhrase } from '@/lib/deposit';
import { cn } from '@/lib/utils';
import { Change, Money } from './Money';

const COLUMNS: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'assetName', label: 'Asset' },
  { key: 'assetType', label: 'Type' },
  { key: 'quantity', label: 'Quantity', numeric: true },
  { key: 'investedAmount', label: 'Invested', numeric: true },
  { key: 'currentValue', label: 'Current Value', numeric: true },
  { key: 'profitLoss', label: 'Profit / Loss', numeric: true },
  { key: 'returnPct', label: 'Return', numeric: true },
];

export function HoldingsTable({ holdings, limit }: { holdings: Holding[]; limit?: number }) {
  const [search, setSearch] = useState('');
  const [assetType, setAssetType] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('currentValue');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const types = useMemo(() => assetTypesOf(holdings), [holdings]);
  const rows = useMemo(
    () => queryHoldings(holdings, { search, assetType, sortKey, sortDir }),
    [holdings, search, assetType, sortKey, sortDir],
  );
  const visible = limit ? rows.slice(0, limit) : rows;

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(key);
      setSortDir(key === 'assetName' || key === 'assetType' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-3">
      {!limit && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              aria-label="Search holdings"
              placeholder="Search by name, symbol or broker"
              className="w-full pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select aria-label="Filter by asset type" value={assetType} onChange={(e) => setAssetType(e.target.value)} className="sm:w-52">
            <option value="all">All asset types</option>
            {types.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </Select>
        </div>
      )}
      <Table>
        <TableHeader>
          <tr>
            {COLUMNS.map((c) => (
              <TableHead key={c.key} className={cn(c.numeric && 'text-right')} aria-sort={sortKey === c.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => toggleSort(c.key)} className={cn('inline-flex items-center gap-1 hover:text-ink', c.numeric && 'flex-row-reverse')}>
                  {c.label}
                  {sortKey === c.key ? (sortDir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-40" />}
                </button>
              </TableHead>
            ))}
          </tr>
        </TableHeader>
        <TableBody>
          {visible.map((h) => (
            <TableRow key={h.id}>
              <TableCell className="max-w-[16.25rem]">
                <p className="flex items-center gap-1.5 truncate font-medium">
                  <span className="truncate">{h.assetName}</span>
                  {h.source === 'manual' && <Badge variant="brand" className="shrink-0 px-1.5 py-0 text-[0.6875rem]">Manual</Badge>}
                </p>
                <p className="truncate text-xs text-muted">
                  {h.deposit
                    ? `${h.deposit.interestRate}% · ${maturityPhrase(h.deposit.daysToMaturity)}`
                    : h.source === 'manual' ? 'Added by you' : [h.symbol, h.broker].filter(Boolean).join(' · ') || '—'}
                  {h.currency !== 'INR' && <Badge variant="warning" className="ml-2">{h.currency}</Badge>}
                </p>
              </TableCell>
              <TableCell><Badge variant="neutral" className="whitespace-nowrap">{h.assetType}</Badge></TableCell>
              <TableCell className={cn('tabular text-right', h.quantity === null && 'italic text-muted')}>{formatQuantity(h.quantity)}</TableCell>
              <TableCell className="text-right"><Money value={h.investedAmount} /></TableCell>
              <TableCell className="text-right font-medium"><Money value={h.currentValue} /></TableCell>
              <TableCell className="text-right"><Change value={h.profitLoss} kind="money" showIcon={false} /></TableCell>
              <TableCell className="text-right"><Change value={h.returnPct} kind="pct" /></TableCell>
            </TableRow>
          ))}
          {visible.length === 0 && (
            <tr>
              <td colSpan={COLUMNS.length} className="py-10 text-center text-sm text-muted">
                {holdings.length === 0 ? 'No holdings available.' : 'No holdings match your filters.'}
              </td>
            </tr>
          )}
        </TableBody>
      </Table>
      {!limit && holdings.length > 0 && (
        <p className="text-xs text-muted">
          Showing {rows.length} of {holdings.length} holdings. "{UNAVAILABLE}" means INDmoney did not provide the value; P&amp;L and return are only calculated when both invested and current value exist.
        </p>
      )}
    </div>
  );
}
