/**
 * The switch that reveals unreleased games.
 *
 * Takes the query string rather than reading `window.location` itself, so it
 * stays a pure function: the caller owns the one impure line, and the tests
 * own the values.
 */
export function isDebug(search: string): boolean {
  return new URLSearchParams(search).get('debug') === 'true';
}
