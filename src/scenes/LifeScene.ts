import Phaser from 'phaser';

import { getClientId } from '../core/clientId';
import { saveBest } from '../core/highScore';
import { BOARD, GOAL_INDEX, type LifeEvent, type Tier } from '../core/life/board';
import {
  applySpin,
  createRoom,
  isMyTurn,
  isRenderable,
  playerIndexOf,
  type Room,
  rankPlayers,
  resetRoom,
  SEAT_COUNT,
} from '../core/life/room';
import { type LifeState, rollRoulette, type TurnLog } from '../core/life/state';
import { isGain, STAT_KEYS, STAT_LABELS, type StatKey } from '../core/life/stats';
import { commitRoom, subscribeRoom } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { TILE_SIZE, TOKEN_RADIUS, tileCenter, tokenCenter } from '../ui/lifeLayout';

const TEXT_STYLE = { fontFamily: '"DotGothic16", sans-serif', color: '#e8f4ff' };
const ACCENT = 0xffb347;
const ACCENT_CSS = '#ffb347';
const GAIN = '#7ddf8f';
const LOSS = '#ff8a8a';
const DIM = '#9fb4d8';

/**
 * How each tier reads on the board.
 *
 * The icon is the *only* thing a tile says: which event fires is drawn when
 * the token lands. Colour repeats what the icon already tells you rather than
 * carrying meaning of its own, so the board still reads without it.
 */
const TIER_STYLE: Record<Tier, { icon: string; stroke: number }> = {
  great: { icon: '🌟', stroke: 0x7ddf8f },
  good: { icon: '😊', stroke: 0x3f7f5c },
  bad: { icon: '😥', stroke: 0x7f4550 },
  terrible: { icon: '💀', stroke: 0xff8a8a },
};

/** How long the roulette flickers before settling on the roll. */
const SPIN_DURATION = 700;
const SPIN_TICKS = 12;
/** One square's worth of token movement. */
const HOP_DURATION = 120;

/**
 * The HUD grid above the board: six stats, three to a row.
 *
 * The first row sits where the old single 所持金 readout's top edge did —
 * safe-area clearance lives in-scene, and two rows of small text start higher
 * than one row of large text would.
 */
const STAT_COLUMNS = 3;
const STAT_COLUMN_GAP = 136;
const STAT_ROW_Y = [56, 92];
const ROULETTE_Y = 118;

/** Inset from the bottom of the canvas — safe-area clearance lives in-scene. */
const SPIN_BUTTON_Y = HEIGHT - 82;

/** One per player index, from the board's own palette. */
const TOKEN_COLORS = [0xffb347, 0x7ddf8f, 0x8fc7ff, 0xff8a8a];

/** Where the turn banner sits, between the stat HUD and the board. */
const TURN_Y = 150;

/** リセット on the board itself: a spectator's only way back to the lobby. */
const BOARD_RESET_X = WIDTH - 56;

/**
 * メニューへ on the board itself, mirroring リセット on the opposite side of
 * the turn banner. Unlike リセット, this needs no network — it is the escape
 * hatch for a listener that died on a persistent error (rules denial, an
 * App Check token it cannot refresh), where リセット would only write
 * through the same dead path and fail silently.
 */
const BOARD_MENU_X = 56;

/**
 * How many effect lines the event popup can draw.
 *
 * The lines are built once and reused, so this is a real ceiling rather than a
 * guess; `lifeBoard.test.ts` holds the pools to it.
 */
const MAX_EFFECT_LINES = 3;

