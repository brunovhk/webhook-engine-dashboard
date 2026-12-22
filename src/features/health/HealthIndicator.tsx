import { cn } from '../../shared/lib/cn';
import { useHealth, type BackendStatus } from './useHealth';

const STATUS: Record<BackendStatus, { label: string; dot: string }> = {
  checking: { label: 'checking', dot: 'bg-slate-400' },
  ok: { label: 'healthy', dot: 'bg-green-600' },
  degraded: { label: 'degraded', dot: 'bg-amber-500' },
  unreachable: { label: 'unreachable', dot: 'bg-red-600' },
};

export function HealthIndicator() {
  const { status } = useHealth();
  const { label, dot } = STATUS[status];

  return (
    <p className="flex items-center gap-2 text-sm text-slate-600">
      <span aria-hidden="true" className={cn('size-2 rounded-full', dot)} />
      <span className="sr-only sm:not-sr-only">Backend status:</span> {label}
    </p>
  );
}
