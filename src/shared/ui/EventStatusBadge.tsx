import type { components } from '../../core/api/schema.gen';
import { cn } from '../lib/cn';

type EventStatus = components['schemas']['EventListItemDto']['status'];

const STATUS: Record<EventStatus, { label: string; className: string }> = {
  PENDING: { label: 'Pending', className: 'bg-amber-100 text-amber-900' },
  PROCESSING: { label: 'Processing', className: 'bg-blue-100 text-blue-900' },
  DELIVERED: { label: 'Delivered', className: 'bg-green-100 text-green-900' },
  PARTIALLY_FAILED: {
    label: 'Partially failed',
    className: 'bg-orange-100 text-orange-900',
  },
  FAILED: { label: 'Failed', className: 'bg-red-100 text-red-900' },
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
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
