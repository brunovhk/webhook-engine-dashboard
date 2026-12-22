import type { components } from '../../core/api/schema.gen';

export type EventStatus = components['schemas']['EventListItemDto']['status'];

export const EVENT_STATUSES = [
  'PENDING',
  'PROCESSING',
  'DELIVERED',
  'PARTIALLY_FAILED',
  'FAILED',
] as const satisfies readonly EventStatus[];

export interface EventFilters {
  status?: EventStatus;
  eventType?: string;
  endpointId?: string;
  from?: string;
  to?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isDate = (value: string) => !Number.isNaN(Date.parse(value));

/** The filters of the URL that the backend accepts; the others are ignored. */
export function readFilters(params: URLSearchParams): EventFilters {
  const status = EVENT_STATUSES.find((item) => item === params.get('status'));
  const eventType = params.get('eventType') ?? '';
  const endpointId = params.get('endpointId') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const isReversed = Date.parse(from) > Date.parse(to);

  return {
    ...(status && { status }),
    ...(eventType &&
      eventType.length <= 128 &&
      !eventType.includes('\u0000') && { eventType }),
    ...(UUID.test(endpointId) && { endpointId }),
    ...(isDate(from) && !isReversed && { from }),
    ...(isDate(to) && !isReversed && { to }),
  };
}
