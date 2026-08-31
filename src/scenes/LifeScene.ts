import Phaser from 'phaser';

import { getClientId } from '../core/clientId';
import { saveBest } from '../core/highScore';
import { BOARD, GOAL_INDEX, type Tier } from '../core/life/board';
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
  seatOfPlayer,
} from '../core/life/room';
import { type LifeState, rollRoulette, type TurnLog } from '../core/life/state';
import {
  type Effects,
  isGain,
  STAT_KEYS,
  STAT_LABELS,
  type StatKey,
  type Stats,
  statLines,
} from '../core/life/stats';
import { commitRoom, subscribeRoom } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import { TILE_SIZE, TOKEN_RADIUS, tileCenter, tokenCenter } from '../ui/lifeLayout';
import { PLAYER_COLORS, PLAYER_COLORS_CSS } from '../ui/playerColors';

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
 * ステータス, centred in the band between the board's bottom edge (748: the
 * last row's centre at 704 plus half a tile) and the ルーレット button's top
 * (802). Safe-area clearance lives in-scene, so this is an absolute y like
 * the rest, and the band is only 54px — hence the shorter button.
 */
const STATUS_BUTTON_Y = 775;
const STATUS_BUTTON_HEIGHT = 40;
/** Vertical pitch of one player's block in the status panel. */
const STATUS_ROW_HEIGHT = 76;

/**
 * The event popup's stat grid: two columns of three, one cell per stat.
 *
 * Two columns rather than the HUD's three because a cell here carries a delta
 * as well as a value — `ストレス 100 +60` does not fit in a third of the
 * panel. Each cell left-aligns its label at LABEL_X and right-aligns its
 * delta at DELTA_X, so the labels line up down the left of a column and the
 * deltas down its right, and neither ragged number pushes the other around.
 */
