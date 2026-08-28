import Phaser from 'phaser';

import { greeting } from './greeting';

export class HelloScene extends Phaser.Scene {
  constructor() {
    super('Hello');
  }

  create(): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, height / 2, greeting(), {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '48px',
        color: '#e8f4ff',
      })
      .setOrigin(0.5);
  }
}
