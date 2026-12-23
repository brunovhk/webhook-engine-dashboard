import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ActiveBadge } from './EndpointStatus';

describe('ActiveBadge', () => {
  // The name carries the state: the icon and the colour only repeat it.
  it.each([
    [true, 'Active'],
    [false, 'Inactive'],
  ])('names an endpoint with isActive %s as %s', (isActive, label) => {
    render(<ActiveBadge isActive={isActive} />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
