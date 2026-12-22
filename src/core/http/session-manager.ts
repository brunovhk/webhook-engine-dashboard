import { parseRetryAfter } from './retry-after';

export type SessionState =
  | { status: 'unknown' | 'signing-out' | 'signed-out' | 'unavailable' }
  | { status: 'active'; signOutError?: string }
  | { status: 'rate-limited'; retryAt: number }
  | { status: 'error'; message: string; signOutFailed?: true };

export type SessionStatus = SessionState['status'];

/**
 * Whether this visitor may see the protected pages. Kept apart from the state
 * of the session: a failed renewal does not send anyone back to the entrance,
 * and a failed attempt to enter does not let anyone in.
 */
export type Access =
  | { kind: 'checking' | 'in' | 'probe-failed' }
  | { kind: 'out'; reason: 'anonymous' | 'signed-out' | 'disabled' };

/** What one tab tells the others. */
export type SessionMessage = 'signing-out' | 'signed-out' | 'sign-out-failed';

/**
 * Longer than a sign out may take (a renewal it waits for, then the logout), so
 * that only a tab closed midway leaves the others waiting this long.
 */
export const REMOTE_SIGN_OUT_MS = 25_000;

export interface SessionTransport {
  /** A protected request that neither starts nor renews a session. */
  probe: () => Promise<Response>;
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
  let inFlightVisit = 0;
  let signingOutHere = false;
  // A session that started here while another tab was signing out.
  let lateSession = false;
  // What to return to if that sign out fails.
  let beforeRemote: SessionState | null = null;
  let access: Access = { kind: 'checking' };
  let probing = false;
  // Increases with every sign out, to drop answers from before it.
  let visit = 0;
  let remoteTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const broadcasters = new Set<(message: SessionMessage) => void>();

  const notify = () => {
    listeners.forEach((listener) => {
      listener();
    });
  };

  const setState = (next: SessionState) => {
    if (next.status === 'active') hasSession = true;
    if (next.status === 'signed-out') hasSession = false;
    state = next;
    notify();
  };

  const setAccess = (next: Access) => {
    access = next;
    notify();
  };

  const broadcast = (message: SessionMessage) => {
    broadcasters.forEach((send) => {
      send(message);
    });
  };

  const signedOut = () => {
    access = { kind: 'out', reason: 'signed-out' };
    setState({ status: 'signed-out' });
  };

  const disabled = () => {
    access = { kind: 'out', reason: 'disabled' };
    setState({ status: 'unavailable' });
  };

  const fail = (message: string, cooldownMs: number) => {
    hasSession = false;
    blockedUntil = Date.now() + cooldownMs;
    setState({ status: 'error', message });
  };

