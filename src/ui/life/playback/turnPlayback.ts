import {
  cardById,
  GOAL_INDEX,
  type LifeState,
  revealStep,
  STAGE_NAMES,
  STAGES,
  STAT_LABELS,
  type Tier,
  type TurnLog,
} from '@aoharu/life-core';
import { CARD, GOAL_FANFARE, HOP, LAND, PAYDAY, SHIELD } from '../../../audio/lifeSfx';
import { dealtTier, eventCue, signed } from '../../lifeEvent';
import { tileAngle, tileCenter, tokenCenter } from '../../lifeLayout';
import { type FxCue, type FxMoment, fxMoment, fxPlan } from '../fxPlan';
import type { FxTweens } from '../fxScene';
import { turnPlan } from '../turnPlan';
import { walkPath, walkToken } from '../walk';
import type { PlaybackHost } from './host';
import { TurnResults } from './turnResults';
import type { TurnSplashes } from './turnSplash';

const STAGE_RETURN_DURATION = 300;
const SHIELD_SPLASH = 'おまもりはつどう';
const CARD_DRAWN_PREFIX = 'カードをひいた\n';
const HAND_FULL_SPLASH = 'てもちがいっぱい';
const PAID_SPLASH_SUFFIX = 'に\nきゅうりょう';

export class TurnPlayback {
  private readonly results: TurnResults;

  constructor(
    private readonly scene: { tweens: FxTweens },
    private readonly host: PlaybackHost,
    private readonly splash: TurnSplashes,
  ) {
    this.results = new TurnResults(host, splash);
  }

  playTurn(state: LifeState, done: () => void): void {
    const log = state.last;
    if (log === null) {
      this.host.renderAll(state);
      done();
      return;
    }
    const plan = turnPlan(log, state.stage, this.host.state);
    switch (plan) {
      case 'final':
      case 'reveal':
        this.playStep(plan, log, state);
        done();
        return;
      case 'card':
        this.results.playCardUsed(log, state, done);
        return;
      case 'bought':
        this.results.playCardBought(log, state, done);
        return;
      case 'rest':
        this.results.playRested(log, state, done);
        return;
      case 'job':
        this.results.playJobChosen(log, state, done);
        return;
      case 'exam':
        this.results.playExamResult(log, state, done);
        return;
      case 'walk':
        this.playWalk(log, state, done);
    }
  }

  playWalk(log: TurnLog, state: LifeState, done: () => void): void {
    const { board } = this.host;
    const walkStage = log.advancedFrom ?? state.stage;
    const stageStale = board.stage !== walkStage;
    if (stageStale) {
      board.paint(walkStage);
      this.host.header.showStage(STAGE_NAMES[walkStage]);
    }
    if (log.advancedFrom !== null) {
      state.players.forEach((_, index) => {
        const at = index === log.player ? log.from : GOAL_INDEX;
        const spot = tokenCenter(at, index);
        board.tokens[index].setPosition(spot.x, spot.y);
        if (index === this.host.myPlayerIndex()) this.host.showYouRing(at);
      });
    } else if (stageStale) {
      this.host.syncTokens(state);
      const start = tokenCenter(log.from, log.player);
      board.tokens[log.player].setPosition(start.x, start.y);
      if (log.player === this.host.myPlayerIndex()) this.host.showYouRing(log.from);
    }
    this.host.setSpinMode('disabled');
    const impact = this.cues(log, dealtTier(log, STAGES[walkStage].board[log.to]), 'impact');
    this.host.throwDie(log.roll, {
      landed: () => this.host.fx.play(impact, log.to),
      done: () => this.walk(log.player, log.from, log.to, () => this.reveal(log, state, done)),
    });
  }

  walk(player: number, from: number, to: number, done: () => void): void {
    const hooks = {
      hop: () => this.host.cue(HOP),
      reached: (at: number) => {
        if (player === this.host.myPlayerIndex()) this.host.showYouRing(at);
      },
      land: () => this.host.cue(LAND),
    };
    walkToken(this.scene, this.host.board.tokens[player], walkPath(from, to, player), hooks, done);
  }

