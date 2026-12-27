import { lifeBgmLoop, lifeThemeForStage } from '../../audio/music';
import { audioReady, playSfx, startBgm, stopBgm, stopSfx, unlockAudio } from '../../audio/player';
import type { ToneSpec } from '../../audio/sfx';

export class LifeAudio {
  private wanted = true;
  private theme = -1;

  constructor(private readonly table: { readonly halted: boolean }) {}

  cue(tones: ToneSpec[]): void {
    if (this.table.halted) return;
    playSfx(tones);
  }

  unlock(stage: number): void {
    unlockAudio();
    this.sync(stage);
  }

  sync(stage: number): void {
    if (this.table.halted || !this.wanted || !audioReady()) return;
    const theme = lifeThemeForStage(stage);
    if (theme === this.theme) return;
    this.theme = theme;
    stopBgm();
    startBgm(lifeBgmLoop(stage));
  }

  hush(): void {
    stopSfx();
    this.theme = -1;
    stopBgm();
  }

  silence(): void {
    this.wanted = false;
    this.theme = -1;
    stopBgm();
  }
}
