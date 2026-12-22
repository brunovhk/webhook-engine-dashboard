import { describe, expect, it } from 'vitest';
import { isDateInput, toBound } from './dates';

describe('date inputs', () => {
  it('accepts an empty value and a date', () => {
    expect(isDateInput('')).toBe(true);
    expect(isDateInput('2026-01-15T10:00')).toBe(true);
  });

  it('rejects what cannot be converted', () => {
    expect(isDateInput('20266-01-15T10:00')).toBe(false);
  });

  it('covers the whole minute of an upper bound', () => {
    expect(toBound('2026-01-15T10:00')).toBe(
      new Date('2026-01-15T10:00:59.999').toISOString(),
    );
  });
});
