import type { SessionState } from '../../core/http/session-manager';
import { useApi, useSession } from '../../core/query/api-context';
import { Button } from '../../shared/ui/Button';

function describe(state: SessionState): string {
  switch (state.status) {
    case 'unknown':
      return 'Demo session: connecting on first use.';
    case 'active':
      return state.signOutError ?? 'Demo session active.';
    case 'signing-out':
      return 'Signing out…';
    case 'signed-out':
      return 'You signed out. Start a new session to see data again.';
    case 'unavailable':
      return 'The live demo is disabled on this backend, so no data can be shown.';
    case 'rate-limited':
      return `Too many new sessions. Try again after ${new Date(state.retryAt).toLocaleTimeString()}.`;
    case 'error':
      return state.message;
  }
}

export function SessionBanner() {
  const { session } = useApi();
  const state = useSession();
  const busy = state.status === 'signing-out';

  return (
    <section
      aria-label="Demo session"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-slate-100 px-4 py-2 sm:px-6"
    >
      <p role="status" className="mr-auto text-sm text-slate-700">
        {describe(state)}
      </p>
      {state.status !== 'unavailable' && (
        <div className="flex gap-2">
          <Button
            disabled={busy}
            onClick={() => {
              void session.startNew();
            }}
          >
            New Demo Session
          </Button>
          <Button
            disabled={busy || state.status === 'signed-out'}
            onClick={() => {
              void session.signOut();
            }}
          >
            Sign Out
          </Button>
        </div>
      )}
    </section>
  );
}
