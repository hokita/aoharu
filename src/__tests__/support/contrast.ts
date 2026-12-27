export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  return packedToRgb(Number.parseInt(hex.slice(1), 16));
}

export function packedToRgb(n: number): Rgb {
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

export function luminance([r, g, b]: Rgb): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [l1, l2] = [luminance(a), luminance(b)];
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

export function over(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  const blend = (i: number) => alpha * fg[i] + (1 - alpha) * bg[i];
  return [blend(0), blend(1), blend(2)];
}
