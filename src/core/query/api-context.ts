import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Api } from '../http/api-client';
import type { Access, SessionState } from '../http/session-manager';

export const ApiContext = createContext<Api | null>(null);

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error('useApi must be used inside AppProviders');
  return api;
}

export function useSession(): SessionState {
  const { session } = useApi();
  return useSyncExternalStore(session.subscribe, session.getState);
}

/** Root of every query that needs the session cookie. */
export const PROTECTED_KEY = 'protected';

export function useAccess(): Access {
  const { session } = useApi();
  return useSyncExternalStore(session.subscribe, session.getAccess);
}
