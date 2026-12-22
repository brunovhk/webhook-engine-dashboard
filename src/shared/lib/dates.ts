/** An empty input, or one that can be turned into a date. */
export const isDateInput = (value: string): boolean =>
  value === '' || !Number.isNaN(new Date(value).getTime());

export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleString();

/** The `datetime-local` form of an ISO string, in the viewer's time zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

/** Inputs have minute precision: a lower bound starts with its minute. */
export const fromBound = (value: string): string =>
  new Date(value).toISOString();

/** An upper bound covers the whole of its minute. */
export function toBound(value: string): string {
  const date = new Date(value);
  date.setSeconds(59, 999);
  return date.toISOString();
}
