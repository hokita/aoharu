import type { LifeState, TurnLog } from '@aoharu/life-core';
import { BECAME_SUFFIX, cardById, jobById, STAT_LABELS } from '@aoharu/life-core';
import { CARD, EXAM_FAIL, EXAM_PASS, TIER_STINGER } from '../../../audio/lifeSfx';
import { signed } from '../../lifeEvent';
import { fxPlan } from '../fxPlan';
import type { PlaybackHost } from './host';
import type { TurnSplashes } from './turnSplash';

const CARD_USED_SUFFIX = 'をつかった';
const CARD_TARGET_ARROW = '→ ';
const REST_SPLASH_SUFFIX = 'はひとやすみ';

export class TurnResults {
  constructor(
    private readonly host: PlaybackHost,
    private readonly splash: TurnSplashes,
  ) {}

  playJobChosen(log: TurnLog, state: LifeState, done: () => void): void {
    this.host.setJobActive(false);
    this.clearForSplash();
    this.settle(state);
    const player = state.players[log.player];
    const label = jobById(log.job)?.label ?? '';
    this.host.cue(TIER_STINGER.great);
    this.splash.announce(`${player?.name ?? ''}は\n${label}${BECAME_SUFFIX}`, done);
  }

  playCardUsed(log: TurnLog, state: LifeState, done: () => void): void {
    this.clearForSplash();
    this.settle(state);
    const player = state.players[log.player];
    const label = cardById(log.card?.id)?.label ?? '';
    const target = log.card?.target;
    const victim = target != null ? state.players[target] : undefined;
    const aimed = victim === undefined ? '' : `\n${CARD_TARGET_ARROW}${victim.name}`;
    this.host.cue(CARD);
    this.splash.play(`${player?.name ?? ''}が\n${label}${CARD_USED_SUFFIX}${aimed}`, done);
  }

  playRested(log: TurnLog, state: LifeState, done: () => void): void {
    this.clearForSplash();
    this.settle(state);
    const player = state.players[log.player];
    const shed = log.rest?.stress ?? 0;
    this.splash.play(
      `${player?.name ?? ''}${REST_SPLASH_SUFFIX}\n${STAT_LABELS.stress} ${signed(-shed)}`,
      done,
    );
  }

  playCardBought(log: TurnLog, state: LifeState, done: () => void): void {
    this.host.setEventActive(false);
    if (this.host.hand.panel.visible) this.host.setHandActive(false);
    if (log.player === this.host.myPlayerIndex()) this.host.cue(CARD);
    this.settle(state);
    this.host.finishTurn();
    done();
  }

  playExamResult(log: TurnLog, state: LifeState, done: () => void): void {
    this.host.setExamActive(false);
    this.clearForSplash();
    this.settle(state);
    const exam = log.exam;
    if (exam === undefined) {
      this.host.finishTurn();
      done();
      return;
    }
    const impact = fxPlan(log, {
      tier: null,
      mine: false,
      reducedMotion: this.host.reducedMotion(),
    });
    this.host.throwDie(exam.roll, {
      landed: () => this.host.fx.play(impact, log.to),
      done: () => {
        if (this.host.halted) {
          done();
          return;
        }
        this.host.cue(exam.passed ? EXAM_PASS : EXAM_FAIL);
        this.splash.verdict(exam, done);
      },
    });
  }

  private clearForSplash(): void {
    this.host.setEventActive(false);
    if (this.host.hand.panel.visible) this.host.setHandActive(false);
    if (this.host.status.panel.visible) this.host.setStatusActive(false);
  }

  private settle(state: LifeState): void {
    this.host.state = state;
    this.host.renderStage(state);
    this.host.syncTokens(state);
  }
}
