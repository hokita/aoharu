export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** AABB overlap. Touching edges do not count. */
export function intersects(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}
