import { describe, expect, it } from 'vitest';
import { readWindow, toQuery } from './time-window';

const NOW = Date.parse('2026-01-15T12:00:00.000Z');
const read = (search: string) => readWindow(new URLSearchParams(search));

describe('time window', () => {
  it.each([
    ['1h', '2026-01-15T11:00:00.000Z'],
    ['24h', '2026-01-14T12:00:00.000Z'],
    ['7d', '2026-01-08T12:00:00.000Z'],
  ] as const)('resolves %s from the current time', (preset, from) => {
    expect(toQuery(read(`window=${preset}`), NOW)).toEqual({ from });
  });

  it('keeps a custom range', () => {
    const range = {
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-02T00:00:00.000Z',
    };
    const params = new URLSearchParams({ window: 'custom', ...range });

    expect(toQuery(readWindow(params), NOW)).toEqual(range);
  });

  it.each([
    '',
    'window=1y',
    'window=toString',
    'window=custom',
    'window=custom&from=nope&to=2026-01-02',
    'window=custom&from=2026-01-02&to=2026-01-01',
  ])('falls back to 24h for "%s"', (search) => {
    expect(read(search)).toEqual({ preset: '24h' });
  });
});
