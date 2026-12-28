import type { HostedRoom, LifeState } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';
import { hostedRoom } from './support/fakeRoomBackend';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackendFor: vi.fn() }));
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

const { RoomController } = await import('../ui/life/roomController');
const { RoomView } = await import('../ui/life/roomView');
const { claimSeat, createRoom, startMatch } = await import('@aoharu/life-core');

function fakeLobby() {
  const hooks = { commit: vi.fn(), render: vi.fn(), openBoard: vi.fn() };
  const lobby = new RoomController(hooks);
  lobby.identify('cid-a');
  return { lobby, ...hooks };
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
    const { lobby, openBoard } = fakeLobby();

    lobby.onRoom(playing());

    expect(openBoard).toHaveBeenCalled();
    expect(lobby.leaving).toBe(true);
  });

  it('stays put when the match in the document has finished', () => {
    const { lobby, openBoard, render } = fakeLobby();

    lobby.onRoom(finished());

    expect(openBoard).not.toHaveBeenCalled();
    expect(lobby.leaving).toBe(false);
    expect(render).toHaveBeenCalled();
  });

  it('stays put in the lobby', () => {
    const { lobby, openBoard, render } = fakeLobby();

    lobby.onRoom(hostedRoom(createRoom()));

    expect(openBoard).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalled();
  });

  it('notes that the room is gone when no document has its code', () => {
    const { lobby, openBoard } = fakeLobby();

    lobby.onRoom(null);

    expect(lobby.snapshot().missing).toBe(true);
    expect(openBoard).not.toHaveBeenCalled();
  });

  it('goes offline on a session error and back online with the next snapshot', () => {
    const { lobby, render } = fakeLobby();

    lobby.onError();
    const offline = lobby.snapshot().offline;
    lobby.onRoom(hostedRoom(createRoom()));

    expect([offline, lobby.snapshot().offline]).toEqual([true, false]);
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('ignores a snapshot once the scene is leaving', () => {
    const { lobby, openBoard, render } = fakeLobby();
    lobby.leave();

    lobby.onRoom(playing());

    expect(openBoard).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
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

function fakeRenderScene(room: HostedRoom | null, clientId = 'cid-a') {
  const parts = {
    resetButton: { image: fakeImage(), label: fakeText() },
    seatButtons: [fakeImage(), fakeImage(), fakeImage(), fakeImage()],
    seatNames: [fakeText(), fakeText(), fakeText(), fakeText()],
    seatStates: [fakeText(), fakeText(), fakeText(), fakeText()],
    startButton: fakeImage(),
    startLabel: fakeText(),
    statusText: fakeText(),
    countText: fakeText(),
  };
  const view = new RoomView(parts, {
    seat: (mine) => (mine ? 'seat-mine' : 'seat-idle'),
    start: (live) => (live ? 'start-live' : 'start-off'),
  });
  const state = {
    room: room ?? createRoom(),
    hosted: room,
    clientId,
    offline: false,
    missing: false,
    resyncing: false,
  };
  return { ...parts, state, render: () => view.render(state, Date.now()) };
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

  it('says the room is gone when no room has that code', () => {
    const scene = fakeRenderScene(null);
    scene.state.missing = true;

    scene.render();

    expect(scene.statusText.text).toBe('へやがみつかりません');
  });

  it('still says when it is offline', () => {
    const scene = fakeRenderScene(hostedRoom(createRoom()));
    scene.state.offline = true;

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

  it('keeps スタート and リセット off for the host while offline', () => {
    const scene = fakeRenderScene(seated(), 'cid-a');
    scene.state.offline = true;

    scene.render();

    expect(scene.startButton.interactive).toBe(false);
    expect(scene.resetButton.image.visible).toBe(false);
  });

  it('names how many will play on スタート', () => {
    const duo = fakeRenderScene(
      hostedRoom(claimSeat(claimSeat(createRoom(), 0, 'cid-a', 'あか'), 2, 'cid-b', 'あお')),
    );
    const empty = fakeRenderScene(hostedRoom(createRoom()));

    duo.render();
    empty.render();

    expect(duo.startLabel.text).toBe('2にんで スタート');
    expect(empty.startLabel.text).toBe('スタート');
  });

  it('says how many are in and how many more can join', () => {
    const solo = fakeRenderScene(seated());
    let full = createRoom();
    for (const seat of [0, 1, 2, 3]) full = claimSeat(full, seat, `cid-${seat}`, `p${seat}`);
    const packed = fakeRenderScene(hostedRoom(full));

    solo.render();
    packed.render();

    expect(solo.countText.text).toBe('1/4にん · あと 3にん はいれます');
    expect(packed.countText.text).toBe('4/4にん · まんいん');
  });

  it('leaves every seat inert until the table exists', () => {
    const scene = fakeRenderScene(null);

    scene.render();

    expect(scene.seatButtons.map((seat) => seat.interactive)).toEqual([false, false, false, false]);
  });
});

describe('RoomController while the room is read again', () => {
  it('shows the resync until the next room arrives', () => {
    const { lobby, render } = fakeLobby();
    lobby.onRoom(hostedRoom(createRoom()));

    lobby.onResync();
    expect(lobby.snapshot().resyncing).toBe(true);
    expect(render).toHaveBeenCalled();

    lobby.onRoom(hostedRoom(createRoom()));
    expect(lobby.snapshot().resyncing).toBe(false);
  });
});

describe('RoomController.leave on へやをでる', () => {
  it('gives up the seat so the room can empty', () => {
    const { lobby, commit } = fakeLobby();
    const room = hostedRoom(claimSeat(createRoom(), 0, 'cid-a', 'あお'), { version: 4 });
    lobby.onRoom(room);

    lobby.leave();

    expect(commit).toHaveBeenCalledWith({ type: 'leave' }, 4);
  });

  it('leaves a room it is a member of without a seat', () => {
    const { lobby, commit } = fakeLobby();
    lobby.onRoom(hostedRoom(createRoom(), { members: ['cid-a'] }));

    lobby.leave();

    expect(commit).toHaveBeenCalledWith({ type: 'leave' }, 0);
  });

  it('sends nothing for a room it never joined, or one that is gone', () => {
    const stranger = fakeLobby();
    stranger.lobby.onRoom(hostedRoom(claimSeat(createRoom(), 0, 'cid-b', 'ボブ')));
    const missing = fakeLobby();
    missing.lobby.onRoom(null);

    stranger.lobby.leave();
    missing.lobby.leave();

    expect([stranger.commit, missing.commit].map((c) => c.mock.calls.length)).toEqual([0, 0]);
  });
});
