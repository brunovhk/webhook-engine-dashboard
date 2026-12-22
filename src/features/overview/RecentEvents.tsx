import { Link } from 'react-router-dom';
import type { components } from '../../core/api/schema.gen';
import { EventStatusBadge } from '../../shared/ui/EventStatusBadge';
import { EmptyState } from '../../shared/ui/feedback';

type Event = components['schemas']['EventListItemDto'];

export function RecentEvents({ events }: { events: readonly Event[] }) {
  if (events.length === 0) return <EmptyState message="No events yet." />;

  return (
    <ul className="divide-y divide-slate-100">
      {events.map((event) => (
        <li key={event.id} className="flex items-center gap-3 py-2.5">
          <div className="mr-auto min-w-0">
            <Link
              to={`/events/${event.id}`}
              className="block truncate font-mono text-sm font-medium text-brand-600 underline"
            >
              {event.eventType}
            </Link>
            <p className="text-xs text-slate-600">
              <time dateTime={event.createdAt}>
                {new Date(event.createdAt).toLocaleString()}
              </time>
              {` · ${String(event.deliveries.length)} ${event.deliveries.length === 1 ? 'delivery' : 'deliveries'}`}
            </p>
          </div>
          <EventStatusBadge status={event.status} />
        </li>
      ))}
    </ul>
  );
}
