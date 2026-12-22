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
