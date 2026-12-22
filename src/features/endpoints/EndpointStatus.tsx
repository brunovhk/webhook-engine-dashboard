export function ActiveBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${isActive ? 'bg-green-100 text-green-900' : 'bg-slate-200 text-slate-700'}`}
    >
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

export function ReadOnlyBadge() {
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber-900">
      Read-only demo
    </span>
  );
}
