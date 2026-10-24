import { HoldingsTable } from '@/components/HoldingsTable';
import { LoadError, NoData } from '@/components/states';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useHoldings } from '@/hooks/usePortfolio';
import { formatDateTime } from '@/lib/format';

export function HoldingsPage() {
  const { data, isLoading, error } = useHoldings();
  if (error) return <LoadError error={error} />;
  if (data && !data.available) return <NoData reason={data.reason} />;
  return (
    <Card>
      <CardHeader>
        <CardTitle>All holdings</CardTitle>
        <CardDescription>As of {formatDateTime(data?.asOf)}</CardDescription>
      </CardHeader>
      <CardContent>{isLoading ? <Skeleton className="h-64 w-full" /> : <HoldingsTable holdings={data!.holdings} />}</CardContent>
    </Card>
  );
}
