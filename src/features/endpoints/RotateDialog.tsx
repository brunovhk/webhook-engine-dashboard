import { KeyRound } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { Field } from '../../shared/ui/Field';
import { FormError } from '../../shared/ui/FormError';

const MAX_GRACE_SECONDS = 604_800;

const schema = z.object({
  gracePeriodSeconds: z
    .string()
    .trim()
    .refine(
      (value) => /^\d+$/.test(value) && Number(value) <= MAX_GRACE_SECONDS,
      `Enter a whole number from 0 to ${String(MAX_GRACE_SECONDS)}`,
    ),
});

interface RotateDialogProps {
  isPending: boolean;
  error: Error | null;
  onConfirm: (gracePeriodSeconds: number) => void;
  onCancel: () => void;
}

export function RotateDialog({
  isPending,
  error,
  onConfirm,
  onCancel,
}: RotateDialogProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { gracePeriodSeconds: '86400' },
  });

  return (
    // While the request runs, its secret must have somewhere to arrive.
    <Dialog
      title="Rotate secret"
      onClose={isPending ? () => undefined : onCancel}
    >
      <form
        noValidate
        className="mt-3 space-y-4"
        onSubmit={(event) =>
          void handleSubmit(({ gracePeriodSeconds }) => {
            if (!isPending) onConfirm(Number(gracePeriodSeconds));
          })(event)
        }
      >
        <Field
          label="Grace period (seconds)"
          hint="How long the current secret keeps signing. 0 revokes it at once; 86400 is one day."
          error={errors.gracePeriodSeconds?.message}
        >
          {(control) => (
            <input
              inputMode="numeric"
              {...control}
              {...register('gracePeriodSeconds')}
            />
          )}
        </Field>
        <FormError error={error} />
        <div className="flex justify-end gap-2">
          <Button
            aria-disabled={isPending}
            onClick={() => {
              if (!isPending) onCancel();
            }}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" aria-disabled={isPending}>
            <KeyRound aria-hidden="true" />
            {isPending ? 'Rotating…' : 'Rotate'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
