import Phaser from 'phaser';

import { getClientId } from '../core/clientId';
import {
  canStart,
  claimSeat,
  createRoom,
  isMatchLive,
  nameAt,
  type Room,
  releaseSeat,
  resetRoom,
  SEAT_COUNT,
  SEAT_LABELS,
  seatOf,
  startMatch,
} from '../core/life/room';
import { loadPlayerName, savePlayerName } from '../core/playerName';
import { commitRoom, subscribeRoom } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import {
  addPressEffect,
  BUTTON_LABEL_CSS,
  buttonTexture,
  DAY_INK_CSS,
  DIM_FLOAT_CSS,
  DIM_INK_CSS,
  drawBackdrop,
  FLOAT_STROKE_CSS,
  floatStrokeWidth,
  makeButton,
} from '../ui/lifeChrome';
import { ensureLifeTextures, ensureRoundedRect, PAWN_TEXTURES } from '../ui/lifeTextures';
import { promptName } from '../ui/nameInput';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };
// Was a bare '#7f93b3' literal, hand-typed here and again in LifeScene —
// the duplication CARD_STRESS_WARN_HEX's own comment in LifeScene warns
// against, just for a different value. See DIM_INK_CSS's own comment in
// lifeChrome.ts for the contrast numbers behind the retune.
//
// For a label on this scene's own idle-seat white fill only — the
// subtitle and statusText float directly over the backdrop instead, and
// use DIM_FLOAT_CSS plus a stroke; see that constant's own comment.
const DIM = DIM_INK_CSS;

const SEAT_TOP = 268;
const SEAT_HEIGHT = 66;
const SEAT_GAP = 16;
const SEAT_WIDTH = 300;

/** Insets from the bottom of the canvas — safe-area clearance lives in-scene. */
const START_Y = HEIGHT - 244;
const RESET_Y = HEIGHT - 168;
const MENU_Y = HEIGHT - 92;

export class LifeLobbyScene extends Phaser.Scene {
  private room: Room = createRoom();
  private clientId = '';
  private unsubscribe: (() => void) | null = null;
  private offline = false;
  /**
   * Set just before `scene.start`, which Phaser defers to the next frame.
   * The Firestore listener stays live until shutdown, so without this a
   * second snapshot in the same frame would queue a second `scene.start`.
   */
  private leaving = false;
  /**
   * Bumped once per `create()`, never reset — Phaser reuses the scene instance
   * across `scene.start`, so a name prompt still open when the player leaves
   * and comes back would resolve into a *different* visit with `leaving`
   * already reset to false. Comparing generations across the await is the only
   * thing that can tell the two apart. Same reasoning as LifeScene's own field.
   */
  private generation = 0;
  /** The open name prompt, so leaving the lobby can take it back. */
  private promptAbort: AbortController | null = null;

  private seatButtons!: Phaser.GameObjects.Image[];
  private seatNames!: Phaser.GameObjects.Text[];
  private seatStates!: Phaser.GameObjects.Text[];
  private startButton!: Phaser.GameObjects.Image;
  private startLabel!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    // Every per-visit field is set here rather than in an initializer: Phaser
    // reuses the scene instance across scene.start.
    this.clientId = getClientId();
    this.room = createRoom();
    this.offline = false;
    this.leaving = false;
    this.promptAbort = null;
    // Incremented, not reset — see the field's own comment for why.
    this.generation += 1;

    ensureLifeTextures(this);
    // The lobby never walks a stage, so it always shows 高校1年's scene.
    drawBackdrop(this, 0);

    this.add
      .text(WIDTH / 2, 128, '人生ゲーム', { ...TEXT_STYLE, fontSize: '36px' })
      .setShadow(0, 3, '#000000', 6)
      .setOrigin(0.5);
    this.add
      // Sits directly over drawBackdrop's own sky/building art, straddling
      // both at this x — DIM_FLOAT_CSS and a stroke, not DIM, for the same
      // reason LifeScene's stageText carries one. See DIM_FLOAT_CSS's own
      // comment in lifeChrome.ts.
      .text(WIDTH / 2, 184, 'プレイヤーをえらぶ', {
        ...TEXT_STYLE,
        fontSize: '19px',
        color: DIM_FLOAT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(19),
      })
      .setOrigin(0.5);

    this.buildSeats();

    const start = makeButton(this, WIDTH / 2, START_Y, 260, 60, 'スタート', 'primary', 26);
    this.startButton = start.image.on('pointerdown', () => this.commit(startMatch(this.room)));
    this.startLabel = start.label;
    addPressEffect(this, start);