const GRID_COLUMNS = 2;
const GRID_LABEL_X = [-150, 10];
const GRID_DELTA_X = [-10, 150];
const GRID_ROW_Y = [-16, 14, 44];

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
   * Latched whenever this device can no longer trust the board it would
   * draw: `showRoomError` sets it on a corrupt-but-shape-legal document
   * (fails `isRenderable`), and `onError` sets it on a dead listener (no
   * further snapshot will ever arrive to fix things). Cleared only when a
   * later snapshot passes `isRenderable` — which can never happen after a
   * listener error, so that path stays latched forever, on purpose. While
   * set, `drain`, `finishTurn`, and takeTurn's rejection handler all refuse
   * to re-arm ルーレット or overwrite whichever banner is currently shown
   * — without this, a turn already mid-animation (or already in flight to
   * Firestore) when either failure lands would finish, call `finishTurn`,
   * and re-enable spinning against a room this device can no longer trust.
   */
  private halted = false;
  /** Resumes the queue when the event popup is dismissed. */
  private resume: (() => void) | null = null;
  /**
   * Set just before `scene.start`, which Phaser defers to the next frame.
   * The Firestore listener stays live until shutdown, so without this a
   * second snapshot in the same frame would queue a second `scene.start`
   * and keep animating a match this scene is about to abandon.
   */
  private leaving = false;
  /**
   * Bumped once per `create()` — deliberately NOT reset to a constant like
   * every other per-visit field above, because its whole job is to differ
   * between visits. Phaser reuses this scene instance across `scene.start`,
   * so `halted`/`leaving` alone are not enough: both are reset to `false`
   * by the very `create()` that starts a new visit, which is exactly the
   * window a promise from the *previous* visit (e.g. takeTurn's in-flight
   * commitRoom) can still resolve in and read them as if it belonged to the
   * new one. A callback that captures `this.generation` before the async
   * boundary and compares it after can tell "my visit" from "some later
   * visit" even though every other flag has already been reset.
   */
  private generation = 0;

  private tokens!: Phaser.GameObjects.Arc[];
  private statTexts!: Record<StatKey, Phaser.GameObjects.Text>;
  private turnText!: Phaser.GameObjects.Text;
  private rouletteText!: Phaser.GameObjects.Text;
  private spinButton!: Phaser.GameObjects.Rectangle;
  private spinLabel!: Phaser.GameObjects.Text;
  private boardResetButton!: Phaser.GameObjects.Rectangle;

  private eventUi!: Phaser.GameObjects.Container;
  private eventOwner!: Phaser.GameObjects.Text;
  private eventIcon!: Phaser.GameObjects.Text;
  private eventLabel!: Phaser.GameObjects.Text;
  private statCells!: { value: Phaser.GameObjects.Text; delta: Phaser.GameObjects.Text }[];
  private nextButton!: Phaser.GameObjects.Rectangle;

  private statusUi!: Phaser.GameObjects.Container;
  private statusRows!: { name: Phaser.GameObjects.Text; lines: Phaser.GameObjects.Text[] }[];
  private statusButton!: Phaser.GameObjects.Rectangle;
  private closeStatusButton!: Phaser.GameObjects.Rectangle;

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
    this.halted = false;
    this.resume = null;
    this.leaving = false;
    // Incremented, not reset — see the field's own comment for why.
    this.generation += 1;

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
        .circle(start.x, start.y, TOKEN_RADIUS, PLAYER_COLORS[player])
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
    // boardResetButton, it is never disableInteractive'd: refreshBoardButtons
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

    // Needs no network, so it stays live offline and under `halted`: a player
    // frozen on an error banner can still read the stats they had.
    this.statusButton = this.add
      .rectangle(WIDTH / 2, STATUS_BUTTON_Y, 180, STATUS_BUTTON_HEIGHT, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.setStatusActive(true));
    this.add
      .text(WIDTH / 2, STATUS_BUTTON_Y, 'ステータス', { ...TEXT_STYLE, fontSize: '19px' })
      .setOrigin(0.5);

    this.buildEventUi();
    this.buildResultUi();
    // Before anything can call refreshBoardButtons, which reads statusUi.
    this.buildStatusUi();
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
    // A renderable snapshot clears any earlier error latch — see `halted`.
    // This is the only place that clears it: onError's listener is dead, so
    // no snapshot will ever arrive there to clear it, which is intentional.
    this.halted = false;
    // isRenderable(room) being true guarantees state is a well-shaped,
    // non-null LifeState.
    const state = room.state as LifeState;

    // Names are typed at runtime, so their DotGothic16 subsets cannot come
    // from main.ts's fixed sample — and canvas text never reflows when a font
    // lands late. The lobby starts this load before it starts this scene, but
    // in flight is not finished, and a spectator can land here mid-match
    // without ever having seen those names in a lobby. Repaint the banner when
    // it resolves; the popup header, the status panel and the result rows are
    // all drawn later, by which time the subset is in.
    const generation = this.generation;
    void ensureGlyphs(state.players.map((p) => p.name).join('')).then(() => {
      if (generation !== this.generation || this.leaving || this.halted) return;
      // Every place a typed name is already on screen, not just the banner: a
      // slow first load can render the panel, the popup or the result before
      // the subset arrives, and those would otherwise keep the fallback font
      // for the rest of the session — the exact failure ensureGlyphs exists
      // to prevent.
      this.renderTurn();
      if (this.statusUi.visible) this.renderStatus();
      if (this.resultUi.visible) this.showResult();
      const log = this.state?.last;
      if (this.eventUi.visible && this.state !== null && log != null) {
        repaintText(this.eventOwner, this.eventOwnerText(this.state, log.player));
      }
    });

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
   * Releases a `resume` parked by `reveal` while the event popup was open,
   * clearing the `animating` flag it was guarding. Safe specifically when
   * called from `showRoomError`/`onError`: by the time either runs, any
   * tween/timer chain that would otherwise call `resume` has already
   * completed, so nothing else is going to call it — つぎへ, resume's only
   * other caller, would otherwise be the sole path back to a working
   * `animating`, and in showRoomError's case setEventActive(false) below
   * disables that very button. Never call this from the mid-walk case —
   * that one already recovers on its own via finishTurn's `halted` early
   * return still letting `done()` run, and clearing `animating` here too
   * would double-drain.
   */
  private releaseParkedResume(): void {
    if (this.resume !== null) {
      this.resume = null;
      this.animating = false;
    }
  }

  /**
   * phase is 'playing' but the state isn't something the board can draw. No
   * rendering, no animation — just the error banner, ルーレット disabled,
   * and リセット left live so the room can be cleared. Also clears any popup
   * that might have been showing, since refreshBoardButtons (called by
   * setEventActive/setResultActive below) is what keeps リセット reachable.
   */
  private showRoomError(): void {
    this.halted = true;
    // Nothing queued should replay against a room that just proved corrupt,
    // and drain() checks `halted` before shifting the next one anyway.
    this.pending = [];
    this.releaseParkedResume();
    this.setEventActive(false);
    this.setResultActive(false);
    this.turnText.setText('エラー');
    this.setSpinActive(false);
  }

  /**
   * The Firestore listener failed permanently — no further snapshot is
   * ever coming, so `halted` latches here just like it does in
   * showRoomError, and for the same reason: an outstanding spin, walk, or
   * open event popup must not finish, call `finishTurn`, and re-arm
   * ルーレット for a room this device can no longer see updates to.
   * Neither boardResetButton nor メニューへ is touched here — unlike
   * ルーレット, neither depends on this device trusting `this.room`:
   * メニューへ needs no network at all, and リセット failing here is
   * harmless (it only logs a rejected write). boardResetButton's own
   * interactive state is left exactly as it already was, same as before
   * this method existed — see its own comment in create().
   */
  private onError(): void {
    this.halted = true;
    this.pending = [];
    this.releaseParkedResume();
    this.turnText.setText('せつぞくできません');
    this.setSpinActive(false);
  }

  /** Plays queued states one at a time, so a fast turn never cuts off a walk. */
  private drain(): void {
    // showRoomError/onError already cleared `pending`, but a turn already
    // mid-animation when either landed could still call back in here —
    // refuse to start another rather than resume against a room this
    // device can no longer trust.
    if (this.animating || this.halted) return;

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
      // Coloured here rather than at construction: a token's colour belongs to
      // the seat its player claimed, which is not known until a room arrives.
      this.tokens[index]
        .setFillStyle(PLAYER_COLORS[seatOfPlayer(this.room, index) ?? index])
        .setPosition(x, y)
        .setVisible(true);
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
      this.refreshSpin();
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

    // A turn can animate underneath an open panel; without this it would show
    // the stats from before the event that just resolved.
    if (this.statusUi.visible) this.renderStatus();
  }

  /**
   * Everyone's six stats, from the state currently on screen.
   *
   * Reads `this.state`, the trailing snapshot being drawn, not `this.room`,
   * the newest one — the same reasoning as `renderStats`: during a queued
   * replay the two are different documents, and mixing them is what let the
   * banner and the name contradict each other.
   */
  private renderStatus(): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();

    this.statusRows.forEach((row, index) => {
      const player = state.players[index];
      if (player === undefined) {
        row.name.setText('').setVisible(false);
        for (const line of row.lines) line.setText('').setVisible(false);
        return;
      }

      const turn = index === state.turn ? '▶ ' : '';
      const you = index === mine ? '（あなた）' : '';
      // repaintText: this render is also how an open panel picks up a name's
      // font subset once it lands, and setText alone would paint nothing when
      // the string has not changed.
      repaintText(row.name, `${turn}${player.name}${you}`);
      row.name
        .setColor(PLAYER_COLORS_CSS[seatOfPlayer(this.room, index) ?? index])
        .setVisible(true);

      row.lines.forEach((line, half) => {
        const keys = STAT_KEYS.slice(half * STAT_COLUMNS, half * STAT_COLUMNS + STAT_COLUMNS);
        line
          .setText(keys.map((key) => `${STAT_LABELS[key]} ${player.stats[key]}`).join('  '))
          .setVisible(true);
      });
    });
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
    repaintText(
      this.turnText,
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

    // Captured before the async boundary: Phaser reuses this scene instance
    // across scene.start, and create() resets `halted`/`leaving` to false
    // for the new visit — so if this write is still in flight when the
    // player leaves and comes back, checking those two alone would read as
    // "current visit, all clear" even though this callback belongs to the
    // one before. Comparing generations catches that even after every other
    // flag has been reset out from under it.
    const generation = this.generation;
    const roll = rollRoulette(Math.random);
    const draw = Math.random();
    void commitRoom(applySpin(this.room, { type: 'spin', roll, draw }), this.room.version).catch(
      (error) => {
        console.warn('spin rejected', error);
        // A later visit on this same reused instance: this.room, pending,
        // and spinButton all belong to that visit now, not this write. Bail
        // before consulting any of them — halted/leaving describe *this*
        // visit and would both read false here regardless of what actually
        // happened to the one this callback came from.
        if (generation !== this.generation) return;
        // A corrupt snapshot, a dead listener, or a scene.start already
        // queued by リセット / メニューへ can all land while this write is
        // in flight. Re-arming ルーレット under `halted` would let a tap
        // run reduce() on a room this device can no longer trust and write
        // it back — the exact thing the latch exists to prevent; racing
        // scene.start would dereference this.scene after destroy() clears
        // it. None of the three is coming back to re-arm this button, so
        // there is nothing to do.
        if (this.halted || this.leaving) return;
        // The write never landed, so no snapshot is coming to re-arm this
        // button — do it here, or the match wedges for everyone. A version
        // guard rejecting the write (commitRoom resolving false) is the
        // opposite case: someone else wrote, and their snapshot is on its
        // way, so that path is deliberately left alone.
        this.refreshSpin();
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
    // repaintText: the name is typed at runtime, so its font subset may have
    // landed only after an earlier draw — see ui/fontReady.ts.
    repaintText(this.eventOwner, this.eventOwnerText(state, log.player));
    this.eventOwner.setColor(PLAYER_COLORS_CSS[seatOfPlayer(this.room, log.player) ?? log.player]);
    this.eventIcon.setText(square.tier ? TIER_STYLE[square.tier].icon : '');
    this.eventLabel.setText(log.event.label);
    this.renderEventStats(state.players[log.player].stats, log.event.effects);
    this.resume = done;
    this.setEventActive(true);
  }

  /**
   * The popup's header: whose event this is.
   *
   * The popup covers the turn banner, so without this line a player watching
   * four tokens has nothing telling them whether the 💀 they are reading
   * happened to them.
   */
  private eventOwnerText(state: LifeState, player: number): string {
    if (player === this.myPlayerIndex()) return 'あなたのイベント';
    return `${state.players[player].name} のイベント`;
  }

  /**
   * Where the player now stands, and what this event just did to it.
   *
   * All six stats, not only the ones the event named: the popup covers the
   * HUD, so a player reading `お金 +300` used to have no way to see what that
   * made their money without dismissing it first. `stats` are the mover's
   * *post*-event numbers, so the value and the delta agree — `reveal` has
   * already advanced `this.state` to the state that produced them.
   *
   * An untouched stat is drawn dim with no delta, which is what makes the
   * changed ones read at a glance.
   */
  private renderEventStats(stats: Stats, effects: Effects): void {
    statLines(stats, effects).forEach((line, index) => {
      const cell = this.statCells[index];
      cell.value
        .setText(`${STAT_LABELS[line.key]} ${line.value}`)
        .setColor(line.delta === null ? DIM : '#e8f4ff');

      if (line.delta === null) {
        cell.delta.setText('').setVisible(false);
        return;
      }
      cell.delta
        .setText(signed(line.delta))
        .setColor(isGain(line.key, line.delta) ? GAIN : LOSS)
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
    // A corrupt snapshot or a dead listener can land mid-animation of a
    // turn that started before it arrived; showRoomError/onError already
    // set the right banner and disabled ルーレット, and this must not
    // paint over either.
    if (this.halted) return;

    this.renderStats();
    this.renderTurn();

    if (this.state?.finished) {
      this.showResult();
      return;
    }
    // Still queued turns to replay: the button comes back when they are done.
    this.refreshSpin();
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
      // repaintText, not setText: the name is typed at runtime, so its font
      // subset may have landed only after an earlier draw — see fontReady.ts.
      repaintText(
        text,
        `${row + 1}位  ${entry.name}  ${entry.total}${entry.index === mine ? '（あなた）' : ''}`,
      );
      text
        .setColor(PLAYER_COLORS_CSS[seatOfPlayer(this.room, entry.index) ?? entry.index])
        .setVisible(true);
    });

    // A spectator has no total, so there is nothing to record.
    this.bestText.setText(mine === null ? '' : `ベスト ${saveBest(this.scene.key, myTotal)}`);
    this.setResultActive(true);
  }

  /**
   * Arms ルーレット from the current turn and queue — unless something is in
   * the way.
   *
   * No overlay's dim rectangle is interactive, and ルーレット sits outside
   * all three panels, so a tap in that area reaches straight through and
   * commits a turn behind whatever is open. That is the same hazard
   * `refreshBoardButtons` exists for; this is its half for the one button
   * whose enabled state is also turn-dependent, which is why the two cannot
   * be folded together.
   */
  private refreshSpin(): void {
    if (this.halted || this.eventUi.visible || this.resultUi.visible || this.statusUi.visible) {
      this.setSpinActive(false);
      return;
    }
    this.setSpinActive(isMyTurn(this.room, this.clientId) && this.pending.length === 0);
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
    this.eventOwner = this.add
      .text(cx, cy - 150, '', { ...TEXT_STYLE, fontSize: '18px' })
      .setOrigin(0.5);
    this.eventIcon = this.add.text(cx, cy - 118, '', { fontSize: '46px' }).setOrigin(0.5);
    this.eventLabel = this.add
      .text(cx, cy - 62, '', { ...TEXT_STYLE, fontSize: '22px', align: 'center' })
      .setOrigin(0.5);
    // One cell per stat, in STAT_KEYS order, filling the grid row-major. Built
    // once and reused like every other panel here, which is why `statLines`
    // always returns six rows rather than only the ones an event touched.
    this.statCells = STAT_KEYS.map((_, index) => {
      const column = index % GRID_COLUMNS;
      const y = cy + GRID_ROW_Y[Math.floor(index / GRID_COLUMNS)];

      return {
        value: this.add
          .text(cx + GRID_LABEL_X[column], y, '', { ...TEXT_STYLE, fontSize: '16px' })
          .setOrigin(0, 0.5),
        delta: this.add
          .text(cx + GRID_DELTA_X[column], y, '', { ...TEXT_STYLE, fontSize: '16px' })
          .setOrigin(1, 0.5),
      };
    });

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
        this.eventOwner,
        this.eventIcon,
        this.eventLabel,
        ...this.statCells.flatMap((cell) => [cell.value, cell.delta]),
        this.nextButton,
        nextLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }

  /**
   * Everyone's stats, on demand.
   *
   * One block per seat, built once and hidden when unused — the same shape as
   * the result panel, for the same reason: the row count is fixed, so the
   * objects can be. Nothing here writes to the room, so the panel works
   * offline.
   */
  private buildStatusUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 60, 470, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    const title = this.add
      .text(cx, cy - 205, 'ステータス', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5);

    this.statusRows = Array.from({ length: SEAT_COUNT }, (_, row) => {
      const top = cy - 155 + row * STATUS_ROW_HEIGHT;
      return {
        name: this.add.text(cx, top, '', { ...TEXT_STYLE, fontSize: '19px' }).setOrigin(0.5),
        lines: [0, 1].map((line) =>
          this.add
            .text(cx, top + 26 + line * 22, '', { ...TEXT_STYLE, fontSize: '15px', color: DIM })
            .setOrigin(0.5),
        ),
      };
    });

    this.closeStatusButton = this.add
      .rectangle(cx, cy + 190, 220, 52, ACCENT)
      .on('pointerdown', () => this.setStatusActive(false));
    const closeLabel = this.add
      .text(cx, cy + 190, 'とじる', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.statusUi = this.add
      .container(0, 0, [
        dim,
        panel,
        title,
        ...this.statusRows.flatMap((row) => [row.name, ...row.lines]),
        this.closeStatusButton,
        closeLabel,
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

  private setStatusActive(active: boolean): void {
    // Filled before it is shown, never while hidden: the panel is the only
    // consumer of this render.
    if (active) this.renderStatus();
    this.statusUi.setVisible(active);
    if (active) this.closeStatusButton.setInteractive({ useHandCursor: true });
    else this.closeStatusButton.disableInteractive();
    // Set after the visibility flip, which is what refreshSpin reads.
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  /**
   * boardResetButton and ステータス both sit outside every popup, and no
   * popup's dim rectangle is interactive — so without this, a stray tap in
   * either place reaches straight through the overlay covering it and, in
   * リセット's case, resets the match for all four players. Both stay live
   * everywhere else, including offline: see `onError`, リセット is the only
   * escape once a snapshot stops arriving, and closing a popup (つぎへ works
   * regardless of connectivity) re-enables them here.
   */
  private refreshBoardButtons(): void {
    const covered = this.eventUi.visible || this.resultUi.visible || this.statusUi.visible;
    if (covered) {
      this.boardResetButton.disableInteractive();
      this.statusButton.disableInteractive();
    } else {
      this.boardResetButton.setInteractive({ useHandCursor: true });
      this.statusButton.setInteractive({ useHandCursor: true });
    }
  }

  // Visibility alone is not enough: a hidden container's interactive children
  // still land in the pointer hit-test, which would leave dead zones over the
  // board and swallow taps on ルーレット. Same reason as
  // BirdScene.setGameOverUiActive.
  private setEventActive(active: boolean): void {
    this.eventUi.setVisible(active);
    if (active) this.nextButton.setInteractive({ useHandCursor: true });
    else this.nextButton.disableInteractive();
    this.closeCoveredStatus(active);
    this.refreshBoardButtons();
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
    this.closeCoveredStatus(active);
    this.refreshBoardButtons();
  }

  /**
   * The three panels are mutually exclusive, and an event or a result wins.
   *
   * Another player's turn can reach an event — or finish the match — while
   * this player has ステータス open. Stacking them is not just untidy: no dim
   * layer is interactive, so つぎへ and the result's リセット would go on
   * taking taps from underneath the status panel, and リセット clears the
   * match for all four players before anyone has read the result.
   *
   * Called only after the covering panel's own visibility is already set,
   * because `setStatusActive` re-arms ルーレット from what is visible — run
   * the other way round it would bring the button back alive under the popup.
   */
  private closeCoveredStatus(active: boolean): void {
    if (active && this.statusUi.visible) this.setStatusActive(false);
  }
}
