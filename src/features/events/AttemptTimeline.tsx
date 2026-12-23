import type { components } from '../../core/api/schema.gen';
import { formatDate } from '../../shared/lib/dates';
import { DeliveryStatusBadge } from '../../shared/ui/DeliveryStatusBadge';

type Attempt = components['schemas']['EventAttemptDto'];

export function AttemptTimeline({
  attempts,
}: {
  attempts: readonly Attempt[];
}) {
  return (
    <ol aria-label="Attempts" className="space-y-3">
      {attempts.map((attempt) => (
        <li
          key={`${attempt.endpointId}:${String(attempt.attemptNumber)}`}
          className="rounded-md border border-slate-200 p-3 text-sm"
        >
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Attempt {attempt.attemptNumber}</span>
            <DeliveryStatusBadge status={attempt.status} />
            <span>
              {attempt.httpStatusCode === null
                ? 'No response'
                : `HTTP ${String(attempt.httpStatusCode)}`}
            </span>
            {attempt.latencyMs !== null && <span>{attempt.latencyMs} ms</span>}
          </p>
          <p className="break-all text-slate-600">{attempt.endpointUrl}</p>
          <p className="text-xs text-slate-600">
            Started {formatDate(attempt.startedAt)}
            {attempt.completedAt &&
              ` · completed ${formatDate(attempt.completedAt)}`}
          </p>
          {attempt.errorMessage && (
            <p className="break-words text-red-700">{attempt.errorMessage}</p>
          )}
          {attempt.responseBodySnippet && (
            <details className="mt-1">
              <summary className="cursor-pointer">Response body</summary>
              <pre className="mt-1 max-h-48 overflow-auto rounded-md bg-slate-100 p-2 text-xs break-all whitespace-pre-wrap">
                {attempt.responseBodySnippet}
              </pre>
              <p className="text-xs text-slate-600">
                Only the first 2 KB of a response are kept.
              </p>
            </details>
          )}
        </li>
      ))}
    </ol>
  );
}
