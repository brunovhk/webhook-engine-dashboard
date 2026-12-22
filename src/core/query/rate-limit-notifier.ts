import { toast } from 'sonner';

const TOAST_ID = 'rate-limit';

/** One toast that counts down until requests are accepted again. */
export function createRateLimitNotifier() {
  let timer: ReturnType<typeof setInterval> | undefined;
  let until = 0;

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };

  const render = () => {
    const seconds = Math.ceil((until - Date.now()) / 1000);
    if (seconds <= 0) {
      stop();
      toast.dismiss(TOAST_ID);
      return;
    }
    toast.warning(`Too many requests. Try again in ${String(seconds)}s.`, {
      id: TOAST_ID,
      duration: Infinity,
      // Otherwise the next tick would bring a closed toast back.
      onDismiss: stop,
    });
  };

  return {
    notify: (retryAfterSeconds: number) => {
      until = Math.max(until, Date.now() + retryAfterSeconds * 1000);
      timer ??= setInterval(render, 1000);
      render();
    },
    stop,
  };
}