  async function start(): Promise<boolean> {
    const startedIn = visit;
    let response: Response | null = null;
    try {
      response = await transport.start();
    } catch {
      // Network failure or timeout: handled like any unexpected answer.
    }
    // A sign out that began meanwhile owns the state from here on.
    if (state.status === 'signing-out') {
      // This tab's own logout waits for this answer, then ends the session.
      // Another tab's is waited for: if it succeeds, the session is ended.
      if (response?.status === 201) {
        hasSession = true;
        if (!signingOutHere) lateSession = true;
      }
      return false;
    }
    if (startedIn !== visit) {
      // Another tab signed out: a cookie that arrived since is ended again.
      if (response?.status === 201) await transport.end().catch(() => null);
      return false;
    }

    switch (response?.status) {
      case 201:
        generation += 1;
        blockedUntil = 0;
        access = { kind: 'in' };
        setState({ status: 'active' });
        return true;
      case 404:
        disabled();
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
  function request(): Promise<boolean> {
    if (inFlight && inFlightVisit === visit) return inFlight;
    if (BLOCKED.includes(state.status) || Date.now() < blockedUntil) {
      return Promise.resolve(false);
    }
    // One from before a sign out cannot answer for this visit: ask after it.
    const next = (inFlight ? inFlight.then(start) : start()).finally(() => {
      if (inFlight === next) inFlight = null;
    });
    inFlight = next;
    inFlightVisit = visit;
    return next;
  }

  async function probe(): Promise<void> {
    if (probing || !['checking', 'probe-failed'].includes(access.kind)) return;
    probing = true;
    if (access.kind !== 'checking') setAccess({ kind: 'checking' });
    let status = 0;
    try {
      status = (await transport.probe()).status;
    } catch {
      // Reported as a failed probe.
    }
    probing = false;
    // Something else, such as another tab, has settled it meanwhile.
    if (access.kind !== 'checking') return;
    if (status === 200) {
      access = { kind: 'in' };
      // Another tab is signing out: its outcome still decides.
      if (state.status === 'signing-out') {
        hasSession = true;
        beforeRemote = { status: 'active' };
        notify();
      } else {
        setState({ status: 'active' });
      }
    } else if (status === 401) {
      setAccess({ kind: 'out', reason: 'anonymous' });
    } else {
      setAccess({ kind: 'probe-failed' });
    }
  }

  const clearRemoteTimer = () => {
    clearTimeout(remoteTimer);
    remoteTimer = undefined;
  };

  const restoreSession = () => {
    clearRemoteTimer();
    // As it was, with any rate limit or error, unless a session arrived since.
    const restored =
      lateSession || !beforeRemote
        ? { status: hasSession ? ('active' as const) : ('unknown' as const) }
        : beforeRemote;
    lateSession = false;
    setState(restored);
  };

  return {
    getState: (): SessionState => state,
    getAccess: (): Access => access,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Registers a way to tell other tabs. */
    onBroadcast: (send: (message: SessionMessage) => void): (() => void) => {
      broadcasters.add(send);
      return () => {
        broadcasters.delete(send);
      };
    },
    /** Another tab said something. It is never passed on. */
    receive: (message: SessionMessage): void => {
      // A tab that is already outside has nothing to end, unless it is still
      // waiting to hear how a sign out went.
      if (access.kind === 'out' && state.status !== 'signing-out') return;
      // This tab's own sign out is decided by its own logout.
      if (signingOutHere && message !== 'signed-out') return;
      if (message === 'signing-out') {
        if (state.status !== 'signing-out') beforeRemote = state;
        clearRemoteTimer();
        remoteTimer = setTimeout(restoreSession, REMOTE_SIGN_OUT_MS);
        setState({ status: 'signing-out' });
      } else if (message === 'signed-out') {
        clearRemoteTimer();
        visit += 1;
        signedOut();
        if (lateSession) {
          lateSession = false;
          void transport.end().catch(() => null);
        }
      } else if (remoteTimer) {
        restoreSession();
      }
    },
    /** Increases with every new session, to recognise stale `401`s. */
    generation: (): number => generation,
    /** Increases with every sign out. */
    visit: (): number => visit,
    probe,

    /** A session expired: only for a visitor who is already in. */
    renew: (): Promise<boolean> =>
      access.kind === 'in' ? request() : Promise.resolve(false),

    /** The user asked for a session: to enter, or to try again. */
    startNew: (): Promise<boolean> => {
      // Asking again during a rate limit would only be answered with 429.
      if (state.status === 'signing-out') return Promise.resolve(false);
      if (state.status === 'rate-limited' && Date.now() < blockedUntil) {
        return Promise.resolve(false);
      }
      blockedUntil = 0;
      setState({ status: 'unknown' });
      return request();
    },

    signOut: async (): Promise<void> => {
      if (state.status === 'signing-out') return;
      const startedIn = visit;
      signingOutHere = true;
      setState({ status: 'signing-out' });
      broadcast('signing-out');
      // Otherwise a renewal in flight could set a cookie after the logout.
      await inFlight;

      let status = 0;
      try {
        status = (await transport.end()).status;
      } catch {
        // Reported below.
      }
      signingOutHere = false;
      // Another tab's logout succeeded meanwhile: there is nothing left to do.
      if (visit !== startedIn) {
        signedOut();
        return;
      }
      if (status === 204 || status === 404) {
        visit += 1;
        if (status === 204) signedOut();
        else disabled();
        broadcast('signed-out');
        return;
      }
      broadcast('sign-out-failed');
      if (hasSession) {
        setState({
          status: 'active',
          signOutError: 'Sign out failed. Your session is still valid.',
        });
      } else {
        setState({
          status: 'error',
          message: 'Sign out failed. Try again.',
          signOutFailed: true,
        });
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
