import { Braces, KeyRound, Send } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../core/http/api-error';
import { Button } from '../../shared/ui/Button';
import { Field } from '../../shared/ui/Field';
import { FormError } from '../../shared/ui/FormError';
import { eventSchema, parsePayload, type EventValues } from './event';
import { randomHex } from './signature';
import { useSendEvent } from './useSendEvent';

const EXAMPLE_PAYLOAD = JSON.stringify(
  { orderId: 'ord_123', total: 4200 },
  null,
  2,
);

export function SendEventForm() {
  const send = useSendEvent();
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    trigger,
    formState: { errors },
  } = useForm<EventValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      eventType: 'order.created',
      payload: EXAMPLE_PAYLOAD,
      idempotencyKey: '',
    },
  });

  const submit = handleSubmit(({ eventType, payload, idempotencyKey }) => {
    const parsed = parsePayload(payload);
    // The button stays focusable while busy, so it can still submit.
    if ('value' in parsed && !send.isPending) {
      send.mutate({
        body: { eventType, payload: parsed.value },
        idempotencyKey,
      });
    }
  });

  const format = () => {
    const parsed = parsePayload(getValues('payload'));
    if ('value' in parsed) {
      setValue('payload', JSON.stringify(parsed.value, null, 2));
    }
    void trigger('payload');
  };

  const { data, error } = send;
  const isConflict = error instanceof ApiError && error.status === 409;

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => void submit(event)}
    >
      <Field label="Event type" error={errors.eventType?.message}>
        {(props) => <input {...props} {...register('eventType')} />}
      </Field>
      <Field label="Payload (JSON object)" error={errors.payload?.message}>
        {(props) => (
          <textarea
            rows={8}
            spellCheck={false}
            {...props}
            className={`${props.className} font-mono`}
            {...register('payload')}
          />
        )}
      </Field>
      <Field
        label="Idempotency-Key (optional)"
        hint="Send the same key again to see a replay; change the payload to see a conflict."
        error={errors.idempotencyKey?.message}
      >
        {(props) => <input {...props} {...register('idempotencyKey')} />}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" aria-disabled={send.isPending}>
          <Send aria-hidden="true" />
          {send.isPending ? 'Sending…' : 'Send event'}
        </Button>
        <Button onClick={format}>
          <Braces aria-hidden="true" />
          Format JSON
        </Button>
        <Button
          onClick={() => {
            setValue('idempotencyKey', `demo-${randomHex(8)}`, {
              shouldValidate: true,
            });
          }}
        >
          <KeyRound aria-hidden="true" />
          Generate key
        </Button>
      </div>
      {isConflict && (
        <p className="text-sm font-medium text-red-800">
          409 Conflict: this key was already used with a different event.
        </p>
      )}
      <FormError error={error} />
      <div role="status">
        {data && (
          <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">
            <p className="font-medium">
              {data.replayed
                ? '200 Replayed: this key was already used, so no new event was created.'
                : '202 Accepted: the event was queued.'}
            </p>
            <p className="break-all">Event {data.event.id}</p>
            <p>
              {data.event.deliveries === 0
                ? 'No endpoint is subscribed to this type, so nothing will be delivered.'
                : `Deliveries: ${String(data.event.deliveries)}`}
            </p>
          </div>
        )}
      </div>
    </form>
  );
}
