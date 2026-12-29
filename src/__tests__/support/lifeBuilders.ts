import type { Job, LifeState, Player, Room } from '@aoharu/life-core';
import { jobById, START_STATS } from '@aoharu/life-core';
import { vi } from 'vitest';
import { SideButton } from '../../ui/life/controls/turnControls';
import { FakeSprite } from './fakeFxScene';

export function player(name: string): Player {
  return {
    id: name,
    name,
    position: 0,
    stats: START_STATS,
    goal: false,
    job: null,
    graduated: null,
    partner: 'none',
    partnerName: null,
    children: 0,
    cards: [],
    rollDelta: 0,
    forcedRoll: null,
    shield: false,
  };
}

export function room(seated: [number, string][]): Room {
  const seats: (string | null)[] = [null, null, null, null];
  for (const [seat, clientId] of seated) seats[seat] = clientId;

  return {
    phase: 'playing',
    seats,
    names: [null, null, null, null],
    owners: seated.map(([, clientId]) => clientId),
    state: null,
    version: 1,
  };
}

export function stateOf(...players: Player[]): LifeState {
  return { players, turn: 0, last: null, finished: false, stage: 0, seq: 0, turnCount: 0 };
}

export function fakeButton() {
  return {
    interactive: false,
    cursor: false,
    setInteractive(config?: { useHandCursor: boolean }) {
      this.interactive = true;
      this.cursor = config?.useHandCursor ?? false;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  };
}

export function fakeText() {
  return {
    text: '',
    color: '',
    visible: false,
    setText(value: string) {
      this.text = value;
      return this;
    },
    setColor(color: string) {
      this.color = color;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setFontSize(_size: number) {
      return this;
    },
  };
}

export function fakePawn() {
  return {
    texture: '',
    visible: false,
    setTexture(key: string) {
      this.texture = key;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

export function fakeOverlayParts() {
  const ui = new FakeSprite().setVisible(false);
  const dim = Object.assign(new FakeSprite(), fakeButton());
  return { ui, dim, inner: new FakeSprite() };
}

function fakeShowable() {
  return {
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

function fakeMovable() {
  return {
    ...fakeShowable(),
    y: 0,
    setY(y: number) {
      this.y = y;
      return this;
    },
  };
}

function fakeSpinner() {
  return {
    ...fakeShowable(),
    angle: 0,
    setAngle(angle: number) {
      this.angle = angle;
      return this;
    },
  };
}

function fakeIcon() {
  return {
    ...fakeShowable(),
    texture: '',
    tint: 0,
    setTexture(key: string) {
      this.texture = key;
      return this;
    },
    setTint(tint: number) {
      this.tint = tint;
      return this;
    },
  };
}

export function fakeEventParts() {
  return {
    owner: fakeText(),
    icon: fakeIcon(),
    band: fakeIcon(),
    label: fakeText(),
    line: fakeText(),
    stressNote: fakeMovable(),
    statCells: Array.from({ length: 6 }, () => ({ value: fakeText(), delta: fakeText() })),
    others: fakeText(),
    next: {
      ...fakeButton(),
      visible: false,
      setVisible(visible: boolean) {
        this.visible = visible;
        return this;
      },
    },
    nextLabel: fakeText(),
    spinner: fakeSpinner(),
    star: { explode: vi.fn() },
    puff: { explode: vi.fn() },
    frame: new FakeSprite(),
    halo: fakeHalo(),
  };
}

function fakeHalo() {
  return {
    color: null as number | null,
    show(color: number) {
      this.color = color;
    },
    hide() {
      this.color = null;
    },
  };
}

export function fakeRowText() {
  return {
    text: '',
    color: '',
    visible: false,
    alpha: 1,
    fontSize: 20,
    get width(): number {
      return (this.text.length * this.fontSize) / 2;
    },
    setText(value: string) {
      this.text = value;
      return this;
    },
    setColor(color: string) {
      this.color = color;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setAlpha(alpha: number) {
      this.alpha = alpha;
      return this;
    },
    setFontSize(size: number) {
      this.fontSize = size;
      return this;
    },
  };
}

export function fakeMedal() {
  return {
    tint: 0,
    alpha: 1,
    visible: false,
    setTint(tint: number) {
      this.tint = tint;
      return this;
    },
    setAlpha(alpha: number) {
      this.alpha = alpha;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

export function fakeSkipDim() {
  return Object.assign(new FakeSprite(), fakeButton(), {
    handler: null as null | (() => void),
    once(_event: string, handler: () => void) {
      this.handler = handler;
      return this;
    },
    off(_event: string) {
      this.handler = null;
      return this;
    },
  });
}

export function fakeSideButton() {
  const button = Object.assign(new FakeSprite(), fakeButton());
  const label = Object.assign(new FakeSprite(), fakeRowText());
  const look = (live: boolean) => ({ texture: live ? 'live' : 'dead', ink: live ? 'ink' : 'mute' });
  return { button, side: new SideButton({ button, label }, look) };
}

export function knownJob(id: string): Job {
  const job = jobById(id);
  if (job === null) throw new Error(`no job with id ${id}`);
  return job;
}
