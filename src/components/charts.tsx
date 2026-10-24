import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import type { PerformancePoint } from '@/lib/api';
import { formatINR, formatINRCompact } from '@/lib/format';

export function PerformanceLine({ points }: { points: PerformancePoint[] }) {
  const data = points.map((p) => ({
    ...p,
    label: new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(p.capturedAt)),
  }));
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tickFormatter={formatINRCompact} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={64} />
          <Tooltip formatter={(v: number) => formatINR(v)} contentStyle={{ borderRadius: 8, border: '1px solid #e4e7ec', fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line type="monotone" dataKey="totalCurrentValue" name="Current value" stroke="#10b981" strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
          <Line type="monotone" dataKey="totalInvested" name="Invested" stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 4" dot={false} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
