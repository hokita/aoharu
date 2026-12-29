export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface NamedBox {
  name: string;
  box: Box;
}

export function inset(box: Box, pad: number): Box {
  return {
    left: box.left + pad,
    top: box.top + pad,
    right: box.right - pad,
    bottom: box.bottom - pad,
  };
}

function overlap(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function inside(inner: Box, outer: Box): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

export function layoutProblems(panel: Box, texts: NamedBox[]): string[] {
  const overlaps = texts.flatMap((a, i) =>
    texts
      .slice(i + 1)
      .filter((b) => overlap(a.box, b.box))
      .map((b) => `"${a.name}" overlaps "${b.name}"`),
  );
  const outside = texts
    .filter((text) => !inside(text.box, panel))
    .map((text) => `"${text.name}" leaves the panel`);
  return [...overlaps, ...outside];
}
