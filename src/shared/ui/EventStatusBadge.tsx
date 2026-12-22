import {
  CircleCheck,
  CircleX,
  Clock,
  LoaderCircle,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import type { components } from '../../core/api/schema.gen';
import { cn } from '../lib/cn';

type EventStatus = components['schemas']['EventListItemDto']['status'];

const STATUS: Record<
  EventStatus,
  { label: string; className: string; icon: LucideIcon }
> = {
  PENDING: {
    icon: Clock,
    label: 'Pending',
    className: 'bg-amber-100 text-amber-900',
  },
  PROCESSING: {
    icon: LoaderCircle,
    label: 'Processing',
    className: 'bg-blue-100 text-blue-900',
  },
  DELIVERED: {
    icon: CircleCheck,
    label: 'Delivered',
    className: 'bg-green-100 text-green-900',
  },
  PARTIALLY_FAILED: {
    icon: TriangleAlert,
    label: 'Partially failed',
    className: 'bg-orange-100 text-orange-900',
  },
  FAILED: {
    icon: CircleX,
    label: 'Failed',
    className: 'bg-red-100 text-red-900',
  },
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const { label, className, icon: Icon } = STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      {label}
    </span>
  );
}
