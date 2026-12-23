import { ListRestart } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import type { components } from '../../core/api/schema.gen';
import { fromBound, isDateInput, toBound } from '../../shared/lib/dates';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { Field } from '../../shared/ui/Field';
import { EndpointSelect } from '../endpoints/EndpointSelect';
import { ReplayFeedback } from '../replay/ReplayFeedback';
import { useDeadLetterCount, type DeadLetterFilters } from './queries';

type Body = components['schemas']['ReplayDeadLettersDto'];

const schema = z
  .object({
    endpointId: z.string(),
    eventType: z.string().trim().max(128, 'At most 128 characters'),
    from: z.string().refine(isDateInput, 'Enter a valid date'),
    to: z.string().refine(isDateInput, 'Enter a valid date'),
    limit: z
      .string()
      .trim()
      .refine(
        (value) =>
          value === '' ||
          (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 500),
        'Enter a whole number from 1 to 500',
      ),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    error: '"To" must not be before "From"',
  });

type Values = z.infer<typeof schema>;

/** Only the filled fields: the backend rejects empty ones. */
const toBody = ({ endpointId, eventType, from, to, limit }: Values): Body => ({
  ...(endpointId && { endpointId }),
  ...(eventType && { eventType }),
  ...(from && { from: fromBound(from) }),
  ...(to && { to: toBound(to) }),
  ...(limit && { limit: Number(limit) }),
});

interface BatchReplayDialogProps {
  filters: DeadLetterFilters;
  isPending: boolean;
  data: components['schemas']['ReplayResultDto'] | undefined;
  error: Error | null;
  onReplay: (body: Body) => void;
  onClose: () => void;
}

export function BatchReplayDialog({
  filters,
  isPending,
  data,
  error,
  onReplay,
  onClose,
}: BatchReplayDialogProps) {
  const {
    register,
    handleSubmit,
    control,
    getValues,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      endpointId: filters.endpointId ?? '',
      eventType: filters.eventType ?? '',
      from: '',
      to: '',
      limit: '',
    },
  });
  const [endpointId, from, to] = useWatch({
    control,
    name: ['endpointId', 'from', 'to'],
  });
  // Read when the field is left, rather than on every key.
  const [eventType, setEventType] = useState(filters.eventType ?? '');
  const count = useDeadLetterCount({
    ...(endpointId && { endpointId }),
    ...(eventType && { eventType }),
  }).data;
  const hasDates = from !== '' || to !== '';
  const hasMore = data !== undefined && data.remaining > 0;

  return (
    // The request and its result belong to the page: closing loses nothing.
    <Dialog title="Replay dead letters" onClose={onClose}>
      <form
        noValidate
        className="mt-3 space-y-3"
        onSubmit={(event) =>
          void handleSubmit((values) => {
            onReplay(toBody(values));
          })(event)
        }
      >
        <Field label="Endpoint">
          {(props) => (
            <EndpointSelect
              selected={endpointId}
              {...props}
              {...register('endpointId')}
            />
          )}
        </Field>
        <Field label="Event type" error={errors.eventType?.message}>
          {(props) => (
            <input
              {...props}
              {...register('eventType', {
                onBlur: () => {
                  setEventType(getValues('eventType').trim());
                },
              })}
            />
          )}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Deliveries created from" error={errors.from?.message}>
            {(props) => (
              <input type="datetime-local" {...props} {...register('from')} />
            )}
          </Field>
          <Field label="Deliveries created to" error={errors.to?.message}>
            {(props) => (
              <input type="datetime-local" {...props} {...register('to')} />
            )}
          </Field>
        </div>
        <Field
          label="Limit (optional)"
          hint="1 to 500 deliveries, least recently attempted first. 100 when empty."
          error={errors.limit?.message}
        >
          {(props) => (
            <input inputMode="numeric" {...props} {...register('limit')} />
          )}
        </Field>
        {!hasDates && count !== undefined && (
          <p className="text-sm text-slate-600">
            Dead letters matching now: {count}. Those on disabled or deleted
            endpoints will be skipped.
          </p>
        )}
        <ReplayFeedback data={data} error={error} isBatch />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button type="submit" variant="primary" aria-disabled={isPending}>
            <ListRestart aria-hidden="true" />
            {isPending
              ? 'Replaying…'
              : hasMore
                ? 'Replay again'
                : 'Replay matching'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
