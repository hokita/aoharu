import type { LifeState } from '@aoharu/life-core';
import { START_STATS } from '@aoharu/life-core';
import { vi } from 'vitest';
import { Tumble } from '../../ui/life/controls/tumble';
import { TableButtons } from '../../ui/life/table/tableButtons';
import { fakeSpin } from './fakeTable';
import { fakeSideButton, player, room, stateOf } from './lifeBuilders';

export function fakeControlsScene(
  options: { clientId?: string; stress?: number; turn?: number; covered?: boolean } = {},
) {
  const closed = () => ({ panel: { visible: false } });
  const rester = { ...player('ひろ'), stats: { ...START_STATS, stress: options.stress ?? 90 } };
  const state: LifeState = {
    ...stateOf({ ...rester, cards: ['boots'] }, player('さくら')),
    turn: options.turn ?? 0,
  };
  const cards = fakeSideButton();
  const rest = fakeSideButton();
  const die = {
    show: vi.fn(),
    hide: vi.fn(),
    startTumble: vi.fn(),
    stopTumble: vi.fn(),
    throw: vi.fn(),
  };
  const fake = {
    room: {
      ...room([
        [0, 'cid-a'],
        [1, 'cid-b'],
      ]),
      state,
    },
    clientId: options.clientId ?? 'cid-a',
    state,
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    rendered: true,
    leaving: false,
    stalled: false,
    resyncing: false,
    event: closed(),
    result: closed(),
    status: { panel: { visible: options.covered ?? false } },
    job: closed(),
    exam: closed(),
    hand: closed(),
    pause: closed(),
    die,
    tumble: new Tumble(die, { now: 0 }),
    cards: cards.side,
    cardsButton: cards.button,
    rest: rest.side,
    restButton: rest.button,
    spin: fakeSpin(),
  };
  return Object.assign(fake, { buttons: new TableButtons(fake, fake) });
}
