import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { PROTECTED_KEY } from '../../core/query/api-context';
import { cn } from '../../shared/lib/cn';
import { Button } from '../../shared/ui/Button';

/**
 * Fetching again usually changes nothing on screen, above all with Live on, so
 * the button says what it did.
 */
export function RefreshButton() {
  const queryClient = useQueryClient();
  const [isBusy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState('');

  const refresh = async () => {
    setBusy(true);
    setOutcome('');
    const filters = { queryKey: [PROTECTED_KEY], type: 'active' } as const;
    await queryClient.refetchQueries(filters);
    const failed = queryClient
      .getQueryCache()
      .findAll(filters)
      .some((query) => query.state.status === 'error');
    setOutcome(
      failed
        ? 'Could not refresh.'
        : `Updated at ${new Date().toLocaleTimeString()}`,
    );
    setBusy(false);
  };

  return (
    <div className="flex items-center gap-3">
      <span role="status" className="text-xs text-slate-600">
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
