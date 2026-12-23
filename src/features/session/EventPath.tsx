import { CornerDownRight, RotateCw } from 'lucide-react';

const STEPS = [
  { name: 'API', detail: 'POST /events' },
  { name: 'Queue', detail: 'BullMQ on Redis' },
  { name: 'Worker', detail: 'signs and sends' },
  { name: 'Your endpoint', detail: 'HMAC-SHA256' },
];

/** The way an event travels, which is what the dashboard lets one watch. */
export function EventPath() {
  return (
    <div>
      <ol
        aria-label="How an event is delivered"
        className="flex flex-col items-stretch xl:flex-row xl:items-center"
      >
        {STEPS.map(({ name, detail }, index) => (
          <li key={name} className="flex flex-col xl:flex-row xl:items-center">
            {index > 0 && (
              <span
                aria-hidden="true"
                className="relative ml-6 block h-5 w-0.5 bg-ink-700 xl:ml-0 xl:h-0.5 xl:w-6"
              >
                <span
                  className="absolute -left-[3px] size-2 rounded-full bg-signal opacity-0 motion-safe:animate-travel-down xl:-top-[3px] xl:left-0 xl:motion-safe:animate-travel"
                  // Inline: the animation shorthand would reset a delay class.
                  style={{ animationDelay: `${String((index - 1) * 0.8)}s` }}
                />
              </span>
            )}
            <span className="block rounded-xl border border-signal/60 bg-ink-800 px-4 py-3 xl:w-32 xl:px-2 xl:text-center">
              <span className="block text-sm font-semibold text-white">
                {name}
              </span>
              <span className="block text-xs text-ink-300">{detail}</span>
            </span>
          </li>
        ))}
      </ol>
      <ul className="mt-4 space-y-1.5 text-sm text-ink-300">
        <li className="flex items-center gap-2">
          <RotateCw
            aria-hidden="true"
            className="size-4 shrink-0 text-signal"
          />
          A failed attempt is retried with backoff.
        </li>
        <li className="flex items-center gap-2">
          <CornerDownRight
            aria-hidden="true"
            className="size-4 shrink-0 text-signal"
          />
          After the last one it waits in the dead-letter queue, ready to replay.
        </li>
      </ul>
    </div>
  );
}
