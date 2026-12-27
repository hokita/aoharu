import { describe, expect, it } from 'vitest';
import { besideText } from '../ui/life/badgeStrip';
import { type Badge, familyBadges } from '../ui/life/badges';
import { paintStatusRow, statusRows } from '../ui/life/panels/status';
import { fakePawn, fakeText, player, room, stateOf } from './support/lifeBuilders';

const seated = room([
  [0, 'cid-a'],
  [2, 'cid-c'],
]);

describe('statusRows', () => {
  it('has one row per player', () => {
    expect(statusRows(stateOf(player('ひろ'), player('さくら')), seated, 0)).toHaveLength(2);
  });

  it('lists all six stats, three to a line, in STAT_KEYS order', () => {
    const [row] = statusRows(stateOf(player('ひろ')), seated, 0);

    expect(row.lines).toEqual(['お金 100  賢さ 0  美容 0', '芸術 0  運動 0  ストレス 0']);
  });

  it('marks whose turn it is and which row is yours', () => {
    const rows = statusRows(stateOf(player('ひろ'), player('さくら')), seated, 1);

    expect(rows.map((row) => row.name)).toEqual(['▶ ひろ', 'さくら（あなた）']);
  });

  it('marks nobody as あなた for a spectator', () => {
    const rows = statusRows(stateOf(player('ひろ'), player('さくら')), seated, null);

    expect(rows.map((row) => row.name)).toEqual(['▶ ひろ', 'さくら']);
  });

  it('draws the family badges beside the name, not inside it', () => {
    const married = { ...player('さくら'), partner: 'married' as const, children: 2 };
    const dating = { ...player('ひろ'), partner: 'dating' as const };

    const rows = statusRows(stateOf(dating, married), seated, 1);

    expect(rows.map((row) => row.name)).toEqual(['▶ ひろ', 'さくら（あなた）']);
    expect(rows.map((row) => row.badges)).toEqual([
      familyBadges('dating', 0),
      familyBadges('married', 2),
    ]);
  });

  it('uses the seat each player claimed', () => {
    const rows = statusRows(stateOf(player('ひろ'), player('さくら')), seated, 0);

    expect(rows.map((row) => row.seat)).toEqual([0, 2]);
  });

  it('labels the job, or leaves it blank', () => {
    const doctor = { ...player('ひろ'), job: 'doctor' };

    const rows = statusRows(stateOf(doctor, player('さくら')), seated, 0);

    expect(rows.map((row) => row.job)).toEqual(['医者', '']);
  });
});

const NAME_WIDTH = 90;
const STRIP_WIDTH = 40;

function fakeBadges() {
  return {
    shown: [] as Badge[],
    x: 0,
    visible: false,
    show(badges: Badge[]) {
      this.shown = badges;
      return badges.length === 0 ? 0 : STRIP_WIDTH;
    },
    setX(x: number) {
      this.x = x;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

function rowObjects() {
  const name = Object.assign(fakeText(), {
    x: 0,
    width: NAME_WIDTH,
    setX(x: number) {
      this.x = x;
      return this;
    },
  });
  return {
    pawn: fakePawn(),
    name,
    job: fakeText(),
    lines: [fakeText(), fakeText()],
    badges: fakeBadges(),
  };
}

const married = { ...player('さくら'), partner: 'married' as const, children: 2 };

describe('paintStatusRow', () => {
  it('fills a row in the colour and pawn of its seat', () => {
    const objects = rowObjects();
    const [view] = statusRows(stateOf(player('ひろ'), player('さくら')), seated, 0).slice(1);

    paintStatusRow(objects, view);

    expect(objects.name).toMatchObject({ text: 'さくら', color: '#006edd', visible: true });
    expect(objects.pawn).toMatchObject({ texture: 'life-pawn-2', visible: true });
    expect(objects.lines.map((line) => line.visible)).toEqual([true, true]);
  });

  it('sets the family badges right after the name, the pair centred', () => {
    const objects = rowObjects();
    const [view] = statusRows(stateOf(married), seated, null);

    paintStatusRow(objects, view);

    const { textX, stripX } = besideText(NAME_WIDTH, STRIP_WIDTH);
    expect(objects.badges).toMatchObject({ shown: view.badges, x: stripX, visible: true });
    expect(objects.name.x).toBe(textX);
  });

  it('centres a name with no badges on its own', () => {
    const objects = rowObjects();
    paintStatusRow(objects, statusRows(stateOf(married), seated, null)[0]);

    paintStatusRow(objects, statusRows(stateOf(player('ひろ')), seated, null)[0]);

    expect([objects.name.x, objects.badges.visible]).toEqual([0, false]);
  });

  it('blanks and hides a row with no player', () => {
    const objects = rowObjects();
    paintStatusRow(objects, statusRows(stateOf(player('ひろ')), seated, 0)[0]);

    paintStatusRow(objects, undefined);

    expect(objects.name).toMatchObject({ text: '', visible: false });
    expect(objects.pawn.visible).toBe(false);
    expect(objects.badges.visible).toBe(false);
    expect(objects.job).toMatchObject({ text: '', visible: false });
    expect(objects.lines.map((line) => [line.text, line.visible])).toEqual([
      ['', false],
      ['', false],
    ]);
  });
});