    // Always live: a seat held by a closed tab is freed no other way.
    const reset = makeButton(this, WIDTH / 2, RESET_Y, 260, 52, 'リセット', 'ghost', 22);
    reset.image
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.commit(resetRoom(this.room)));
    addPressEffect(this, reset);

    // Always live, like リセット: メニューへ needs no network either.
    const menu = makeButton(this, WIDTH / 2, MENU_Y, 260, 52, 'メニューへ', 'ghost', 22);
    menu.image.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      // Same deferred-start race as onRoom: a snapshot landing before this
      // queued start flushes must not also queue 'Life'.
      this.leaving = true;
      this.scene.start('Menu');
    });
    addPressEffect(this, menu);

    // Sits over the board's own grass with no panel behind it — same
    // treatment as the subtitle above.
    this.statusText = this.add
      .text(WIDTH / 2, RESET_Y - 46, '', {
        ...TEXT_STYLE,
        fontSize: '16px',
        color: DIM_FLOAT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(16),
      })
      .setOrigin(0.5);

    this.render();

    this.unsubscribe = subscribeRoom(
      (room) => this.onRoom(room),
      () => this.onError(),
    );
    // A listener that outlives its scene keeps billing reads for a lobby
    // nobody is looking at.
    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
      // The prompt is a DOM overlay, not a game object, so nothing about
      // leaving this scene takes it down on its own — and it covers the whole
      // viewport, so it would swallow every tap on whatever replaces the
      // lobby. Most often that is the board: another client pressing スタート
      // starts it under an open prompt.
      this.dismissPrompt();
    });
  }

  /** The texture a seat row wears: its own when yours, the shared idle one otherwise. */
  private seatTexture(mine: boolean): string {
    if (mine) {
      // A pale wash of the accent, not plain white — the pill still needs to
      // read as "yours" once idle is white too, not only by its border.
      //
      // Lightened from 0xfff3d9: PLAYER_TEXT_CSS's four inks (the seat label
      // and, since this fill's own introduction, the name and あなた state
      // once a seat is yours — see render()) sat at 4.42-4.46:1 against it,
      // just under the 4.5 floor this branch holds everywhere else. This
      // fill is warmer than the white panels those inks were tuned against;
      // nudging it this much lighter — still the same cream, not white —
      // clears 4.5:1 for all four with a little headroom (4.50-4.54) rather
      // than singling out one ink to darken.
      return ensureRoundedRect(this, 'life-seat-mine', SEAT_WIDTH, SEAT_HEIGHT, 16, {
        fill: 0xfff6e2,
        stroke: 0xffb347,
      });
    }
    return ensureRoundedRect(this, 'life-seat-idle', SEAT_WIDTH, SEAT_HEIGHT, 16, {
      fill: 0xffffff,
      stroke: 0xe4e9f0,
    });
  }

  private buildSeats(): void {
    this.seatButtons = [];
    this.seatNames = [];
    this.seatStates = [];

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const y = SEAT_TOP + seat * (SEAT_HEIGHT + SEAT_GAP);

      this.seatButtons.push(
        this.add
          .image(WIDTH / 2, y, this.seatTexture(false))
          .on('pointerdown', () => void this.toggleSeat(seat)),
      );
      // The seat's pawn and colour, which its player keeps for the whole
      // match — see ui/playerColors.ts.
      this.add.image(WIDTH / 2 - SEAT_WIDTH / 2 + 30, y, PAWN_TEXTURES[seat]).setScale(0.9);
      this.add
        .text(WIDTH / 2 - SEAT_WIDTH / 2 + 52, y, SEAT_LABELS[seat], {
          ...TEXT_STYLE,
          fontSize: '24px',
          color: PLAYER_TEXT_CSS[seat],
        })
        .setOrigin(0, 0.5);
      this.seatNames.push(
        this.add.text(WIDTH / 2, y, '', { ...TEXT_STYLE, fontSize: '19px' }).setOrigin(0.5),
      );
      this.seatStates.push(
        this.add
          .text(WIDTH / 2 + SEAT_WIDTH / 2 - 22, y, '空', {
            ...TEXT_STYLE,
            fontSize: '19px',
            color: DIM,
          })
          .setOrigin(1, 0.5),
      );
    }
  }

  private onRoom(room: Room | null): void {
    if (this.leaving) return;

    this.offline = false;
    this.room = room ?? createRoom();

    // Names are typed at runtime, so their Zen Maru Gothic subsets cannot come
    // from main.ts's fixed sample — and canvas text never reflows when a font
    // lands late. Load, then repaint through render().
    const generation = this.generation;
    void ensureGlyphs(this.room.names?.join('') ?? '').then(() => {
      if (generation !== this.generation || this.leaving) return;
      this.render();
    });

    // Someone already pressed スタート. The board is the only place to be,
    // whether this player holds a seat or is about to spectate — but only
    // while the match is still being played. A finished one sits in the
    // document until リセット, and following it would bounce every later
    // visitor onto a result panel they cannot leave except through the
    // board's own リセット, with the seat rows never reachable.
    if (isMatchLive(this.room)) {
      this.leaving = true;
      this.scene.start('Life');
      return;
    }
    this.render();
  }

  private onError(): void {
    this.offline = true;
    this.render();
  }

  private render(): void {
    // claimSeat and releaseSeat both require a lobby, so while a finished
    // match sits in the document every seat tap would open the name prompt,
    // take a name, and commit nothing. Rows that cannot do anything must not
    // look like they can — リセット is the button that clears it, and it is
    // already on screen.
    const stale = this.room.phase !== 'lobby';

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const holder = this.room.seats[seat];
      const mine = holder === this.clientId;

      let state = '空';
      if (mine) state = 'あなた';
      else if (holder !== null) state = '使用中';

      // repaintText, not setText: a name arrives at runtime, so its
      // Zen Maru Gothic subset may still be loading — see onRoom's ensureGlyphs.
      repaintText(this.seatNames[seat], nameAt(this.room, seat) ?? '');
      // PLAYER_TEXT_CSS, not PLAYER_COLORS_CSS: this is ink on the seat's own
      // pale fill (see seatTexture), exactly the surface PLAYER_TEXT_CSS
      // exists for — PLAYER_COLORS_CSS's bright seat colours read at well
      // under 4.5:1 there.
      this.seatNames[seat].setColor(mine ? PLAYER_TEXT_CSS[seat] : DAY_INK_CSS);
      this.seatStates[seat].setText(state).setColor(mine ? PLAYER_TEXT_CSS[seat] : DIM);
      this.seatButtons[seat].setTexture(this.seatTexture(mine));

      // Visibility alone is never enough in Phaser: an interactive object
      // still lands in the pointer hit-test.
      if (!this.offline && !stale && (holder === null || mine)) {
        this.seatButtons[seat].setInteractive({ useHandCursor: true });
      } else {
        this.seatButtons[seat].disableInteractive();
      }
    }

    const live = !this.offline && canStart(this.room);
    this.startButton.setTexture(buttonTexture(this, live ? 'primary' : 'disabled', 260, 60));
    this.startLabel.setColor(live ? BUTTON_LABEL_CSS.primary : BUTTON_LABEL_CSS.disabled);
    if (live) this.startButton.setInteractive({ useHandCursor: true });
    else this.startButton.disableInteractive();

    let status = '';
    if (this.offline) status = 'せつぞくできません';
    else if (stale) status = 'まえのゲームをリセットしてください';
    this.statusText.setText(status);
  }

  private async toggleSeat(seat: number): Promise<void> {
    // Releasing your own seat asks nothing.
    if (seatOf(this.room, this.clientId) === seat) {
      this.commit(releaseSeat(this.room, this.clientId));
      return;
    }

    const generation = this.generation;
    // Held so `dismissPrompt` can close a prompt this scene will not outlive.
    const controller = new AbortController();
    this.promptAbort = controller;
    const name = await promptName({
      label: 'なまえを入力',
      value: loadPlayerName(),
      signal: controller.signal,
      // 人生ゲーム's lobby is daylight; promptName defaults to 青鳥's night
      // palette, so this is the one caller that has to opt out of it.
      theme: 'day',
    });
    if (this.promptAbort === controller) this.promptAbort = null;
    if (name === null) return;
    // The prompt is modal but the room is not: a snapshot can have started the
    // match, or another scene visit can have begun, while it was open.
    if (generation !== this.generation || this.leaving) return;

    savePlayerName(name);
    // Built from `this.room` as it is *now*, not from a room captured before
    // the prompt opened — a stale version would fail commitRoom's guard and
    // the claim would vanish with nothing on screen to explain it. If someone
    // took the seat meanwhile, claimSeat returns the room unchanged and the
    // next snapshot shows the player why.
    this.commit(claimSeat(this.room, seat, this.clientId, name));
  }

  /** Closes any open name prompt, resolving it as a cancel. */
  private dismissPrompt(): void {
    this.promptAbort?.abort();
    this.promptAbort = null;
  }

  /**
   * A rejected commit is not an error: the room moved under us and the next
   * snapshot carries the truth. Nothing to retry, nothing to tell the player.
   */
  private commit(next: Room): void {
    // Every transition returns the room unchanged rather than throwing when
    // it does not apply — a seat claimed by someone else while the name
    // prompt was open, say. commitRoom bumps the version on whatever it is
    // handed, so writing that no-op would win the race against a legitimate
    // claim or スタート another client has in flight and reject it.
    if (next === this.room) return;

    void commitRoom(next, this.room.version).catch((error) => {
      console.warn('room commit rejected', error);
    });
  }
}
