import type { components } from '../../core/api/schema.gen';
import { cn } from '../lib/cn';

export type DeliveryStatus =
  components['schemas']['DeliverySummaryDto']['status'];

const STATUS: Record<DeliveryStatus, { label: string; className: string }> = {
  PENDING: { label: 'Pending', className: 'bg-amber-100 text-amber-900' },
  SUCCESS: { label: 'Success', className: 'bg-green-100 text-green-900' },
  FAILED: { label: 'Failed', className: 'bg-red-100 text-red-900' },
  DEAD_LETTERED: {
    label: 'Dead-lettered',
    className: 'bg-red-200 text-red-950',
  },
};

export function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  const { label, className } = STATUS[status];
  return (
    <span
      className={cn(
        'rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        className,
      )}
    >
      {label}
    </span>
  );
}
