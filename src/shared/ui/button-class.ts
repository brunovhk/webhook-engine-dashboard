import { cn } from '../lib/cn';

const VARIANTS = {
  secondary:
    'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-pressed:text-brand-700',
  primary: 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700',
  danger: 'border-red-700 bg-red-700 text-white hover:bg-red-800',
};

/** Also for links that look like buttons. */
export const buttonClass = (variant: keyof typeof VARIANTS = 'secondary') =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
    VARIANTS[variant],
  );

export type ButtonVariant = keyof typeof VARIANTS;
