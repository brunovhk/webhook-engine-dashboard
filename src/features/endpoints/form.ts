import { z } from 'zod';
import type { components } from '../../core/api/schema.gen';
import { parseUrl } from '../../shared/lib/parseUrl';

type Endpoint = components['schemas']['EndpointResponseDto'];
type CreateBody = components['schemas']['CreateEndpointDto'];
type UpdateBody = components['schemas']['UpdateEndpointDto'];

// The limits mirror the backend DTOs.
const EVENT_TYPE = /^(\*|[a-z0-9_-]+(\.[a-z0-9_-]+)*)$/;

export const parseEventTypes = (value: string): string[] =>
  value.split(/[\s,]+/).filter(Boolean);

const isInRange = (value: string, min: number, max: number) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;

const integer = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (value) => isInRange(value, min, max),
      `Enter a whole number from ${String(min)} to ${String(max)}`,
    );

const optionalInteger = (min: number, max: number) =>
  z.union([z.literal(''), integer(min, max)]);

function isHttpUrl(value: string): boolean {
  const url = parseUrl(value);
  return (
    url !== null &&
    ['http:', 'https:'].includes(url.protocol) &&
    !url.username &&
    !url.password
  );
}

export const endpointSchema = z
  .object({
    url: z
      .string()
      .trim()
      .max(2048, 'At most 2048 characters')
      .refine(isHttpUrl, 'Enter an http(s) URL without credentials'),
    description: z.string().max(500, 'At most 500 characters'),
    eventTypes: z.string().superRefine((value, context) => {
      const types = parseEventTypes(value);
      const invalid = types.find(
        (type) => type.length > 128 || !EVENT_TYPE.test(type),
      );
      let message: string | null = null;
      if (types.length === 0) message = 'Enter at least one event type';
      else if (types.length > 50) message = 'At most 50 event types';
      else if (invalid) {
        message = `"${invalid}" must be "*" or look like "order.created"`;
      } else if (new Set(types).size !== types.length) {
        message = 'Each event type may appear only once';
      }
      if (message) context.addIssue({ code: 'custom', message });
    }),
    isActive: z.boolean(),
    timeoutMs: integer(1000, 30_000),
    rateLimitMax: optionalInteger(1, 100_000),
    rateLimitWindowMs: optionalInteger(1000, 3_600_000),
  })
  .superRefine((values, context) => {
    const missing = [
      ['rateLimitMax', values.rateLimitMax, values.rateLimitWindowMs],
      ['rateLimitWindowMs', values.rateLimitWindowMs, values.rateLimitMax],
    ] as const;
    for (const [path, own, other] of missing) {
      if (own === '' && other !== '') {
        context.addIssue({
          code: 'custom',
          path: [path],
          message: 'Set both rate limit fields, or neither',
        });
      }
    }
  });

export type EndpointForm = z.infer<typeof endpointSchema>;

export const toFormValues = (endpoint?: Endpoint): EndpointForm => ({
  url: endpoint?.url ?? '',
  description: endpoint?.description ?? '',
  eventTypes: endpoint?.eventTypes.join(', ') ?? '',
  isActive: endpoint?.isActive ?? true,
  timeoutMs: String(endpoint?.timeoutMs ?? 10_000),
  rateLimitMax: String(endpoint?.rateLimitMax ?? ''),
  rateLimitWindowMs: String(endpoint?.rateLimitWindowMs ?? ''),
});

const numberOrNull = (value: string) => (value === '' ? null : Number(value));

/** Empty optional fields are left out: the backend applies its defaults. */
export function toCreateBody(values: EndpointForm): CreateBody {
  return {
    url: values.url,
    eventTypes: parseEventTypes(values.eventTypes),
    isActive: values.isActive,
    timeoutMs: Number(values.timeoutMs),
    ...(values.description && { description: values.description }),
    ...(values.rateLimitMax && {
      rateLimitMax: Number(values.rateLimitMax),
      rateLimitWindowMs: Number(values.rateLimitWindowMs),
    }),
  };
}

/** Only what changed, with `null` to clear an optional value. */
export function toUpdateBody(
  values: EndpointForm,
  endpoint: Endpoint,
): UpdateBody {
  const body: UpdateBody = {};
  const eventTypes = parseEventTypes(values.eventTypes);
  const description = values.description || null;
  const rateLimitMax = numberOrNull(values.rateLimitMax);
  const rateLimitWindowMs = numberOrNull(values.rateLimitWindowMs);

  if (values.url !== endpoint.url) body.url = values.url;
  // The API also accepts "", which the form cannot tell from no description.
  const previous = endpoint.description === '' ? null : endpoint.description;
  if (description !== previous) {
    body.description = description;
  }
  if (eventTypes.join() !== endpoint.eventTypes.join()) {
    body.eventTypes = eventTypes;
  }
  if (values.isActive !== endpoint.isActive) body.isActive = values.isActive;
  if (Number(values.timeoutMs) !== endpoint.timeoutMs) {
    body.timeoutMs = Number(values.timeoutMs);
  }
  if (
    rateLimitMax !== endpoint.rateLimitMax ||
    rateLimitWindowMs !== endpoint.rateLimitWindowMs
  ) {
    body.rateLimitMax = rateLimitMax;
    body.rateLimitWindowMs = rateLimitWindowMs;
  }
  return body;
}
