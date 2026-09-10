import { describe, expect, it, vi } from 'vitest';

import type { Room } from '../core/life/room';
import type { LifeState } from '../core/life/state';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';

// Which snapshot pulls the lobby onto the board is glue, not rules: the
// predicate lives in room.ts and is tested there. What is worth exercising
// here is that onRoom obeys it — call the prototype method against a stand-in.
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
vi.mock('../ui/fontReady', () => ({
  ensureGlyphs: () => Promise.resolve(),
  repaintText: (target: { setText: (value: string) => void }, value: string) =>
    target.setText(value),
}));
vi.mock('../ui/lifeChrome', () => ({
  BUTTON_LABEL_CSS: { primary: '#000', disabled: '#666' },
  buttonTexture: () => 'button-texture',
  DAY_INK_CSS: '#22406b',
  DIM_INK_CSS: '#62718a',
}));
vi.mock('../ui/lifeTextures', () => ({
  ensureRoundedRect: (_scene: unknown, key: string) => key,
  PAWN_TEXTURES: ['p0', 'p1', 'p2', 'p3'],
}));

const { LifeLobbyScene } = await import('../scenes/LifeLobbyScene');
const { claimSeat, createRoom, startMatch } = await import('../core/life/room');

/** A stand-in for the parts of LifeLobbyScene that onRoom touches. */
function fakeScene() {
  return {
    room: createRoom(),
    clientId: 'cid-a',
    generation: 1,
    leaving: false,
    offline: true,
    render: vi.fn(),
    scene: { start: vi.fn() },
    onRoom: LifeLobbyScene.prototype['onRoom'],
  };
}

/** A match under way, opened from a single claimed seat. */
function playing(): Room {
  return startMatch(claimSeat(createRoom(), 0, 'cid-b', 'ボブ'));
}

/** That match once everyone has reached the goal, still in the document. */
function finished(): Room {
  const room = playing();
  return { ...room, state: { ...(room.state as LifeState), finished: true } };
}

describe('the lobby following the room', () => {
  it('opens the board while a match is being played', () => {
    const scene = fakeScene();

    scene.onRoom(playing());

    expect(scene.scene.start).toHaveBeenCalledWith('Life');
    expect(scene.leaving).toBe(true);
  });

  // A finished match sits in the document until someone presses リセット.
  // Following it would make the seat rows unreachable for everyone: every
  // visit to 人生ゲーム lands on somebody else's result panel instead of the
  // lobby, with no way to pick a player.
  it('stays put when the match in the document has finished', () => {
    const scene = fakeScene();

    scene.onRoom(finished());

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.leaving).toBe(false);
    // The seat rows and リセット are drawn by render, and they are the whole
    // point of staying: without this the lobby would sit on stale rows.
    expect(scene.render).toHaveBeenCalled();
  });

  it('stays put in the lobby', () => {
    const scene = fakeScene();

    scene.onRoom(createRoom());

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.render).toHaveBeenCalled();
  });

  // A snapshot landing in the frame after スタート already queued the board.
  it('ignores a snapshot once the scene is leaving', () => {
    const scene = fakeScene();
    scene.leaving = true;

    scene.onRoom(playing());

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.render).not.toHaveBeenCalled();
  });
});

/** A Phaser text stand-in: only the string and the colour are asserted on. */
function fakeText() {
  return {
    text: '',
    color: '',
    setText(value: string) {
      this.text = value;
      return this;
    },
    setColor(value: string) {
      this.color = value;
      return this;
    },
  };
}

/** A Phaser image stand-in that records whether input is live. */
function fakeImage() {
  return {
    interactive: false,
    setTexture() {
      return this;
    },
    setInteractive() {
      this.interactive = true;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  };
}

/** A stand-in for the parts of LifeLobbyScene that render touches. */
function fakeRenderScene(room: Room) {
  return {
    room,
    clientId: 'cid-a',
    offline: false,
    seatButtons: [fakeImage(), fakeImage(), fakeImage(), fakeImage()],
    seatNames: [fakeText(), fakeText(), fakeText(), fakeText()],
    seatStates: [fakeText(), fakeText(), fakeText(), fakeText()],
    startButton: fakeImage(),
    startLabel: fakeText(),
    statusText: fakeText(),
    seatTexture: LifeLobbyScene.prototype['seatTexture'],
    render: LifeLobbyScene.prototype['render'],
  };
}

describe('the lobby with a finished match still in the document', () => {
  // claimSeat and releaseSeat both require a lobby, so a live-looking seat row
  // would open the name prompt, take a name, and commit nothing. Staying on
  // the lobby is only an improvement if the rows tell the truth about it.
  it('leaves every seat row inert', () => {
    const scene = fakeRenderScene(finished());

    scene.render();

    expect(scene.seatButtons.map((button) => button.interactive)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('says what has to happen instead', () => {
    const scene = fakeRenderScene(finished());

    scene.render();

    expect(scene.statusText.text).toContain('リセット');
  });

  it('leaves the free rows tappable in a plain lobby', () => {
    const scene = fakeRenderScene(claimSeat(createRoom(), 3, 'cid-b', 'ボブ'));

    scene.render();

    expect(scene.seatButtons.map((button) => button.interactive)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(scene.statusText.text).toBe('');
  });

  it('still says when it is offline', () => {
    const scene = fakeRenderScene(createRoom());
    scene.offline = true;

    scene.render();

    expect(scene.statusText.text).toBe('せつぞくできません');
    expect(scene.seatButtons.every((button) => !button.interactive)).toBe(true);
  });

  // Codex FIX 3: the seat you hold used to be coloured with the shared
  // accent (#ffb347) for both its name and its あなた state — low contrast
  // against the seat's own pale fill (see seatTexture), and indistinguishable
  // from every other seat's ink besides. PLAYER_TEXT_CSS exists precisely for
  // ink on a pale surface; each seat gets its own entry.
  it('colours the seat you hold with its own player ink, not a shared accent', () => {
    const scene = fakeRenderScene(claimSeat(createRoom(), 2, 'cid-a', 'ひろ'));

    scene.render();

    expect(scene.seatNames[2].color).toBe(PLAYER_TEXT_CSS[2]);
    expect(scene.seatStates[2].color).toBe(PLAYER_TEXT_CSS[2]);
  });
});
