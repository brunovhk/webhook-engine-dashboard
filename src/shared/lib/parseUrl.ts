/** `URL.parse`, for the browsers of the build target that lack it. */
export function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}
