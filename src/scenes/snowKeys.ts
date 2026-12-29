interface HeldKey {
  readonly isDown: boolean;
  on(event: 'down', listener: () => void): unknown;
}

export interface KeyRegistrar {
  addKey(code: number, enableCapture: boolean): HeldKey;
}

const LEFT_CODES = [37, 65];
const RIGHT_CODES = [39, 68];
const SPACE_CODE = 32;
const CAPTURE = false;

export function bindSnowKeys(
  keyboard: KeyRegistrar,
  onSpace: () => void,
): () => { left: boolean; right: boolean } {
  const register = (codes: number[]) => codes.map((code) => keyboard.addKey(code, CAPTURE));
  const left = register(LEFT_CODES);
  const right = register(RIGHT_CODES);
  keyboard.addKey(SPACE_CODE, CAPTURE).on('down', onSpace);
  return () => ({ left: left.some((key) => key.isDown), right: right.some((key) => key.isDown) });
}
