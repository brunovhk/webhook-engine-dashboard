import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '../../shared/ui/Button';
import {
  customRangeSchema,
  PRESETS,
  type Preset,
  type TimeWindow,
} from './time-window';

type Range = z.infer<typeof customRangeSchema>;

const PRESET_KEYS: readonly Preset[] = ['1h', '24h', '7d'];

/** The `datetime-local` form of an ISO string, in the viewer's time zone. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

interface Props {
  value: TimeWindow;
  onChange: (window: TimeWindow) => void;
}

export function TimeWindowSelector({ value, onChange }: Props) {
  // Opened by the button but not applied yet. An applied range is in the URL.
  const [isDrafting, setDrafting] = useState(false);
  const showCustom = isDrafting || value.preset === 'custom';
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Range>({
    resolver: zodResolver(customRangeSchema),
    // Unlike `defaultValues`, follows the URL when it changes.
    values:
      value.preset === 'custom'
        ? { from: toLocalInput(value.from), to: toLocalInput(value.to) }
        : { from: '', to: '' },
  });

  const error = errors.from ?? errors.to;
  const apply = handleSubmit(({ from, to }) => {
    setDrafting(false);
    onChange({
      preset: 'custom',
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
    });
  });

  return (
    <div className="space-y-2">
      <div role="group" aria-label="Time window" className="flex gap-2">
        {PRESET_KEYS.map((preset) => (
          <Button
            key={preset}
            aria-pressed={!showCustom && value.preset === preset}
            onClick={() => {
              setDrafting(false);
              onChange({ preset });
            }}
          >
            {PRESETS[preset].label}
          </Button>
        ))}
        <Button
          aria-pressed={showCustom}
          onClick={() => {
            setDrafting(true);
          }}
        >
          Custom
        </Button>
      </div>

      {showCustom && (
        <form
          noValidate
          onSubmit={(event) => void apply(event)}
          className="flex flex-wrap items-end gap-2"
        >
          {(['from', 'to'] as const).map((name) => (
            <label key={name} className="text-xs font-medium text-slate-600">
              {name === 'from' ? 'From' : 'To'}
              <input
                type="datetime-local"
                aria-invalid={errors[name] !== undefined}
                aria-describedby={error ? 'custom-range-error' : undefined}
                className="mt-1 block rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
                {...register(name)}
              />
            </label>
          ))}
          <Button type="submit">Apply</Button>
          {error && (
            <p
              id="custom-range-error"
              role="alert"
              className="w-full text-sm text-red-700"
            >
              {error.message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
