import { AllocationDonut } from '@/components/AllocationDonut';
import { Change, Money } from '@/components/Money';
import { LoadError, NoData, Unavailable } from '@/components/states';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAllocation, useHoldings } from '@/hooks/usePortfolio';
import { formatShare } from '@/lib/format';
import { summarizeByType } from '@/lib/holdings';

export function InvestmentsPage() {
  const allocation = useAllocation();
  const holdings = useHoldings();

  if (allocation.error) return <LoadError error={allocation.error} />;
  if (holdings.data && !holdings.data.available) return <NoData reason={holdings.data.reason} />;

  const byType = holdings.data ? summarizeByType(holdings.data.holdings) : [];
  const pctOf = new Map(allocation.data?.allocation.map((a) => [a.assetType, a.percentage]));

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Asset allocation</CardTitle>
          <CardDescription>{allocation.data?.basis}</CardDescription>
        </CardHeader>
        <CardContent>
          {allocation.isLoading && <Skeleton className="h-56 w-full" />}
          {allocation.data &&
            (allocation.data.available ? <AllocationDonut data={allocation.data.allocation} expandOther /> : <Unavailable>{allocation.data.reason}</Unavailable>)}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>By asset class</CardTitle>
          <CardDescription>Invested and P&amp;L include only holdings that report an invested amount.</CardDescription>
        </CardHeader>
        <CardContent>
          {holdings.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <Table>
              <TableHeader>
                <tr>
                  <TableHead>Asset class</TableHead>
                  <TableHead className="text-right">Holdings</TableHead>
                  <TableHead className="text-right">Current value</TableHead>
                  <TableHead className="text-right">Invested</TableHead>
                  <TableHead className="text-right">Profit / Loss</TableHead>
                  <TableHead className="text-right">Return</TableHead>
                  <TableHead className="text-right">Allocation</TableHead>
                </tr>
              </TableHeader>
              <TableBody>
                {byType.map((t) => (
                  <TableRow key={t.assetType}>
                    <TableCell className="font-medium">{t.assetType}</TableCell>
                    <TableCell className="tabular text-right">{t.count}</TableCell>
                    <TableCell className="text-right"><Money value={t.currentValue} /></TableCell>
                    <TableCell className="text-right"><Money value={t.investedCovered} /></TableCell>
                    <TableCell className="text-right"><Change value={t.profitLoss} kind="money" showIcon={false} /></TableCell>
                    <TableCell className="text-right"><Change value={t.returnPct} kind="pct" /></TableCell>
                    <TableCell className="tabular text-right">{formatShare(pctOf.get(t.assetType))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
