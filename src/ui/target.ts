import type Phaser from 'phaser';

export type Target = { scene: string } | { href: string };

export function openTarget(scene: Phaser.Scene, target: Target): void {
  if ('scene' in target) scene.scene.start(target.scene);
  else window.location.href = target.href;
}
