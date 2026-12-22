import type { components } from '../api/schema.gen';
import { parseRetryAfter } from './retry-after';

type ErrorBody = components['schemas']['ErrorResponseDto'];

export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    readonly messages: readonly string[],
    readonly retryAfterSeconds?: number,
  ) {
    super(messages.join('; '));
  }
}

function isErrorBody(body: unknown): body is ErrorBody {
  return typeof body === 'object' && body !== null && 'message' in body;
}

/** Normalizes any failed response, including empty or non-JSON bodies. */
export function toApiError(response: Response, body: unknown): ApiError {
  const message: unknown = isErrorBody(body) ? body.message : undefined;
  const messages = (Array.isArray(message) ? message : [message]).filter(
    (item): item is string => typeof item === 'string' && item !== '',
  );
  return new ApiError(
    response.status,
    messages.length > 0
      ? messages
      : [`Request failed with status ${String(response.status)}`],
    response.status === 429
      ? parseRetryAfter(response.headers.get('Retry-After'))
      : undefined,
  );
}

/** Long enough for any answer; a user must never wait forever. */
export const MUTATION_TIMEOUT_MS = 30_000;

interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * Returns the body of a successful call and throws `ApiError` otherwise. It
 * checks the status: `openapi-fetch` reports no `error` for an empty 502.
 */
export async function unwrap<T>(call: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await call;
  if (!response.ok || data === undefined) throw toApiError(response, error);
  return data;
}