  reveal(log: TurnLog, state: LifeState, done: () => void): void {
    this.host.state = state;
    if (log.advancedFrom !== null) {
      this.host.setEventActive(false);
      this.playStageAdvance(log, state, done);
      return;
    }
    this.host.syncTokens(state);
    if (log.paid !== undefined && log.paid > 0) {
      this.clearForSplash();
      this.host.cue(PAYDAY);
      const name = state.players[log.player]?.name ?? '';
      this.splash.hold(
        `${name}${PAID_SPLASH_SUFFIX}\n${STAT_LABELS.money} ${signed(log.paid)}`,
        (halted) => {
          if (halted) {
            done();
            return;
          }
          this.revealLanding(log, state, done);
        },
      );
      return;
    }
    this.revealLanding(log, state, done);
  }

  playStageAdvance(log: TurnLog, state: LifeState, done: () => void): void {
    this.host.cue(GOAL_FANFARE);
    const cover = this.coverFor(log);
    this.splash.stage(
      `${STAGE_NAMES[state.stage]}！`,
      {
        cut: () => {
          cover?.lift();
          done();
        },
        held: () => {
          this.returnHome(state);
          cover?.lift();
        },
        faded: () => {
          this.host.syncTokens(state);
          this.host.finishTurn();
          done();
        },
      },
      STAGE_RETURN_DURATION,
    );
  }

  private playStep(plan: 'final' | 'reveal', log: TurnLog, state: LifeState): void {
    this.host.state = state;
    if (plan === 'final') {
      this.host.setEventActive(false);
      this.host.finishTurn();
      return;
    }
    this.host.event.showStats(state.players[log.player].stats, log.event ?? null);
    this.host.renderEventPanel(log);
    this.host.setEventActive(true);
    const tier = dealtTier(log, STAGES[state.stage].board[log.to]);
    this.host.fx.play(this.cues(log, tier, 'reveal'), log.to);
  }

  private revealLanding(log: TurnLog, state: LifeState, done: () => void): void {
    const splash = this.landingSplash(log);
    if (splash !== null) {
      this.clearForSplash();
      this.host.cue(splash.cue);
      this.splash.play(splash.text, done);
      return;
    }
    if (log.event === null) {
      this.settleTurn(done);
      return;
    }
    this.host.renderEventContent(log, state);
    if (revealStep(log) >= 2) {
      this.settleTurn(done);
      return;
    }
    this.host.setEventActive(true);
    const tier = dealtTier(log, STAGES[state.stage].board[log.to]);
    this.host.fx.play(this.cues(log, tier, 'landing'), log.to);
    this.host.cue(eventCue(log, tier));
    done();
  }

  private coverFor(log: TurnLog): { lift(): void } | null {
    for (const cue of this.cues(log, null, 'advance')) {
      if (cue.kind === 'stageWipe') return this.host.fx.cover(cue.stage);
    }
    return null;
  }

  private cues(log: TurnLog, tier: Tier | null, moment: FxMoment): FxCue[] {
    const cues = fxPlan(log, {
      tier,
      mine: log.player === this.host.myPlayerIndex(),
      reducedMotion: this.host.reducedMotion(),
    });
    return cues.filter((cue) => fxMoment(cue) === moment);
  }

  private landingSplash(log: TurnLog) {
    if (log.shielded === true) return { text: SHIELD_SPLASH, cue: SHIELD };
    const label = log.bought != null ? cardById(log.bought)?.label : undefined;
    if (label !== undefined) return { text: `${CARD_DRAWN_PREFIX}${label}`, cue: CARD };
    if (log.handFull === true) return { text: HAND_FULL_SPLASH, cue: CARD };
    return null;
  }

  private settleTurn(done: () => void): void {
    this.host.setEventActive(false);
    this.host.finishTurn();
    done();
  }

  private clearForSplash(): void {
    this.host.setEventActive(false);
    if (this.host.hand.panel.visible) this.host.setHandActive(false);
    if (this.host.status.panel.visible) this.host.setStatusActive(false);
  }

  private returnHome(state: LifeState): void {
    this.host.renderStage(state);
    const { ring, tokens } = this.host.board;
    const home = tileCenter(0);
    ring.setRotation(tileAngle(0));
    this.glide(ring, home.x, home.y);
    state.players.forEach((_, index) => {
      const { x, y } = tokenCenter(0, index);
      this.glide(tokens[index], x, y);
    });
  }

  private glide(target: object, x: number, y: number): void {
    this.scene.tweens.add({
      targets: target,
      x,
      y,
      duration: STAGE_RETURN_DURATION,
      ease: 'Sine.easeInOut',
    });
  }
}
