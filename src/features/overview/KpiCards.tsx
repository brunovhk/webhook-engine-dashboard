import {
  CircleCheck,
  Inbox,
  Layers,
  Send,
  Timer,
  TriangleAlert,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { components } from '../../core/api/schema.gen';
import { cn } from '../../shared/lib/cn';
import { formatCount, formatLatency, formatRate } from './format';

type Metrics = components['schemas']['MetricsSummaryDto'];

export function KpiCards({ metrics }: { metrics: Metrics }) {
  const small = [
    {
      label: 'Total deliveries',
      icon: Send,
      value: formatCount(metrics.deliveries.total),
      hint: 'In this window',
    },
    {
      label: 'Failure rate',
      icon: TriangleAlert,
      value: formatRate(metrics.failureRate),
      hint: 'Of finished deliveries',
    },
    {
      label: 'Average latency',
      icon: Timer,
      value: formatLatency(metrics.averageLatencyMs),
      hint: 'Per attempt',
    },
    {
      label: 'Queue depth',
      icon: Layers,
      value: formatCount(metrics.queueDepth),
      hint: 'Pending right now',
    },
  ];
  const { successRate, dlqCount } = metrics;

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-5">
        <dt className="flex items-center gap-2 text-sm text-slate-600">
          <CircleCheck aria-hidden="true" className="size-4 text-brand-600" />
          Success rate
        </dt>
        <dd>
          <span className="mt-1 block text-4xl font-semibold tracking-tight tabular-nums">
            {formatRate(successRate)}
          </span>
          <span
            aria-hidden="true"
            className="mt-3 block h-1.5 overflow-hidden rounded-full bg-slate-100"
          >
            {successRate !== null && (
              <span
                className="block h-full bg-green-600"
                style={{ width: `${String(successRate * 100)}%` }}
              />
            )}
          </span>
          <span className="mt-2 block text-xs text-slate-600">
            Of finished deliveries
          </span>
        </dd>
      </div>
      <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-5">
        <dt className="flex items-center gap-2 text-sm text-slate-600">
          <Inbox aria-hidden="true" className="size-4 text-brand-600" />
          DLQ count
        </dt>
        <dd>
          <span
            className={cn(
              'mt-1 block text-4xl font-semibold tracking-tight tabular-nums',
              dlqCount > 0 && 'text-red-700',
            )}
          >
            {formatCount(dlqCount)}
          </span>
          <span className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-600">
              Dead-lettered in total
            </span>
            <Link to="/dlq" className="text-sm link">
              Review dead letters
            </Link>
          </span>
        </dd>
      </div>
      {small.map(({ label, icon: Icon, value, hint }) => (
        <div
          key={label}
          className="rounded-xl border border-slate-200 bg-white p-4"
        >
          <dt className="flex items-center gap-2 text-sm text-slate-600">
            <Icon aria-hidden="true" className="size-4 text-brand-600" />
            {label}
          </dt>
          <dd>
            <span className="mt-1 block text-2xl font-semibold tabular-nums">
              {value}
            </span>
            <span className="mt-1 block text-xs text-slate-600">{hint}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
