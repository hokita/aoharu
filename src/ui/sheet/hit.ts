export interface HitArea {
  setInteractive(config: { useHandCursor: boolean }): unknown;
  disableInteractive(): unknown;
}

export function setHitLive(hit: HitArea, live: boolean): void {
  if (live) hit.setInteractive({ useHandCursor: true });
  else hit.disableInteractive();
}
