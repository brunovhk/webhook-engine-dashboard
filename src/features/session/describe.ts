import type { SessionState } from '../../core/http/session-manager';

/** The session in one sentence. */
export function describeSession(state: SessionState): string {
  switch (state.status) {
    case 'unknown':
      return 'Connecting to the demo session…';
    case 'active':
      return state.signOutError ?? 'Demo session active.';
    case 'signing-out':
      return 'Signing out…';
    case 'signed-out':
      return 'You signed out.';
    case 'unavailable':
      return 'The live demo is disabled on this backend, so no data can be shown.';
    case 'rate-limited':
      return `Too many new sessions. Try again after ${new Date(state.retryAt).toLocaleTimeString()}.`;
    case 'error':
      return state.message;
  }
}
