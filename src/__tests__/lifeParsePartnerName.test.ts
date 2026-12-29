import { describe, expect, it } from 'vitest';
import { lastLike, liveState, parsedRoom, playing, renders } from './support/roomFixtures';

const MALFORMED: unknown[] = ['', 'Mizuki', '美月', 'あいうえおかき', 42, {}];

function withPlayer(patch: object): Record<string, unknown> {
  const room = playing([0, 'cid-a']);
  const state = liveState(room);
  return { ...room, state: { ...state, players: [{ ...state.players[0], ...patch }] } };
}

function withLog(patch: object): Record<string, unknown> {
  const room = playing([0, 'cid-a']);
  return { ...room, state: { ...liveState(room), last: lastLike({ step: 2, ...patch }) } };
}

describe('parseRoom and a player partner name', () => {
  it.each([[undefined], [null], ['みずき']])('accepts a partnerName of %p', (partnerName) => {
    expect(renders(withPlayer({ partnerName }))).toBe(true);
  });

  it.each(MALFORMED)('rejects a partnerName of %j', (partnerName) => {
    expect(renders(withPlayer({ partnerName }))).toBe(false);
  });

  it('keeps the stored name', () => {
    const room = parsedRoom(withPlayer({ partner: 'dating', partnerName: 'みずき' }));
    expect(room.state?.players[0].partnerName).toBe('みずき');
  });
});

describe('parseRoom and a logged partner name', () => {
  it.each([[undefined], ['みずき']])('accepts a log partnerName of %p', (partnerName) => {
    expect(renders(withLog({ partnerName }))).toBe(true);
  });

  it.each([...MALFORMED, null])('rejects a log partnerName of %j', (partnerName) => {
    expect(renders(withLog({ partnerName }))).toBe(false);
  });
});
