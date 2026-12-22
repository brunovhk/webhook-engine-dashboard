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

  return (
    // Remounted when the options arrive, so that the value is applied to them.
    <select key={endpoints.length} {...props}>
      <option value="">All endpoints</option>
      {selected && !isListed && (
        <option value={selected}>Endpoint {selected.slice(0, 8)}</option>
      )}
      {endpoints.map((endpoint) => (
        <option key={endpoint.id} value={endpoint.id}>
          {endpoint.url} ({endpoint.id.slice(0, 8)})
        </option>
      ))}
    </select>
  );
}
