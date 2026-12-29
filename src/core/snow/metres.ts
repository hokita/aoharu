const GROUPED = new Intl.NumberFormat('en-US');

export function formatMetres(metres: number): string {
  return `${GROUPED.format(metres)} m`;
}
