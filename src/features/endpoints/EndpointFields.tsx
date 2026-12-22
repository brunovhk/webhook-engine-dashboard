import { Save } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '../../shared/ui/Button';
import { Field } from '../../shared/ui/Field';
import { FormError } from '../../shared/ui/FormError';
import { endpointSchema, type EndpointForm } from './form';
import { useEndpoints } from './queries';
import { sandboxOrigin, SANDBOX_RECEIVERS } from './sandbox';

interface EndpointFieldsProps {
  defaultValues: EndpointForm;
  submitLabel: string;
  isPending: boolean;
  /** Nothing more to submit. */
  isDone?: boolean;
  error: Error | null;
  onSubmit: (values: EndpointForm) => void;
}

/** The form shared by the create and edit pages. */
export function EndpointFields({
  defaultValues,
  submitLabel,
  isPending,
  isDone = false,
  error,
  onSubmit,
}: EndpointFieldsProps) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<EndpointForm>({
    resolver: zodResolver(endpointSchema),
    defaultValues,
  });
  const endpoints = useEndpoints(1);
  const origin = sandboxOrigin(
    endpoints.data?.data.map((endpoint) => endpoint.url) ?? [],
  );

  return (
    <form
      noValidate
      className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-5"
      onSubmit={(event) =>
        void handleSubmit((values) => {
          // The button stays focusable while busy, so it can still submit.
          if (!isPending && !isDone) onSubmit(values);
        })(event)
      }
    >
      <Field label="URL" error={errors.url?.message}>
        {(control) => <input type="url" {...control} {...register('url')} />}
      </Field>
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="mb-1 text-xs text-slate-600">
          Sandbox receivers of the live demo
        </legend>
        {SANDBOX_RECEIVERS.map((name) => (
          <Button
            key={name}
            onClick={() => {
              setValue('url', `${origin}/sandbox/receiver/${name}`, {
                shouldDirty: true,
                shouldValidate: true,
              });
            }}
          >
            {name}
          </Button>
        ))}
      </fieldset>
      <Field label="Description (optional)" error={errors.description?.message}>
        {(control) => <input {...control} {...register('description')} />}
      </Field>
      <Field
        label="Event types"
        hint='Separated by commas or spaces. "*" subscribes to every type.'
        error={errors.eventTypes?.message}
      >
        {(control) => <input {...control} {...register('eventTypes')} />}
      </Field>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" {...register('isActive')} />
        Active
      </label>
      <Field label="Timeout (ms)" error={errors.timeoutMs?.message}>
        {(control) => (
          <input inputMode="numeric" {...control} {...register('timeoutMs')} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Rate limit: deliveries (optional)"
          error={errors.rateLimitMax?.message}
        >
          {(control) => (
            <input
              inputMode="numeric"
              {...control}
              {...register('rateLimitMax')}
            />
          )}
        </Field>
        <Field
          label="Rate limit: window in ms (optional)"
          error={errors.rateLimitWindowMs?.message}
        >
          {(control) => (
            <input
              inputMode="numeric"
              {...control}
              {...register('rateLimitWindowMs')}
            />
          )}
        </Field>
      </div>
      <FormError error={error} />
      <Button
        type="submit"
        variant="primary"
        aria-disabled={isPending || isDone}
      >
        <Save aria-hidden="true" />
        {isPending ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
