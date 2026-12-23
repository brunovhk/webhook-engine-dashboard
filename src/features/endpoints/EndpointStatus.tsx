import { CircleCheck, CirclePause, Lock } from 'lucide-react';
export function ActiveBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${isActive ? 'bg-green-100 text-green-900' : 'bg-slate-200 text-slate-700'}`}
    >
      {isActive ? (
        <CircleCheck aria-hidden="true" className="size-3" />
      ) : (
        <CirclePause aria-hidden="true" className="size-3" />
      )}
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

export function ReadOnlyBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber-900">
      <Lock aria-hidden="true" className="size-3" />
      Read-only demo
    </span>
  );
}
