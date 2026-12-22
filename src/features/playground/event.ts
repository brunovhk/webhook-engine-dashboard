import { z } from 'zod';

// The limits mirror the backend's `CreateEventDto` and controller.
const EVENT_TYPE = /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/;
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

export type JsonResult =
  { value: Record<string, unknown> } | { message: string };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function containsNul(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('\u0000');
  if (typeof value !== 'object' || value === null) return false;
  return Object.entries(value).some(
    ([key, item]) => containsNul(key) || containsNul(item),
  );
}

export function parsePayload(text: string): JsonResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    return { message: `Invalid JSON. ${reason}` };
  }
  if (!isObject(value)) return { message: 'The payload must be a JSON object' };
  if (containsNul(value)) {
    return { message: 'The payload must not contain NUL characters' };
  }
  return { value };
}

export const eventSchema = z.object({
  eventType: z
    .string()
    .trim()
    .max(128, 'At most 128 characters')
    .regex(EVENT_TYPE, 'Must look like "order.created"'),
  payload: z.string().superRefine((text, context) => {
    const result = parsePayload(text);
    if ('message' in result) {
      context.addIssue({ code: 'custom', message: result.message });
    }
  }),
  idempotencyKey: z
    .string()
    .trim()
    .max(255, 'At most 255 characters')
    // Anything else cannot be sent as an HTTP header.
    .regex(PRINTABLE_ASCII, 'Use printable ASCII characters'),
});

export type EventValues = z.infer<typeof eventSchema>;
