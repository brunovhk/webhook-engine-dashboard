import type { components } from '../../core/api/schema.gen';

type Endpoint = components['schemas']['EndpointResponseDto'];

export function formatRateLimit(endpoint: Endpoint): string {
  return endpoint.rateLimitMax === null || endpoint.rateLimitWindowMs === null
    ? 'None'
    : `${String(endpoint.rateLimitMax)} / ${String(endpoint.rateLimitWindowMs)} ms`;
}
