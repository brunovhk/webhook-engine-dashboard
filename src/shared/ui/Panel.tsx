import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export function Panel({
  title,
  icon: Icon,
  className,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-xl border border-slate-200 bg-white p-5',
        className,
      )}
    >
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
        {Icon && <Icon aria-hidden="true" className="size-4 text-brand-600" />}
        {title}
      </h2>
      {children}
    </section>
  );
}
