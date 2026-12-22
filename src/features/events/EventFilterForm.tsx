import { Funnel, X } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  fromBound,
  isDateInput,
  toBound,
  toLocalInput,
} from '../../shared/lib/dates';
import { Button } from '../../shared/ui/Button';
import { Field } from '../../shared/ui/Field';
import { EndpointSelect } from '../endpoints/EndpointSelect';
import { EVENT_STATUSES, type EventFilters } from './filters';

const schema = z
  .object({
    status: z.string(),
    eventType: z.string().trim().max(128, 'At most 128 characters'),
    endpointId: z.string(),
    from: z.string().refine(isDateInput, 'Enter a valid date'),
    to: z.string().refine(isDateInput, 'Enter a valid date'),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    error: '"To" must not be before "From"',
  });

type Values = z.infer<typeof schema>;

const toValues = (filters: EventFilters): Values => ({
  status: filters.status ?? '',
  eventType: filters.eventType ?? '',
  endpointId: filters.endpointId ?? '',
  from: filters.from ? toLocalInput(filters.from) : '',
  to: filters.to ? toLocalInput(filters.to) : '',
});

const toParams = (values: Values): Record<string, string> =>
  Object.fromEntries(
    Object.entries({
      ...values,
      from: values.from && fromBound(values.from),
      to: values.to && toBound(values.to),
    }).filter(([, value]) => value !== ''),
  );

export function EventFilterForm({
  filters,
  onApply,
}: {
  filters: EventFilters;
  onApply: (params: Record<string, string>) => void;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    // Follows the URL, for example on Back.
    values: toValues(filters),
  });

  return (
    <form
      noValidate
      aria-label="Filters"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(event) =>
        void handleSubmit((values) => {
          onApply(toParams(values));
        })(event)
      }
    >
      <Field label="Status">
        {(props) => (
          <select {...props} {...register('status')}>
            <option value="">Any status</option>
            {EVENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Event type" error={errors.eventType?.message}>
        {(props) => <input {...props} {...register('eventType')} />}
      </Field>
      <Field label="Endpoint">
        {(props) => (
          <EndpointSelect
            selected={filters.endpointId ?? ''}
            {...props}
            {...register('endpointId')}
          />
        )}
      </Field>
      <Field label="From" error={errors.from?.message}>
        {(props) => (
          <input type="datetime-local" {...props} {...register('from')} />
        )}
      </Field>
      <Field label="To" error={errors.to?.message}>
        {(props) => (
          <input type="datetime-local" {...props} {...register('to')} />
        )}
      </Field>
      <div className="flex items-end gap-2">
        <Button type="submit">
          <Funnel aria-hidden="true" />
          Apply filters
        </Button>
        <Button
          onClick={() => {
            reset(toValues({}));
            onApply({});
          }}
        >
          <X aria-hidden="true" />
          Clear
        </Button>
      </div>
    </form>
  );
}
