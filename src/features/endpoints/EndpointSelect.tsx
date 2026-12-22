import type { ComponentProps } from 'react';
import { useEndpointOptions } from './queries';

/**
 * Filters by endpoint. A selected id that is not listed (deleted, or beyond
 * the first hundred) stays selectable, so the control never claims "All".
 */
export function EndpointSelect({
  selected,
  ...props
}: ComponentProps<'select'> & { selected: string }) {
  const endpoints = useEndpointOptions().data?.data ?? [];
  const isListed = endpoints.some(({ id }) => id === selected);

  // One keyed list: the selected option survives the arrival of the others.
  const options = endpoints.map(({ id, url }) => (
    <option key={id} value={id}>
      {url} ({id.slice(0, 8)})
    </option>
  ));
  if (selected && !isListed) {
    options.unshift(
      <option key={selected} value={selected}>
        Endpoint {selected.slice(0, 8)}
      </option>,
    );
  }

  return (
    <select {...props}>
      <option value="">All endpoints</option>
      {options}
    </select>
  );
}