/** A delta as the popup writes it: signed, so +0 never appears unsigned. */
function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export class LifeScene extends Phaser.Scene {
  private room: Room = createRoom();
  private clientId = '';
  private unsubscribe: (() => void) | null = null;
  /** The state currently drawn on screen, which trails the room during a walk. */
  private state: LifeState | null = null;
  /** States waiting to be animated, in the order they arrived. */
  private pending: LifeState[] = [];
  private animating = false;
  /** The first snapshot is rendered, never animated. */
  private rendered = false;
  /**
   * Latched by `showRoomError` when a snapshot fails `isRenderable`, and
   * cleared the next time one passes. While set, `drain` and `finishTurn`
   * refuse to re-arm ルーレット or overwrite the エラー banner — without
   * this, a turn already mid-animation when the corrupt snapshot lands
   * would finish, call `finishTurn`, and re-enable spinning against
   * `this.room`, which is already the corrupt document.
   */
  private corrupt = false;
  /** Resumes the queue when the event popup is dismissed. */
  private resume: (() => void) | null = null;
  /**
   * Set just before `scene.start`, which Phaser defers to the next frame.
   * The Firestore listener stays live until shutdown, so without this a
   * second snapshot in the same frame would queue a second `scene.start`
   * and keep animating a match this scene is about to abandon.
   */
  private leaving = false;

  private tokens!: Phaser.GameObjects.Arc[];
  private statTexts!: Record<StatKey, Phaser.GameObjects.Text>;
  private turnText!: Phaser.GameObjects.Text;
  private rouletteText!: Phaser.GameObjects.Text;
  private spinButton!: Phaser.GameObjects.Rectangle;
  private spinLabel!: Phaser.GameObjects.Text;
  private boardResetButton!: Phaser.GameObjects.Rectangle;

  private eventUi!: Phaser.GameObjects.Container;
  private eventIcon!: Phaser.GameObjects.Text;
  private eventLabel!: Phaser.GameObjects.Text;
  private effectTexts!: Phaser.GameObjects.Text[];
  private nextButton!: Phaser.GameObjects.Rectangle;

  private resultUi!: Phaser.GameObjects.Container;
  private resultRows!: Phaser.GameObjects.Text[];
  private bestText!: Phaser.GameObjects.Text;
  private resetButton!: Phaser.GameObjects.Rectangle;
  private toMenuButton!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Life');
  }

  create(): void {
    this.clientId = getClientId();
    this.room = createRoom();
    this.state = null;
    this.pending = [];
    this.animating = false;
    this.rendered = false;
    this.corrupt = false;
    this.resume = null;
    this.leaving = false;

    this.drawBackground();
    this.drawBoard();
    this.buildStatHud();

    this.turnText = this.add
      .text(WIDTH / 2, TURN_Y, '', { ...TEXT_STYLE, fontSize: '20px' })
      .setOrigin(0.5);
    this.rouletteText = this.add
      .text(WIDTH / 2, ROULETTE_Y, '-', { ...TEXT_STYLE, fontSize: '30px', color: ACCENT_CSS })
      .setOrigin(0.5);

    const start = tokenCenter(0, 0);
    this.tokens = Array.from({ length: SEAT_COUNT }, (_, player) =>
      this.add
        .circle(start.x, start.y, TOKEN_RADIUS, TOKEN_COLORS[player])
        .setStrokeStyle(2, 0x06121f)
        .setDepth(10)
        .setVisible(false),
    );

    this.spinButton = this.add
      .rectangle(WIDTH / 2, SPIN_BUTTON_Y, 220, 56, ACCENT)
      .on('pointerdown', () => this.takeTurn());
    this.spinLabel = this.add
      .text(WIDTH / 2, SPIN_BUTTON_Y, 'ルーレット', {
        ...TEXT_STYLE,
        fontSize: '24px',
        color: '#06121f',
      })
      .setOrigin(0.5);

    // Always live, and deliberately not part of the result panel: a spectator
    // never sees that panel, and リセット is their only way back to the lobby.
    this.boardResetButton = this.add
      .rectangle(BOARD_RESET_X, TURN_Y, 88, 32, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.commitReset());
    this.add
      .text(BOARD_RESET_X, TURN_Y, 'リセット', { ...TEXT_STYLE, fontSize: '15px' })
      .setOrigin(0.5);

    // Interactive at all times — including after onError, and under a popup
    // or the result panel — because it needs no network. Unlike
    // boardResetButton, it is never disableInteractive'd: refreshBoardReset
    // exists only because a dead-tap must not reach through to リセット and
    // reset the match for everyone, and メニューへ has no such hazard.
    this.add
      .rectangle(BOARD_MENU_X, TURN_Y, 88, 32, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        // Same deferred-start race as onRoom: a snapshot landing before this
        // queued start flushes must not also queue a second scene.start.
        this.leaving = true;
        this.scene.start('Menu');
      });
    this.add
      .text(BOARD_MENU_X, TURN_Y, 'メニューへ', { ...TEXT_STYLE, fontSize: '15px' })
      .setOrigin(0.5);

    this.buildEventUi();
    this.buildResultUi();
    this.setSpinActive(false);

    this.unsubscribe = subscribeRoom(
      (room) => this.onRoom(room),
      () => this.onError(),
    );
    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
    });
  }

  private drawBackground(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x0a1430, 0x0a1430, 0x1b2b52, 0x1b2b52, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);
  }

  private drawBoard(): void {
    BOARD.forEach((square, index) => {
      const { x, y } = tileCenter(index);
      const style = square.tier ? TIER_STYLE[square.tier] : null;
      const endpoint = index === 0 || index === GOAL_INDEX;

      this.add
        .rectangle(x, y, TILE_SIZE, TILE_SIZE, endpoint ? 0x1d2b4d : 0x121c33, 0.92)
        .setStrokeStyle(2, style?.stroke ?? (index === GOAL_INDEX ? ACCENT : 0x2c3c63));

      if (style) {
        // No fontFamily: the emoji comes from the OS font, and naming
        // DotGothic16 here would only add a fallback hop to reach it.
        this.add.text(x, y, style.icon, { fontSize: '34px' }).setOrigin(0.5);
      } else {
        this.add
          .text(x, y, square.label, {
            ...TEXT_STYLE,
            fontSize: '13px',
            align: 'center',
            wordWrap: { width: TILE_SIZE - 12 },
          })
          .setOrigin(0.5);
      }
    });
  }

  /** The six stat readouts, three to a row, in STAT_KEYS order. */
  private buildStatHud(): void {
    const texts = {} as Record<StatKey, Phaser.GameObjects.Text>;

    STAT_KEYS.forEach((key, index) => {
      const column = index % STAT_COLUMNS;
      const x = WIDTH / 2 + (column - (STAT_COLUMNS - 1) / 2) * STAT_COLUMN_GAP;
      texts[key] = this.add
        .text(x, STAT_ROW_Y[Math.floor(index / STAT_COLUMNS)], '', {
          ...TEXT_STYLE,
          fontSize: '15px',
        })
        .setOrigin(0.5);
    });

    this.statTexts = texts;
  }

  private onRoom(room: Room | null): void {
    if (this.leaving) return;

    // Someone pressed リセット. Everyone goes back to the lobby together.
    if (room === null || room.phase === 'lobby') {
      this.leaving = true;
      this.scene.start('LifeLobby');
      return;
    }

    this.room = room;

    // The rules bound the document's shape but cannot iterate state.players
    // to check each element, so a write that passes them can still be
    // garbage — syncTokens calling state.players.forEach on undefined would
    // crash the board for every connected client, not just the writer.
    // Freeze in place instead: don't route to the lobby, because
    // LifeLobbyScene starts Life whenever phase is 'playing', and a
    // corrupt-but-playing room would bounce the two scenes off each other
    // forever.
    if (!isRenderable(room)) {
      this.showRoomError();
      return;
    }
    // A renderable snapshot clears any earlier error latch — see `corrupt`.
    this.corrupt = false;
    // isRenderable(room) being true guarantees state is a well-shaped,
    // non-null LifeState.
    const state = room.state as LifeState;

    // The first snapshot is where we came in: render it, never animate it. A
    // spectator arriving mid-match, or a player reloading, would otherwise
    // animate a turn they never saw.
    if (!this.rendered) {
      this.rendered = true;
      this.renderAll(state);
      return;
    }

    this.pending.push(state);
    this.drain();
  }

  /**
   * phase is 'playing' but the state isn't something the board can draw. No
   * rendering, no animation — just the error banner, ルーレット disabled,
   * and リセット left live so the room can be cleared. Also clears any popup
   * that might have been showing, since refreshBoardReset (called by
   * setEventActive/setResultActive below) is what keeps リセット reachable.
   */
  private showRoomError(): void {
    this.corrupt = true;
    // Nothing queued should replay against a room that just proved corrupt,
    // and drain() checks `corrupt` before shifting the next one anyway.
    this.pending = [];
    // reveal() may have parked `resume` (dismissEvent's only caller) while
    // the event popup was open, with `animating` still true — the popup's
    // own tween/timer chain has already finished by the time reveal ran, so
    // nothing else is going to call `done`. setEventActive(false) below
    // disables nextButton, dismissEvent's only trigger, which would
    // otherwise strand this client on エラー forever while a later valid
    // snapshot's push to `pending` sits behind `animating` with no path back
    // to false. Only safe here, mid-walk this already recovers on its own:
    // finishTurn's `corrupt` early return still lets `done()` run.
    if (this.resume !== null) {
      this.resume = null;
      this.animating = false;
    }
    this.setEventActive(false);
    this.setResultActive(false);
    this.turnText.setText('エラー');
    this.setSpinActive(false);
  }

  private onError(): void {
    this.turnText.setText('せつぞくできません');
    this.setSpinActive(false);
    // boardResetButton stays whatever it already was: Firestore drops the
    // listener on error, so no later snapshot can re-arm anything, and
    // リセット is the only escape left once that happens. メニューへ needs
    // no network, so it is unaffected — see its own comment in create().
  }

  /** Plays queued states one at a time, so a fast turn never cuts off a walk. */
  private drain(): void {
    // A corrupt snapshot cleared `pending` in showRoomError, but a turn
    // already mid-animation when it landed could still call back in here —
    // refuse to start another rather than resume against a corrupt room.
    if (this.animating || this.corrupt) return;

    const next = this.pending.shift();
    if (next === undefined) return;

    this.animating = true;
    this.playTurn(next, () => {
      this.animating = false;
      this.drain();
    });
  }

  private playTurn(state: LifeState, done: () => void): void {
    const log = state.last;
    if (log === null) {
      this.renderAll(state);
      done();
      return;
    }

    this.setSpinActive(false);
    this.spinRoulette(log.roll, () => {
      this.walk(log.player, log.from, log.to, () => this.reveal(log, state, done));
    });
  }

  /** The player index this device controls, or null when spectating. */
  private myPlayerIndex(): number | null {
    return playerIndexOf(this.room, this.clientId);
  }

  /**
   * Places every player's token from `state`, hiding any seat it doesn't
   * fill. Called on every render, animated or not: `onSnapshot` does not
   * promise every intermediate document, and a coalesced snapshot after the
   * listen stream resyncs (tab backgrounded, network drop, device sleep)
   * would otherwise leave everyone but the acting player's token stale for
   * the rest of the match.
   */
  private syncTokens(state: LifeState): void {
    state.players.forEach((player, index) => {
      const { x, y } = tokenCenter(player.position, index);
      this.tokens[index].setPosition(x, y).setVisible(true);
    });
    for (let index = state.players.length; index < SEAT_COUNT; index++) {
      this.tokens[index].setVisible(false);
    }
  }

  /** Draws a state whole, with no animation. */
  private renderAll(state: LifeState): void {
    this.state = state;
    this.syncTokens(state);

    // Any resume this render supersedes belongs to an animation that is
    // being abandoned rather than finished — drop it without calling it, or
    // a later つぎへ would resolve a `done` the queue has already moved past.
    this.resume = null;

    this.rouletteText.setText(state.last ? String(state.last.roll) : '-');
    this.renderStats();
    this.renderTurn();
    this.setEventActive(false);

    if (state.finished) {
      this.showResult();
    } else {
      this.setResultActive(false);
      this.setSpinActive(isMyTurn(this.room, this.clientId) && this.pending.length === 0);
    }
  }

  /** Your own six stats. A spectator watches whoever is acting instead. */
  private renderStats(): void {
    const state = this.state;
    if (state === null) return;

    // myPlayerIndex() is an index into this.room, which during a queued
    // replay can be a *later* snapshot than `state` (the trailing one being
    // drawn) — isRenderable only guarantees owners.length === players.length
    // within one document, not across two. An index valid in this.room can
    // be out of range for state.players, so it must be bounds-checked
    // against the state it is about to index rather than trusted as-is;
    // state.last?.player and state.turn are already safe, since both were
    // validated against this same state's players.length.
    const mine = this.myPlayerIndex();
    const index =
      mine !== null && mine < state.players.length ? mine : (state.last?.player ?? state.turn);
    const { stats } = state.players[index];
    for (const key of STAT_KEYS) {
      this.statTexts[key].setText(`${STAT_LABELS[key]} ${stats[key]}`);
    }
  }

  private renderTurn(): void {
    const state = this.state;
    if (state === null) return;

    if (this.myPlayerIndex() === null) {
      this.turnText.setText('かんせん中');
      return;
    }
    // The turn index comes from `state`, the trailing snapshot this render
    // is catching up to, not from `this.room`, the newest one — because the
    // name below is drawn from that same trailing `state`. Reading the flag
    // and the name off different snapshots is what let them contradict each
    // other while a popup held the queue open; `playerIndexOf` keeps the
    // ownership lookup routed through the tested core helper without
    // reintroducing that mismatch.
    this.turnText.setText(
      playerIndexOf(this.room, this.clientId) === state.turn
        ? 'あなたのばん'
        : `${state.players[state.turn].name} のばん`,
    );
  }

  /**
   * Mints a turn and commits it. Nothing animates here: this device waits for
   * its own snapshot like every other, so all four render from one document
   * rather than from a local guess.
   */
  private takeTurn(): void {
    if (!isMyTurn(this.room, this.clientId)) return;
    this.setSpinActive(false);

    const roll = rollRoulette(Math.random);
    const draw = Math.random();
    void commitRoom(applySpin(this.room, { type: 'spin', roll, draw }), this.room.version).catch(
      (error) => {
        console.warn('spin rejected', error);
        // A corrupt snapshot (or a scene.start already queued by リセット /
        // メニューへ) can land while this write is in flight. Re-arming
        // ルーレット under corrupt would let a tap run reduce() on the
        // corrupt state and write it back — the exact thing the `corrupt`
        // latch exists to prevent; racing scene.start would dereference
        // this.scene after destroy() clears it. Neither snapshot is coming
        // to re-arm this button in either case, so there is nothing to do.
        if (this.corrupt || this.leaving) return;
        // The write never landed, so no snapshot is coming to re-arm this
        // button — do it here, or the match wedges for everyone. A version
        // guard rejecting the write (commitRoom resolving false) is the
        // opposite case: someone else wrote, and their snapshot is on its
        // way, so that path is deliberately left alone.
        this.setSpinActive(isMyTurn(this.room, this.clientId) && this.pending.length === 0);
      },
    );
  }

  /** Flickers through numbers, then settles on `roll` and calls `done`. */
  private spinRoulette(roll: number, done: () => void): void {
    let tick = 0;
    this.time.addEvent({
      delay: SPIN_DURATION / SPIN_TICKS,
      repeat: SPIN_TICKS - 1,
      callback: () => {
        tick += 1;
        const last = tick === SPIN_TICKS;
        // The flicker is decoration: the real roll was minted on the acting
        // device and already folded into the state being replayed.
        this.rouletteText.setText(String(last ? roll : rollRoulette(Math.random)));
        if (last) done();
      },
    });
  }

  /** Hops one player's token a square at a time from `from` to `to`. */
  private walk(player: number, from: number, to: number, done: () => void): void {
    if (to === from) {
      done();
      return;
    }
    let at = from;
    const hop = (): void => {
      at += 1;
      const { x, y } = tokenCenter(at, player);
      this.tweens.add({
        targets: this.tokens[player],
        x,
        y,
        duration: HOP_DURATION,
        ease: 'Sine.easeInOut',
        onComplete: () => (at < to ? hop() : done()),
      });
    };
    hop();
  }

  /**
   * What the tile would not say.
   *
   * `done` is held until つぎへ is pressed, so the queue waits for this player
   * to read the popup rather than skipping past it.
   */
  private reveal(log: TurnLog, state: LifeState, done: () => void): void {
    this.state = state;
    this.syncTokens(state);

    if (log.event === null) {
      this.finishTurn();
      done();
      return;
    }

    const square = BOARD[log.to];
    this.eventIcon.setText(square.tier ? TIER_STYLE[square.tier].icon : '');
    this.eventLabel.setText(log.event.label);
    this.renderEffects(log.event);
    this.resume = done;
    this.setEventActive(true);
  }

  private renderEffects(event: LifeEvent): void {
    const changed = STAT_KEYS.filter((key) => event.effects[key] !== undefined);

    this.effectTexts.forEach((text, line) => {
      const key = changed[line];
      if (key === undefined) {
        text.setText('').setVisible(false);
        return;
      }
      const delta = event.effects[key] ?? 0;
      text
        .setText(`${STAT_LABELS[key]} ${signed(delta)}`)
        .setColor(isGain(key, delta) ? GAIN : LOSS)
        .setVisible(true);
    });
  }

  /** Local only: dismissing a popup writes nothing and blocks nobody else. */
  private dismissEvent(): void {
    this.setEventActive(false);
    this.finishTurn();

    const resume = this.resume;
    this.resume = null;
    resume?.();
  }

  private finishTurn(): void {
    // A corrupt snapshot can land mid-animation of a turn that started
    // before it arrived; showRoomError already set the エラー banner and
    // disabled ルーレット, and this must not paint over either.
    if (this.corrupt) return;

    this.renderStats();
    this.renderTurn();

    if (this.state?.finished) {
      this.showResult();
      return;
    }
    // Still queued turns to replay: the button comes back when they are done.
    this.setSpinActive(isMyTurn(this.room, this.clientId) && this.pending.length === 0);
  }

  private showResult(): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();
    const ranked = rankPlayers(state);
    let myTotal = 0;

    this.resultRows.forEach((text, row) => {
      const entry = ranked[row];
      if (entry === undefined) {
        text.setText('').setVisible(false);
        return;
      }
      if (entry.index === mine) myTotal = entry.total;
      text
        .setText(`${row + 1}位  ${entry.name}  ${entry.total}`)
        .setColor(entry.index === mine ? ACCENT_CSS : '#e8f4ff')
        .setVisible(true);
    });

    // A spectator has no total, so there is nothing to record.
    this.bestText.setText(mine === null ? '' : `ベスト ${saveBest(this.scene.key, myTotal)}`);
    this.setResultActive(true);
  }

  private setSpinActive(active: boolean): void {
    this.spinButton.setFillStyle(active ? ACCENT : 0x3a4560);
    this.spinLabel.setColor(active ? '#06121f' : DIM);
    if (active) this.spinButton.setInteractive({ useHandCursor: true });
    else this.spinButton.disableInteractive();
  }

  private buildEventUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 80, 340, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    this.eventIcon = this.add.text(cx, cy - 118, '', { fontSize: '46px' }).setOrigin(0.5);
    this.eventLabel = this.add
      .text(cx, cy - 62, '', { ...TEXT_STYLE, fontSize: '22px', align: 'center' })
      .setOrigin(0.5);
    this.effectTexts = Array.from({ length: MAX_EFFECT_LINES }, (_, line) =>
      this.add
        .text(cx, cy - 12 + line * 32, '', { ...TEXT_STYLE, fontSize: '19px' })
        .setOrigin(0.5),
    );

    this.nextButton = this.add
      .rectangle(cx, cy + 118, 220, 52, ACCENT)
      .on('pointerdown', () => this.dismissEvent());
    const nextLabel = this.add
      .text(cx, cy + 118, 'つぎへ', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.eventUi = this.add
      .container(0, 0, [
        dim,
        panel,
        this.eventIcon,
        this.eventLabel,
        ...this.effectTexts,
        this.nextButton,
        nextLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }

  private buildResultUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 80, 420, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    const title = this.add
      .text(cx, cy - 170, 'ゴール！', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);

    // One row per seat: a four-player ranking is the result now, not one
    // player's six stats.
    this.resultRows = Array.from({ length: SEAT_COUNT }, (_, row) =>
      this.add
        .text(cx, cy - 100 + row * 34, '', { ...TEXT_STYLE, fontSize: '20px' })
        .setOrigin(0.5),
    );

    this.bestText = this.add
      .text(cx, cy + 56, '', { ...TEXT_STYLE, fontSize: '20px', color: DIM })
      .setOrigin(0.5);

    this.resetButton = this.add
      .rectangle(cx, cy + 116, 220, 56, ACCENT)
      .on('pointerdown', () => this.commitReset());
    const resetLabel = this.add
      .text(cx, cy + 116, 'リセット', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.toMenuButton = this.add
      .rectangle(cx, cy + 182, 220, 56, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .on('pointerdown', () => {
        // Same deferred-start race as onRoom: a snapshot landing before this
        // queued start flushes must not also queue a second scene.start.
        this.leaving = true;
        this.scene.start('Menu');
      });
    const toMenuLabel = this.add
      .text(cx, cy + 182, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);

    this.resultUi = this.add
      .container(0, 0, [
        dim,
        panel,
        title,
        ...this.resultRows,
        this.bestText,
        this.resetButton,
        resetLabel,
        this.toMenuButton,
        toMenuLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }

  private commitReset(): void {
    void commitRoom(resetRoom(this.room), this.room.version).catch((error) => {
      console.warn('reset rejected', error);
    });
  }

  /**
   * boardResetButton sits outside both popups, and neither popup's dim
   * rectangle is interactive — so without this, a stray tap in that corner
   * reaches straight through the overlay covering it and resets the match
   * for all four players. It stays live everywhere else, including offline:
   * see `onError`, リセット is the only escape once a snapshot stops
   * arriving, and closing a popup (つぎへ works regardless of connectivity)
   * re-enables it here.
   */
  private refreshBoardReset(): void {
    const covered = this.eventUi.visible || this.resultUi.visible;
    if (covered) this.boardResetButton.disableInteractive();
    else this.boardResetButton.setInteractive({ useHandCursor: true });
  }

  // Visibility alone is not enough: a hidden container's interactive children
  // still land in the pointer hit-test, which would leave dead zones over the
  // board and swallow taps on ルーレット. Same reason as
  // BirdScene.setGameOverUiActive.
  private setEventActive(active: boolean): void {
    this.eventUi.setVisible(active);
    if (active) this.nextButton.setInteractive({ useHandCursor: true });
    else this.nextButton.disableInteractive();
    this.refreshBoardReset();
  }

  private setResultActive(active: boolean): void {
    this.resultUi.setVisible(active);
    if (active) {
      this.resetButton.setInteractive({ useHandCursor: true });
      this.toMenuButton.setInteractive({ useHandCursor: true });
    } else {
      this.resetButton.disableInteractive();
      this.toMenuButton.disableInteractive();
    }
    this.refreshBoardReset();
  }
}
