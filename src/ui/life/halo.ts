import type Phaser from 'phaser';

const HALO_STRENGTH = 6;

export interface Halo {
  show(color: number): void;
  hide(): void;
}

export function glowHalo(target: Phaser.GameObjects.Image | Phaser.GameObjects.Text): Halo {
  let glow: Phaser.Filters.Glow | undefined;
  return {
    show(color) {
      glow ??= target.enableFilters().filters?.external.addGlow(color, HALO_STRENGTH, 0);
      if (glow !== undefined) glow.color = color;
    },
    hide() {
      if (glow === undefined) return;
      target.filters?.external.remove(glow);
      glow = undefined;
    },
  };
}
