import { countUpTotal, type ResultRow, resultRowText } from '../../lifeResult';
import type { FxTime, FxTweens, Removable } from '../fxScene';
import type { Hittable } from '../overlay';

const GAP = 700;
const DRUMROLL = 1200;
const COUNT_UP = 520;
const FADE = 220;

export interface Beat {
  row: number;
  entry: ResultRow;
}

export interface CeremonyRow {
  text: {
    setText(value: string): CeremonyRow['text'];
    setAlpha(alpha: number): CeremonyRow['text'];
    setVisible(visible: boolean): CeremonyRow['text'];
  };
  marks: { setAlpha(alpha: number): unknown }[];
}

export interface CeremonySkip extends Hittable {
  once(event: 'pointerdown', handler: () => void): unknown;
  off(event: 'pointerdown'): unknown;
}

export interface Fanfare {
  winner(row: number): void;
  runnerUp(): void;
  crown(row: number): void;
}

export class ResultCeremony {
  private beats: Beat[] = [];
  private pending: Removable[] = [];

  constructor(
    private readonly scene: { tweens: FxTweens; time: Pick<FxTime, 'delayedCall'> },
    private readonly rows: CeremonyRow[],
    private readonly skip: CeremonySkip,
    private readonly fanfare: Fanfare,
    private readonly cue: (winner: boolean) => void,
  ) {}

  get running(): boolean {
    return this.beats.length > 0;
  }

  play(beats: Beat[]): void {
    if (beats.length === 0) return;
    this.beats = beats;
    for (const { row } of beats) {
      this.rows[row].text.setAlpha(0);
      for (const mark of this.rows[row].marks) mark.setAlpha(0);
    }
    this.skip.setInteractive({ useHandCursor: true });
    this.skip
      .once('pointerdown', () => this.finish());

    let at = 0;
    for (let i = beats.length - 1; i >= 0; i--) {
      const winner = i === 0;
      at += winner ? DRUMROLL : GAP;
      const beat = beats[i];
      this.pending.push(this.scene.time.delayedCall(at, () => this.reveal(beat, winner)));
    }
    this.pending.push(this.scene.time.delayedCall(at + COUNT_UP, () => this.finish()));
  }

  refresh(fresh: Beat[]): void {
    for (const beat of fresh) {
      const held = this.beats.find((candidate) => candidate.row === beat.row);
      if (held !== undefined) held.entry = beat.entry;
    }
  }

  finish(): void {
    if (!this.running) return;
    this.fanfare.crown(this.beats[0].row);
    for (const item of this.pending) item.remove();
    this.pending = [];
    for (const { row, entry } of this.beats) {
      this.rows[row].text.setText(resultRowText(entry)).setAlpha(1).setVisible(true);
      for (const mark of this.rows[row].marks) mark.setAlpha(1);
    }
    this.beats = [];
    this.skip.off('pointerdown');
    this.skip.disableInteractive();
  }

  private reveal(beat: Beat, winner: boolean): void {
    const { text, marks } = this.rows[beat.row];
    text.setText(resultRowText(beat.entry, 0)).setVisible(true);
    this.pending.push(
      this.scene.tweens.add({
        targets: [text, ...marks],
        alpha: 1,
        duration: FADE,
        ease: 'Quad.easeOut',
      }),
    );
    this.pending.push(
      this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: COUNT_UP,
        ease: 'Cubic.easeOut',
        onUpdate: (tween) => {
          text.setText(
            resultRowText(beat.entry, countUpTotal(beat.entry.total, tween.getValue() ?? 1)),
          );
        },
        onComplete: () => text.setText(resultRowText(beat.entry)),
      }),
    );
    if (winner) this.fanfare.winner(beat.row);
    else this.fanfare.runnerUp();
    this.cue(winner);
  }
}
