import { Inbox, RefreshCw, TriangleAlert } from 'lucide-react';
import { cn } from '../lib/cn';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-slate-200', className)}
    />
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 py-8 text-slate-600">
      <Inbox aria-hidden="true" className="size-6 text-slate-400" />
      <p className="px-4 text-center text-sm">{message}</p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="space-y-3 py-6 text-center">
      <TriangleAlert
        aria-hidden="true"
        className="mx-auto size-6 text-red-600"
      />
      <p className="text-sm text-red-700">{message}</p>
      <Button onClick={onRetry}>
        <RefreshCw aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}
