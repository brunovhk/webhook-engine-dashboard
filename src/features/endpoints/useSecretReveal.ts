import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';

/**
 * Holds a one-time secret in component state, and nowhere else, until it is
 * dismissed. Navigation is blocked meanwhile, so it cannot be lost by accident.
 */
export function useSecretReveal() {
  const [secret, setSecret] = useState<string | null>(null);
  // Read by the blocker, which must see a dismissal before the next render.
  const isOpen = useRef(false);
  const blocker = useBlocker(useCallback(() => isOpen.current, []));

  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset();
  }, [blocker]);

  // The browser asks before a reload or a closed tab discards it.
  useEffect(() => {
    if (secret === null) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [secret]);

  return {
    secret,
    reveal: useCallback((value: string) => {
      isOpen.current = true;
      setSecret(value);
    }, []),
    dismiss: useCallback(() => {
      isOpen.current = false;
      setSecret(null);
    }, []),
  };
}
