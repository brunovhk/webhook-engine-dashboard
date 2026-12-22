import { z } from 'zod';

export const PRESETS = {
  '1h': { label: 'Last 1h', ms: 60 * 60 * 1000 },
  '24h': { label: 'Last 24h', ms: 24 * 60 * 60 * 1000 },
  '7d': { label: 'Last 7d', ms: 7 * 24 * 60 * 60 * 1000 },
} as const;

export type Preset = keyof typeof PRESETS;

export type TimeWindow =
  { preset: Preset } | { preset: 'custom'; from: string; to: string };

export const DEFAULT_WINDOW: TimeWindow = { preset: '24h' };

const date = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a date and time');

/** Accepts `datetime-local` values as well as ISO 8601 strings. */
export const customRangeSchema = z
  .object({ from: date, to: date })
  .refine(({ from, to }) => Date.parse(from) < Date.parse(to), {
    path: ['to'],
    error: '"To" must be after "From"',
  });

const isPreset = (value: string): value is Preset =>
  Object.hasOwn(PRESETS, value);

/** Anything invalid in the URL falls back to the default window. */
export function readWindow(params: URLSearchParams): TimeWindow {
  const preset = params.get('window') ?? '';
  if (preset === 'custom') {
    const range = customRangeSchema.safeParse({
      from: params.get('from'),
      to: params.get('to'),
    });
    return range.success ? { preset, ...range.data } : DEFAULT_WINDOW;
  }
  return isPreset(preset) ? { preset } : DEFAULT_WINDOW;
}

export function writeWindow(window: TimeWindow): Record<string, string> {
  return window.preset === 'custom'
    ? { window: 'custom', from: window.from, to: window.to }
    : { window: window.preset };
}

/** Resolved at fetch time, so a relative window keeps a stable query key. */
export function toQuery(window: TimeWindow, now: number = Date.now()) {
  if (window.preset === 'custom') {
    return {
      from: new Date(window.from).toISOString(),
      to: new Date(window.to).toISOString(),
    };
  }
  return { from: new Date(now - PRESETS[window.preset].ms).toISOString() };
}
