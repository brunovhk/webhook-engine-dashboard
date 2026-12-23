import {
  CircleCheck,
  CircleX,
  Clock,
  Inbox,
  type LucideIcon,
} from 'lucide-react';
import type { components } from '../../core/api/schema.gen';
import { cn } from '../lib/cn';

export type DeliveryStatus =
  components['schemas']['DeliverySummaryDto']['status'];

const STATUS: Record<
  DeliveryStatus,
  { label: string; className: string; icon: LucideIcon }
> = {
  PENDING: {
    icon: Clock,
    label: 'Pending',
    className: 'bg-amber-100 text-amber-900',
  },
  SUCCESS: {
    icon: CircleCheck,
    label: 'Success',
    className: 'bg-green-100 text-green-900',
  },
  FAILED: {
    icon: CircleX,
    label: 'Failed',
    className: 'bg-red-100 text-red-900',
  },
  DEAD_LETTERED: {
    icon: Inbox,
    label: 'Dead-lettered',
    className: 'bg-red-200 text-red-950',
  },
};

export function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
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
