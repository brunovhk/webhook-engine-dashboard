import { parseRetryAfter } from './retry-after';

export type SessionState =
  | { status: 'unknown' | 'signing-out' | 'signed-out' | 'unavailable' }
  | { status: 'active'; signOutError?: string }
  | { status: 'rate-limited'; retryAt: number }
  | { status: 'error'; message: string };

export type SessionStatus = SessionState['status'];

export interface SessionTransport {
  start: () => Promise<Response>;
  end: () => Promise<Response>;
}

export const FAILURE_COOLDOWN_MS = 10_000;
export const REJECTED_COOLDOWN_MS = 30_000;

const BLOCKED: readonly SessionStatus[] = [
  'signing-out',
  'signed-out',
  'unavailable',
];

/**
 * Owns the demo cookie session. The cookie is `HttpOnly`, so everything known
 * here is inferred from responses.
 */
export function createSessionManager(transport: SessionTransport) {
  let state: SessionState = { status: 'unknown' };
  let generation = 0;
  let blockedUntil = 0;
  // Whether a working session cookie is known to exist.
  let hasSession = false;
  let inFlight: Promise<boolean> | null = null;
  const listeners = new Set<() => void>();

  const setState = (next: SessionState) => {
    if (next.status === 'active') hasSession = true;
    if (next.status === 'signed-out') hasSession = false;
    state = next;
    listeners.forEach((listener) => {
      listener();
    });
  };

  const fail = (message: string, cooldownMs: number) => {
    hasSession = false;
    blockedUntil = Date.now() + cooldownMs;
    setState({ status: 'error', message });
  };

  async function start(): Promise<boolean> {
    let response: Response | null = null;
    try {
      response = await transport.start();
    } catch {
      // Network failure or timeout: handled like any unexpected answer.
    }
    // A sign out that began meanwhile owns the state from here on.
    if (state.status === 'signing-out') {
      if (response?.status === 201) hasSession = true;
      return false;
    }

    switch (response?.status) {
      case 201:
        generation += 1;
        blockedUntil = 0;
        setState({ status: 'active' });
        return true;
      case 404:
        setState({ status: 'unavailable' });
        return false;
      case 429:
        blockedUntil =
          Date.now() +
          parseRetryAfter(response.headers.get('Retry-After')) * 1000;
        setState({ status: 'rate-limited', retryAt: blockedUntil });
        return false;
      default:
        fail('Could not start a demo session.', FAILURE_COOLDOWN_MS);
        return false;
    }
  }

  /** Single flight: concurrent callers share one `POST /auth/demo-session`. */
  function renew(): Promise<boolean> {
    if (inFlight) return inFlight;
    if (BLOCKED.includes(state.status) || Date.now() < blockedUntil) {
      return Promise.resolve(false);
    }
    inFlight = start().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return {
    getState: (): SessionState => state,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Increases with every new session, to recognise stale `401`s. */
    generation: (): number => generation,
    renew,

    /** The user asked for a new session, also after signing out. */
    startNew: (): Promise<boolean> => {
      // Asking again during a rate limit would only be answered with 429.
      if (state.status === 'signing-out') return Promise.resolve(false);
      if (state.status === 'rate-limited' && Date.now() < blockedUntil) {
        return Promise.resolve(false);
      }
      blockedUntil = 0;
      setState({ status: 'unknown' });
      return renew();
    },

    signOut: async (): Promise<void> => {
      if (state.status === 'signing-out') return;
      setState({ status: 'signing-out' });
      // Otherwise a renewal in flight could set a cookie after the logout.
      await inFlight;

      let status = 0;
      try {
        status = (await transport.end()).status;
      } catch {
        // Reported below.
      }
      if (status === 204) setState({ status: 'signed-out' });
      else if (status === 404) setState({ status: 'unavailable' });
      else if (hasSession) {
        setState({
          status: 'active',
          signOutError: 'Sign out failed. Your session is still valid.',
        });
      } else {
        setState({ status: 'error', message: 'Sign out failed. Try again.' });
      }
    },

    /** A protected request succeeded, so the cookie works. */
    markActive: (): void => {
      if (['unknown', 'error', 'rate-limited'].includes(state.status)) {
        setState({ status: 'active' });
      }
    },

    /** A request got `401` even after a renewal: stop, or it would loop. */
    markRejected: (): void => {
      if (state.status === 'active') {
        fail('The session cookie was not accepted.', REJECTED_COOLDOWN_MS);
      }
    },
  };
}

export type SessionManager = ReturnType<typeof createSessionManager>;
