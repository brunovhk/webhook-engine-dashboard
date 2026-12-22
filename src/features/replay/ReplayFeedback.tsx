import { useEffect, useRef, type ReactNode } from 'react';
import type { components } from '../../core/api/schema.gen';
import { ApiError } from '../../core/http/api-error';
import { FormError } from '../../shared/ui/FormError';

type Result = components['schemas']['ReplayResultDto'];

const plural = (count: number) =>
  `${String(count)} ${count === 1 ? 'delivery' : 'deliveries'}`;

function Summary({
  replayed,
  skipped,
  remaining,
  isBatch,
}: Result & { isBatch: boolean }) {
  if (replayed + skipped + remaining === 0) {
    return (
      <p>
        {isBatch
          ? 'No dead letter matched these filters.'
          : 'Nothing left to replay: the list was out of date.'}
      </p>
    );
  }
  return (
    <>
      <p className="font-medium">Queued again: {plural(replayed)}.</p>
      {skipped > 0 && (
        <p>
          Skipped: {plural(skipped)} matching, whose endpoint is disabled or
          deleted.
        </p>
      )}
      {remaining > 0 && (
        <p>
          Still dead-lettered and eligible now: {plural(remaining)}. This may
          include some that have already failed again.
        </p>
      )}
    </>
  );
}

function Failure({ error }: { error: Error }) {
  const status = error instanceof ApiError ? error.status : null;
  return (
    <div className="space-y-2">
      <FormError error={error} />
      {status === 429 && (
        <p>The replay limit is shared by all visitors of the demo.</p>
      )}
      {(status === null || status >= 500) && (
        <p>
          Some deliveries may have been reset to pending and can take about a
          minute to be sent. Check the list before retrying.
        </p>
      )}
    </div>
  );
}

/**
 * The outcome of a replay. It takes the focus, so that a second click or key
 * press cannot land on a row that moved into the place of the replayed one.
 */
export function ReplayFeedback({
  data,
  error,
  isBatch = false,
  children,
}: {
  isBatch?: boolean;
  data: Result | undefined;
  error: Error | null;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // What was there on mount was already seen, for example in the dialog.
  const seen = useRef(data ?? error);

  useEffect(() => {
    const outcome = data ?? error;
    if (outcome && outcome !== seen.current) ref.current?.focus();
    seen.current = outcome;
  }, [data, error]);

  if (!data && !error) return null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      className="space-y-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
    >
      {error ? (
        <Failure error={error} />
      ) : (
        data && <Summary {...data} isBatch={isBatch} />
      )}
      {children}
    </div>
  );
}
