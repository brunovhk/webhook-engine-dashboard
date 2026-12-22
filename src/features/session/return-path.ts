/**
 * The address to return to after entering, read from the router state. Only a
 * path of this app is accepted.
 */
export function returnPath(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('from' in state)) {
    return '/';
  }
  const { from } = state;
  const isLocal =
    typeof from === 'string' && /^\/(?![/\\])/.test(from) && from !== '/login';
  return isLocal ? from : '/';
}
