import type { components } from '../../core/api/schema.gen';

type Counts = components['schemas']['DeliveryCountsDto'];

// The reserved status palette of the data-viz guide. Every bar also carries its
// name and value, so color is never the only cue.
const SERIES = [
  { key: 'succeeded', label: 'Succeeded', fill: '#0aac23' },
  { key: 'failed', label: 'Failed', fill: '#f18a59' },
  { key: 'deadLettered', label: 'Dead-lettered', fill: '#dc3c3d' },
  { key: 'pending', label: 'Pending', fill: '#fbb315' },
] as const;

export function toStatusSeries(counts: Counts) {
  return SERIES.map(({ key, label, fill }) => ({
    label,
    fill,
    count: counts[key],
  }));
}
