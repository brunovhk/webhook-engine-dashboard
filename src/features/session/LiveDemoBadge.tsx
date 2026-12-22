import { useSession } from '../../core/query/api-context';
import type { SessionStatus } from '../../core/http/session-manager';

const LABELS: Record<SessionStatus, string> = {
  unknown: 'Live demo',
  active: 'Live demo',
  'signing-out': 'Signing out',
  'signed-out': 'Signed out',
  unavailable: 'Demo disabled',
  'rate-limited': 'Demo paused',
  error: 'Session error',
};

export function LiveDemoBadge() {
  const { status } = useSession();
  return (
    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-indigo-700">
      {LABELS[status]}
    </span>
  );
}
