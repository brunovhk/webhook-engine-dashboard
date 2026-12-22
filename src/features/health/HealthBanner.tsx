import { useHealth } from './useHealth';

export function HealthBanner() {
  const { status, checks } = useHealth();
  if (status !== 'degraded' && status !== 'unreachable') return null;

  const down = Object.entries(checks ?? {})
    .filter(([, value]) => value === 'down')
    .map(([name]) => (name === 'postgres' ? 'PostgreSQL' : 'Redis'));

  return (
    <p
      role="alert"
      className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 sm:px-6"
    >
      {status === 'unreachable'
        ? 'The backend cannot be reached. Data on screen may be out of date.'
        : `The backend is degraded: ${down.join(' and ') || 'a dependency'} is down.`}
    </p>
  );
}
