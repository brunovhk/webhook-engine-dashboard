export const NO_DATA = 'No data';

export const formatCount = (value: number): string =>
  value.toLocaleString('en-US');

export const formatRate = (rate: number | null): string =>
  rate === null ? NO_DATA : `${(rate * 100).toFixed(1)}%`;

export const formatLatency = (ms: number | null): string =>
  ms === null ? NO_DATA : `${formatCount(ms)} ms`;
