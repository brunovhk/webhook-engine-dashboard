import { useEffect, useState } from 'react';

const secondsUntil = (time: number) =>
  Math.max(0, Math.ceil((time - Date.now()) / 1000));

/**
 * Seconds left of a rate limit. Hidden from screen readers, which hear the time
 * it lifts once instead of a number every second.
 */
export function Countdown({ until }: { until: number }) {
  const [seconds, setSeconds] = useState(() => secondsUntil(until));

  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds(secondsUntil(until));
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [until]);

  return seconds > 0 ? (
    <p aria-hidden="true" className="text-sm text-slate-600">
      Available again in {seconds}s
    </p>
  ) : null;
}
