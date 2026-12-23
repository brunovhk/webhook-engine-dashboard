import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { buttonClass, type ButtonVariant } from './button-class';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
}

export function Button({
  className,
  variant = 'secondary',
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(buttonClass(variant), className)}
      {...props}
    />
  );
}
