import { describe, expect, it } from 'vitest';
import { WIDTH } from '../gameConfig';
import { type Badge, familyBadges } from '../ui/life/badges';
import { fitStatusName, paintStatusRow, statusRows } from '../ui/life/panels/status';
import { TYPE } from '../ui/typeScale';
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

  it('draws the family badges apart from the name, naming the partner', () => {
    const married = { ...player('さくら'), partner: 'married' as const, children: 2 };
    const dating = { ...player('ひろ'), partner: 'dating' as const, partnerName: 'なぎさ' };

    const rows = statusRows(stateOf(dating, married), seated, 1);

    expect(rows.map((row) => row.name)).toEqual(['▶ ひろ', 'さくら（あなた）']);
    expect(rows.map((row) => row.badges)).toEqual([
      familyBadges('dating', 0, 'なぎさ'),
      familyBadges('married', 2, null),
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
    job: Object.assign(fakeText(), {
      y: 0,
      setY(y: number) {
        this.y = y;
        return this;
      },
    }),
    lines: [fakeText(), fakeText()],
    badges: fakeBadges(),
    slots: { family: FAMILY_Y, job: JOB_Y },
  };
}

const FAMILY_Y = 294;
const JOB_Y = 316;

const married = { ...player('さくら'), partner: 'married' as const, children: 2 };

describe('fitStatusName', () => {
  const LONGEST = 'Ｗ'.repeat(10);
  const fullWidth = (text: string, size: number) => text.length * size;

  it('keeps a name that fits at the label size', () => {
    expect(fitStatusName({ lead: '', player: 'ひろ', tail: '' }, fullWidth, 200)).toEqual({
      text: 'ひろ',
      size: TYPE.label,
    });
  });

  it('drops to the body size before cutting anything', () => {
    const name = { lead: '', player: LONGEST, tail: '' };

    expect(fitStatusName(name, fullWidth, 160)).toEqual({ text: LONGEST, size: TYPE.body });
  });

  it('cuts the player name with an ellipsis, keeping the turn marker and あなた', () => {
    const name = { lead: '▶ ', player: LONGEST, tail: '（あなた）' };

    const fitted = fitStatusName(name, fullWidth, 200);

    expect(fitted.size).toBe(TYPE.body);
    expect(fitted.text.startsWith('▶ Ｗ')).toBe(true);
    expect(fitted.text.endsWith('…（あなた）')).toBe(true);
    expect(fullWidth(fitted.text, fitted.size)).toBeLessThanOrEqual(200);
  });
});

describe('paintStatusRow', () => {
  it('fills a row in the colour and pawn of its seat', () => {
    const objects = rowObjects();
    const [view] = statusRows(stateOf(player('ひろ'), player('さくら')), seated, 0).slice(1);

    paintStatusRow(objects, view);

    expect(objects.name).toMatchObject({ text: 'さくら', color: '#006edd', visible: true });
    expect(objects.pawn).toMatchObject({ texture: 'life-pawn-2', visible: true });
    expect(objects.lines.map((line) => line.visible)).toEqual([true, true]);
  });

  it('starts the family badges at the left edge of the name', () => {
    const objects = rowObjects();
    objects.name.x = 72;
    const [view] = statusRows(stateOf(married), seated, null);

    paintStatusRow(objects, view);

    expect(objects.badges).toMatchObject({ shown: view.badges, x: 72, visible: true });
  });

  it('gives a long name the whole line even when the player has a family', () => {
    const objects = rowObjects();
    let fontSize: number = TYPE.label;
    const name = Object.assign(fakeText(), {
      x: 72,
      width: 0,
      setFontSize(size: number) {
        fontSize = size;
        return this;
      },
    });
    Object.defineProperty(name, 'width', { get: () => name.text.length * fontSize });
    const longest = { ...married, name: 'Ｗ'.repeat(12) };
    const [view] = statusRows(stateOf(longest), seated, 0);

    paintStatusRow({ ...objects, name }, view);

    expect(name.text).toBe(`▶ ${'Ｗ'.repeat(12)}（あなた）`);
    expect(name.width).toBeLessThanOrEqual(WIDTH - 24 - 72);
  });

  it('draws the job on its own line under the family line', () => {
    const objects = rowObjects();

    paintStatusRow(objects, statusRows(stateOf({ ...married, job: 'doctor' }), seated, null)[0]);

    expect(objects.job).toMatchObject({ text: '医者', y: JOB_Y, visible: true });
  });

  it('moves the job up into the family line when there is no family to draw', () => {
    const objects = rowObjects();
    paintStatusRow(objects, statusRows(stateOf({ ...married, job: 'doctor' }), seated, null)[0]);

    paintStatusRow(
      objects,
      statusRows(stateOf({ ...player('ひろ'), job: 'doctor' }), seated, null)[0],
    );

    expect(objects.job).toMatchObject({ text: '医者', y: FAMILY_Y, visible: true });
  });

  it('hides the badges of a name that has none', () => {
    const objects = rowObjects();
    paintStatusRow(objects, statusRows(stateOf(married), seated, null)[0]);

    paintStatusRow(objects, statusRows(stateOf(player('ひろ')), seated, null)[0]);

    expect(objects.badges.visible).toBe(false);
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
