export const DEFAULT_RETRY_AFTER_SECONDS = 60;

/** Parses `Retry-After`, given as delta seconds or as an HTTP date. */
export function parseRetryAfter(
  value: string | null,
  now: number = Date.now(),
): number {
  const text = value?.trim() ?? '';
  if (/^\d+$/.test(text)) return Number(text);

  const date = Date.parse(text);
  if (Number.isNaN(date)) return DEFAULT_RETRY_AFTER_SECONDS;
  return Math.max(0, Math.ceil((date - now) / 1000));
}
