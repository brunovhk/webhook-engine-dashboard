import { Webhook } from 'lucide-react';
import { cn } from '../lib/cn';

/** The product's mark and name, for the navy surfaces. */
export function Brand({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-center gap-2.5 text-white', className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-signal text-ink-950">
        <Webhook aria-hidden="true" className="size-5" />
      </span>
      <span className="text-base font-semibold tracking-tight">
        Webhook Engine
      </span>
    </p>
  );
}
