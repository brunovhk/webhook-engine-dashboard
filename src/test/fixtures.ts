import type { components } from '../core/api/schema.gen';

type Schemas = components['schemas'];

export const healthy: Schemas['HealthResponseDto'] = {
  status: 'ok',
  checks: { postgres: 'up', redis: 'up' },
};

export const metrics: Schemas['MetricsSummaryDto'] = {
  from: '2026-01-14T12:00:00.000Z',
  to: '2026-01-15T12:00:00.000Z',
  deliveries: {
    total: 1234,
    succeeded: 1200,
    failed: 4,
    deadLettered: 20,
    pending: 10,
  },
  successRate: 0.9804,
  failureRate: 0.0196,
  averageLatencyMs: 87,
  queueDepth: 12,
  dlqCount: 31,
};

export const emptyMetrics: Schemas['MetricsSummaryDto'] = {
  ...metrics,
  deliveries: {
    total: 0,
    succeeded: 0,
    failed: 0,
    deadLettered: 0,
    pending: 0,
  },
  successRate: null,
  failureRate: null,
  averageLatencyMs: null,
};

export const endpoint: Schemas['EndpointResponseDto'] = {
  id: '7b0c5c3e-4a1f-4f57-9f3a-2f0b7c9a1d11',
  url: 'https://hooks.example.com/orders',
  description: 'Order events',
  eventTypes: ['order.created'],
  isActive: true,
  isProtectedDemo: false,
  timeoutMs: 10000,
  rateLimitMax: 100,
  rateLimitWindowMs: 60000,
  previousSecretExpiresAt: null,
  createdAt: '2026-01-15T10:00:00.000Z',
  updatedAt: '2026-01-15T10:00:00.000Z',
};

export const protectedEndpoint: Schemas['EndpointResponseDto'] = {
  ...endpoint,
  id: '2d0c5c3e-4a1f-4f57-9f3a-2f0b7c9a1d22',
  url: 'http://sandbox.internal:4000/sandbox/receiver/ok',
  description: null,
  eventTypes: ['*'],
  isProtectedDemo: true,
  rateLimitMax: null,
  rateLimitWindowMs: null,
};

export const eventList: Schemas['EventListResponseDto'] = {
  data: [
    {
      id: '0e8f7a52-9b0a-4d6a-9c1b-3a8c1f2d7e44',
      eventType: 'order.created',
      status: 'PARTIALLY_FAILED',
      payload: { orderId: 'ord_123' },
      idempotencyKey: null,
      createdAt: '2026-01-15T11:00:00.000Z',
      deliveries: [
        {
          endpointId: '7b0c5c3e-4a1f-4f57-9f3a-2f0b7c9a1d11',
          status: 'SUCCESS',
          attemptCount: 1,
        },
      ],
    },
  ],
  meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
};

const [listed] = eventList.data;
if (!listed) throw new Error('The event list fixture is empty');

export const failedEvent: Schemas['EventListItemDto'] = {
  ...listed,
  idempotencyKey: 'order-1042',
  deliveries: [
    { endpointId: endpoint.id, status: 'DEAD_LETTERED', attemptCount: 5 },
    { endpointId: protectedEndpoint.id, status: 'SUCCESS', attemptCount: 1 },
  ],
};

export const attempt: Schemas['EventAttemptDto'] = {
  attemptNumber: 1,
  status: 'FAILED',
  httpStatusCode: 500,
  latencyMs: 84,
  responseBodySnippet: '<script>alert(1)</script>',
  errorMessage: 'HTTP 500',
  startedAt: '2026-01-15T11:00:01.000Z',
  completedAt: '2026-01-15T11:00:02.000Z',
  endpointId: endpoint.id,
  endpointUrl: endpoint.url,
};

export const attempts: Schemas['EventAttemptsResponseDto'] = {
  event: {
    id: failedEvent.id,
    eventType: failedEvent.eventType,
    status: failedEvent.status,
    payload: failedEvent.payload,
    idempotencyKey: failedEvent.idempotencyKey,
    createdAt: failedEvent.createdAt,
  },
  attempts: [attempt],
  meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
};

export const deadLetter: Schemas['DeadLetterDto'] = {
  deliveryId: '9d0c5c3e-4a1f-4f57-9f3a-2f0b7c9a1d33',
  eventId: failedEvent.id,
  eventType: failedEvent.eventType,
  endpointId: endpoint.id,
  endpointUrl: endpoint.url,
  attemptCount: 5,
  failureReason: 'HTTP 500',
  deadLetteredAt: '2026-01-15T11:05:00.000Z',
  lastAttempt: attempt,
};
