import { Webhook } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAccess, useApi, useSession } from '../../core/query/api-context';
import { Button } from '../../shared/ui/Button';
import { PageStatus } from '../../shared/ui/PageStatus';
import { Countdown } from './Countdown';
import { describeSession } from './describe';
import { returnPath } from './return-path';
import { useIsWaiting } from './useIsWaiting';

export function LoginPage() {
  const { session } = useApi();
  const access = useAccess();
  const state = useSession();
  const waiting = useIsWaiting(state);
  const [isEntering, setEntering] = useState(false);
  const location = useLocation();
  const locationState: unknown = location.state;
  const messageId = useId();
  const hasLeft = access.kind === 'out' && access.reason === 'signed-out';
  // Signing out removed what had the focus. The heading takes it, and is
  // described by the confirmation, so that both are read out.
  const headingRef = useCallback(
    (heading: HTMLHeadingElement | null) => {
      if (hasLeft) heading?.focus();
    },
    [hasLeft],
  );

  useEffect(() => {
    void session.probe();
  }, [session]);

  if (access.kind === 'checking') {
    return <PageStatus message="Checking your session…" />;
  }
  if (access.kind === 'in') {
    return (
      <Navigate
        to={returnPath(locationState)}
        replace
        // The new page takes the focus of the button that was pressed.
        state={isEntering ? { entered: true } : null}
      />
    );
  }

  const isDisabled = state.status === 'unavailable';
  let problem: string | null = null;
  if (['unavailable', 'rate-limited', 'error'].includes(state.status)) {
    problem = describeSession(state);
  } else if (access.kind === 'probe-failed' && !isEntering) {
    problem = 'The backend cannot be reached. Try again in a moment.';
  }

  const enter = async () => {
    setEntering(true);
    // Left as it is on success, so that the redirect below does not change.
    if (!(await session.startNew())) setEntering(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <title>Sign in · Webhook Engine</title>
      <div className="w-full max-w-sm space-y-5 rounded-lg border border-slate-200 bg-white p-6 text-center shadow-sm">
        <Webhook
          aria-hidden="true"
          className="mx-auto size-8 text-indigo-600"
        />
        <div className="space-y-2">
          <h1
            ref={headingRef}
            tabIndex={-1}
            aria-describedby={messageId}
            className="text-xl font-semibold tracking-tight outline-none"
          >
            Webhook Engine Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Watch deliveries, inspect attempts and replay dead letters in a
            sandboxed demo. No account needed; the session lasts one hour.
          </p>
        </div>
        {state.status === 'rate-limited' && (
          <Countdown key={state.retryAt} until={state.retryAt} />
        )}
        <div id={messageId} role="status">
          {problem && <p className="text-sm text-red-700">{problem}</p>}
          {!problem && hasLeft && (
            <p className="text-sm text-slate-700">You signed out.</p>
          )}
        </div>
        <Button
          className="w-full border-indigo-600 bg-indigo-600 py-2 text-white hover:bg-indigo-700"
          aria-disabled={isEntering || waiting || isDisabled}
          onClick={() => {
            if (!isEntering && !waiting && !isDisabled) void enter();
          }}
        >
          {isEntering ? 'Entering…' : 'Enter live demo'}
        </Button>
      </div>
    </main>
  );
}
