import type { components } from '../../core/api/schema.gen';
import { formatCount, formatLatency, formatRate } from './format';

type Metrics = components['schemas']['MetricsSummaryDto'];

export function KpiCards({ metrics }: { metrics: Metrics }) {
  const cards = [
    {
      label: 'Total deliveries',
      value: formatCount(metrics.deliveries.total),
      hint: 'In this window',
    },
    {
      label: 'Success rate',
      value: formatRate(metrics.successRate),
      hint: 'Of finished deliveries',
    },
    {
      label: 'Failure rate',
      value: formatRate(metrics.failureRate),
      hint: 'Of finished deliveries',
    },
    {
      label: 'Average latency',
      value: formatLatency(metrics.averageLatencyMs),
      hint: 'Per attempt',
    },
    {
      label: 'Queue depth',
      value: formatCount(metrics.queueDepth),
      hint: 'Pending right now',
    },
    {
      label: 'DLQ count',
      value: formatCount(metrics.dlqCount),
      hint: 'Dead-lettered in total',
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {cards.map(({ label, value, hint }) => (
        <div
          key={label}
          className="rounded-lg border border-slate-200 bg-white p-4"
        >
          <dt className="text-sm text-slate-600">{label}</dt>
          <dd>
            <span className="mt-1 block text-2xl font-semibold">{value}</span>
            <span className="mt-1 block text-xs text-slate-500">{hint}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
