import { Lock, Webhook } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAccess, useApi, useSession } from '../../core/query/api-context';
import { Brand } from '../../shared/ui/Brand';
import { Button } from '../../shared/ui/Button';
import { PageStatus } from '../../shared/ui/PageStatus';
import { Countdown } from './Countdown';
import { describeSession } from './describe';
import { EventPath } from './EventPath';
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
    <main className="flex min-h-screen flex-col lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <title>Sign in · Webhook Engine</title>
      <div className="flex flex-1 items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm space-y-5">
          <div className="space-y-2">
            {/* The navy panel, with its mark, is below the fold on a phone. */}
            <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-ink-950 text-signal lg:hidden">
              <Webhook aria-hidden="true" className="size-6" />
            </span>
            <h1
              ref={headingRef}
              tabIndex={-1}
              aria-describedby={messageId}
              className="text-2xl font-semibold tracking-tight outline-none"
            >
              Webhook Engine Dashboard
            </h1>
            <p className="text-sm text-slate-600">
              A live demo with sandbox data. No account needed, and the session
              lasts one hour.
            </p>
          </div>
          {state.status === 'rate-limited' && (
            <Countdown key={state.retryAt} until={state.retryAt} />
          )}
          <div id={messageId} role="status">
            {problem && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
                {problem}
              </p>
            )}
            {!problem && hasLeft && (
              <p className="rounded-md bg-brand-50 px-3 py-2 text-sm text-brand-700">
                You signed out.
              </p>
            )}
          </div>
          <Button
            variant="primary"
            className="w-full py-2.5"
            aria-disabled={isEntering || waiting || isDisabled}
            onClick={() => {
              if (!isEntering && !waiting && !isDisabled) void enter();
            }}
          >
            {isEntering ? 'Entering…' : 'Enter live demo'}
          </Button>
          <p className="flex items-start gap-2 text-xs text-slate-600">
            <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            The session is an HttpOnly cookie: this page never holds an API key.
          </p>
        </div>
      </div>

      <div className="on-ink flex flex-col justify-center gap-10 bg-linear-to-br from-ink-950 to-ink-900 px-6 py-10 sm:px-12 lg:order-first">
        <Brand className="max-lg:hidden" />
        <div className="max-w-xl space-y-3">
          <p className="text-3xl font-semibold tracking-tight text-balance text-white sm:text-4xl">
            Follow every webhook from the event to your endpoint.
          </p>
          <p className="text-base text-ink-300">
            Watch deliveries, inspect each attempt and replay what failed.
          </p>
        </div>
        <EventPath />
      </div>
    </main>
  );
}
