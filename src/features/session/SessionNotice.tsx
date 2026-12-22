import { useApi, useSession } from '../../core/query/api-context';
import { Button } from '../../shared/ui/Button';
import { describeSession } from './describe';
import { useIsWaiting } from './useIsWaiting';

/** Speaks up only when the session has a problem. */
export function SessionNotice() {
  const { session } = useApi();
  const state = useSession();
  const waiting = useIsWaiting(state);
  const signOutFailed =
    (state.status === 'active' && state.signOutError !== undefined) ||
    (state.status === 'error' && state.signOutFailed === true);
  const hasProblem =
    signOutFailed ||
    state.status === 'rate-limited' ||
    state.status === 'error';

  // The live region stays mounted, or its first message would not be read.
  return (
    <div role="status">
      {hasProblem && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-amber-200 bg-amber-50 px-4 py-2 sm:px-6">
          <p className="mr-auto text-sm text-amber-900">
            {describeSession(state)}
          </p>
          <Button
            aria-disabled={waiting}
            onClick={() => {
              void (signOutFailed ? session.signOut() : session.startNew());
            }}
          >
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
