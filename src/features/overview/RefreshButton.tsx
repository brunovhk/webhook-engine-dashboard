import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PROTECTED_KEY } from '../../core/query/api-context';
import { cn } from '../../shared/lib/cn';
import { Button } from '../../shared/ui/Button';

const OUTCOME_MS = 6000;

/**
 * Fetching again usually changes nothing on screen, above all with Live on, so
 * the button says what it did.
 */
export function RefreshButton() {
  const queryClient = useQueryClient();
  const [isBusy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState('');

  // Live keeps fetching afterwards, so the message would soon be wrong.
  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(() => {
      setOutcome('');
    }, OUTCOME_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [outcome]);

  const refresh = async () => {
    setBusy(true);
    setOutcome('');
    const filters = { queryKey: [PROTECTED_KEY], type: 'active' } as const;
    await queryClient.refetchQueries(filters);
    const failed = queryClient
      .getQueryCache()
      .findAll(filters)
      .some(
        ({ state }) =>
          // Offline, a query waits without fetching and keeps its old success.
          state.status === 'error' || state.fetchStatus === 'paused',
      );
    setOutcome(
      failed
        ? 'Could not refresh.'
        : `Updated at ${new Date().toLocaleTimeString()}`,
    );
    setBusy(false);
  };

  return (
    <div className="flex items-center gap-3">
      <span role="status" className="text-xs text-slate-600 empty:-mr-3">
        {outcome}
      </span>
      <Button
        aria-disabled={isBusy}
        onClick={() => {
          if (!isBusy) void refresh();
        }}
      >
        <RefreshCw
          aria-hidden="true"
          className={cn(isBusy && 'motion-safe:animate-spin')}
        />
        {isBusy ? 'Refreshing…' : 'Refresh'}
      </Button>
    </div>
  );
}
