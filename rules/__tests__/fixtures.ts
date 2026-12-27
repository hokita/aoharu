const SEAT_COUNT = 4;

export const emptyRoom = {
  phase: 'lobby',
  seats: Array.from({ length: SEAT_COUNT }, () => null),
  names: Array.from({ length: SEAT_COUNT }, () => null),
  owners: [],
  state: null,
  version: 1,
};

export const playingRoom = {
  phase: 'playing',
  seats: ['client-a', 'client-b', null, null],
  names: ['あお', 'はる', null, null],
  owners: ['client-a', 'client-b'],
  state: {
    players: [
      { position: 0, money: 0 },
      { position: 0, money: 0 },
    ],
    turn: 0,
    stage: 0,
    last: null,
    finished: false,
  },
  version: 2,
};

export const validSuggestion = {
  text: 'テストで満点',
  stage: '高校1年',
  tier: 'great',
  name: 'あお',
};
