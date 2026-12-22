import type { SessionManager } from './session-manager';

/**
 * A `fetch` that starts or renews the demo session on `401` and replays the
 * request once. Retrying a mutation is safe: the backend's auth guard rejected
 * it before any handler ran.
 */
export function createSessionFetch(session: SessionManager) {
  return async (request: Request): Promise<Response> => {
    const sentWith = session.generation();
    const sentIn = session.visit();
    // Cloned before sending, because sending consumes the body.
    const spare = request.clone();

    const response = await globalThis.fetch(request);
    if (response.status !== 401) {
      if (response.ok) session.markActive();
      return response;
    }

    // Never replayed after a sign out, even once someone has entered again.
    if (session.visit() !== sentIn) return response;
    // Another request may have renewed the session since this one was sent.
    const renewed = sentWith < session.generation() || (await session.renew());
    const { status } = session.getState();
    if (!renewed || status === 'signing-out' || status === 'signed-out') {
      return response;
    }

    const replay = await globalThis.fetch(spare);
    if (replay.status === 401) session.markRejected();
    else if (replay.ok) session.markActive();
    return replay;
  };
}
