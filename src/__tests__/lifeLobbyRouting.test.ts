import type { HostedRoom, LifeState } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';
import { hostedRoom } from './support/fakeRoomBackend';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackend: { subscribe: vi.fn(), commit: vi.fn() } }));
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
const { claimSeat, createRoom, startMatch } = await import('@aoharu/life-core');

function fakeScene() {
  return {
    room: createRoom(),
    clientId: 'cid-a',
    generation: 1,
    leaving: false,
    offline: true,
    hosted: null as HostedRoom | null,
    opener: { seen: vi.fn() },
    render: vi.fn(),
    scene: { start: vi.fn() },
    onRoom: LifeLobbyScene.prototype['onRoom'],
  };
}

function playing(): HostedRoom {
  return hostedRoom(startMatch(claimSeat(createRoom(), 0, 'cid-b', 'ボブ')));
}

function finished(): HostedRoom {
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

  it('stays put when the match in the document has finished', () => {
    const scene = fakeScene();

    scene.onRoom(finished());

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.leaving).toBe(false);
    expect(scene.render).toHaveBeenCalled();
  });

  it('stays put in the lobby', () => {
    const scene = fakeScene();

    scene.onRoom(hostedRoom(createRoom()));

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.render).toHaveBeenCalled();
  });

  it('tells the table opener what it saw', () => {
    const scene = fakeScene();

    scene.onRoom(null);

    expect(scene.opener.seen).toHaveBeenCalledWith(null, 'cid-a');
  });

  it('ignores a snapshot once the scene is leaving', () => {
    const scene = fakeScene();
    scene.leaving = true;

    scene.onRoom(playing());

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.render).not.toHaveBeenCalled();
  });
});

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
    visible: true,
    setVisible(value: boolean) {
      this.visible = value;
      return this;
    },
  };
}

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
    visible: true,
    setVisible(value: boolean) {
      this.visible = value;
      return this;
    },
  };
}

function fakeRenderScene(room: HostedRoom, clientId = 'cid-a') {
  return {
    room,
    hosted: room,
    clientId,
    resetButton: { image: fakeImage(), label: fakeText() },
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
    const scene = fakeRenderScene(hostedRoom(claimSeat(createRoom(), 3, 'cid-b', 'ボブ')));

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
    const scene = fakeRenderScene(hostedRoom(createRoom()));
    scene.offline = true;

    scene.render();

    expect(scene.statusText.text).toBe('せつぞくできません');
    expect(scene.seatButtons.every((button) => !button.interactive)).toBe(true);
  });

  it('colours the seat you hold with its own player ink, not a shared accent', () => {
    const scene = fakeRenderScene(hostedRoom(claimSeat(createRoom(), 2, 'cid-a', 'ひろ')));

    scene.render();

    expect(scene.seatNames[2].color).toBe(PLAYER_TEXT_CSS[2]);
    expect(scene.seatStates[2].color).toBe(PLAYER_TEXT_CSS[2]);
  });
});

describe('リセット in the lobby', () => {
  it('is offered to the host and hidden from the other players', () => {
    const lobby = hostedRoom(claimSeat(createRoom(), 0, 'cid-a', 'あか'), {
      updatedAt: Date.now(),
    });
    const host = fakeRenderScene(lobby, 'cid-a');
    const guest = fakeRenderScene(lobby, 'cid-b');

    host.render();
    guest.render();

    expect([host.resetButton.image.visible, host.resetButton.image.interactive]).toEqual([
      true,
      true,
    ]);
    expect([guest.resetButton.image.visible, guest.resetButton.image.interactive]).toEqual([
      false,
      false,
    ]);
    expect(guest.resetButton.label.visible).toBe(false);
  });
});

describe('lobby controls follow the server rules', () => {
  const seated = () =>
    hostedRoom(claimSeat(createRoom(), 0, 'cid-a', 'あか'), { updatedAt: Date.now() });

  it('enables スタート for a member and not for someone outside the table', () => {
    const member = fakeRenderScene(seated(), 'cid-a');
    const outsider = fakeRenderScene(seated(), 'cid-z');

    member.render();
    outsider.render();

    expect(member.startButton.interactive).toBe(true);
    expect(outsider.startButton.interactive).toBe(false);
  });

  it('leaves every seat inert until the table exists', () => {
    const scene = { ...fakeRenderScene(hostedRoom(createRoom())), hosted: null };

    scene.render();

    expect(scene.seatButtons.map((seat) => seat.interactive)).toEqual([false, false, false, false]);
  });
});
