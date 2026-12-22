import { Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAccess, useApi, useSession } from '../../core/query/api-context';
import { Button } from '../../shared/ui/Button';
import { PageStatus } from '../../shared/ui/PageStatus';

/**
 * Lets only a visitor with a session past. It redirects by rendering, not by
 * navigating, so a page that guards against leaving is unmounted first and
 * cannot hold the visitor inside.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { session } = useApi();
  const access = useAccess();
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    void session.probe();
  }, [session]);

  if (access.kind === 'checking') {
    return <PageStatus message="Checking your session…" />;
  }
  if (access.kind === 'probe-failed') {
    return (
      <main className="space-y-3 p-6 text-center">
        <title>Webhook Engine</title>
        <h1 className="text-xl font-semibold">The backend cannot be reached</h1>
        <p className="text-sm text-slate-600">
          Your session could not be checked. Try again in a moment.
        </p>
        <Button onClick={() => void session.probe()}>Try again</Button>
      </main>
    );
  }
  if (access.kind === 'out') {
    return (
      <Navigate
        to="/login"
        replace
        // Someone who left on purpose starts over.
        state={
          access.reason === 'signed-out'
            ? null
            : { from: `${pathname}${search}${hash}` }
        }
      />
    );
  }
  return children;
}

/**
 * The page of the current route, taken down while signing out so that it stops
 * asking for data and forgets what it holds.
 */
export function SessionOutlet() {
  const { status } = useSession();
  return status === 'signing-out' ? (
    <PageStatus message="Signing out…" />
  ) : (
    <Suspense fallback={<PageStatus message="Loading page…" />}>
      <Outlet />
    </Suspense>
  );
}
