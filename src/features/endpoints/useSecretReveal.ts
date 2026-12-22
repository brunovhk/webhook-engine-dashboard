import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';

/**
 * Holds a one-time secret in component state, and nowhere else, until it is
 * dismissed. From the request that will bring it until then, leaving is
 * guarded, so it cannot be lost by accident.
 */
export function useSecretReveal() {
  const [secret, setSecret] = useState<string | null>(null);
  const [isGuarded, setGuarded] = useState(false);
  // Read by the blocker, which must see a change before the next render.
  const guard = useRef(false);
  const blocker = useBlocker(useCallback(() => guard.current, []));

  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset();
  }, [blocker]);

  // The browser asks before a reload or a closed tab discards it.
  useEffect(() => {
    if (!isGuarded) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [isGuarded]);

  const expectSecret = useCallback(() => {
    guard.current = true;
    setGuarded(true);
  }, []);

  return {
    secret,
    /** Call when sending the request, and `dismiss` if it fails. */
    expectSecret,
    reveal: useCallback(
      (value: string) => {
        expectSecret();
        setSecret(value);
      },
      [expectSecret],
    ),
    dismiss: useCallback(() => {
      guard.current = false;
      setGuarded(false);
      setSecret(null);
    }, []),
  };
}
