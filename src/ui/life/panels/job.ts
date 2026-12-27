import type { Player } from '@aoharu/life-core';
import { CHOOSE_TITLE, canChoose, JOBS, requirementText } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { addPressEffect, makeButton } from '../../lifeChrome';
import { px, TYPE } from '../../typeScale';
import { buildOverlay, type Hittable, OverlayPanel } from '../overlay';
import { DIM, TEXT_STYLE } from '../panelStyle';

const ROW_TOP = -190;
const ROW_STEP = 54;
const LIVE_ALPHA = 1;
const DEAD_BUTTON_ALPHA = 0.35;
const DEAD_LABEL_ALPHA = 0.5;

interface Fadable {
  setAlpha(alpha: number): unknown;
}

interface JobRow {
  button: Hittable & Fadable;
  label: Fadable;
}

export function jobChoices(player: Player): boolean[] {
  return JOBS.map((job) => canChoose(job, player.stats, player.graduated ?? null));
}

export class JobPanel {
  constructor(
    readonly panel: OverlayPanel,
    private readonly rows: JobRow[],
  ) {}

  render(choices: boolean[]): void {
    this.rows.forEach((row, index) => {
      const live = choices[index] ?? false;
      row.button.setAlpha(live ? LIVE_ALPHA : DEAD_BUTTON_ALPHA);
      row.label.setAlpha(live ? LIVE_ALPHA : DEAD_LABEL_ALPHA);
      if (live) row.button.setInteractive({ useHandCursor: true });
      else row.button.disableInteractive();
    });
  }

  setActive(active: boolean): void {
    this.panel.setActive(active);
    if (!active) this.disarm();
  }

  disarm(): void {
    for (const row of this.rows) row.button.disableInteractive();
  }
}

export function buildJobPanel(scene: Phaser.Scene, onPick: (job: string) => void): JobPanel {
  const title = scene.add
    .text(0, -240, CHOOSE_TITLE, { ...TEXT_STYLE, fontSize: px(TYPE.title) })
    .setOrigin(0.5);
  const rows = JOBS.map((job, index) => {
    const y = ROW_TOP + index * ROW_STEP;
    const row = makeButton(scene, 0, y, 340, 52, job.label, 'ghost', TYPE.label);
    row.label.setX(-150).setOrigin(0, 0.5);
    row.image.on('pointerdown', () => onPick(job.id));
    addPressEffect(scene, row);
    const requirement = scene.add
      .text(150, y, requirementText(job), { ...TEXT_STYLE, fontSize: px(TYPE.caption), color: DIM })
      .setOrigin(1, 0.5);
    return { button: row.image, label: row.label, requirement };
  });
  const parts = buildOverlay(scene, { key: 'life-panel-job', width: WIDTH - 60, height: 560 }, [
    title,
    ...rows.flatMap((row) => [row.button, row.label, row.requirement]),
  ]);
  return new JobPanel(new OverlayPanel(scene, parts, []), rows);
}
