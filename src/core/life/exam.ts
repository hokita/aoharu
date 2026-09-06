// The exam that opens 大学, and the strings it draws.
//
// 大学 is a stage, not a square: every player throws for it once at the head
// of the board, and passing sets the degree that 就職 gates three careers on.
// Failing sets no degree and sends the player down 浪人 instead — the same
// 24 squares, drawn from the pools at the bottom of this file. Both outcomes
// of one throw, so both live here.
// Data-and-arithmetic only, like jobs.ts — nothing here imports board.ts at
// runtime, so the module tree stays a tree: the type-only import below costs
// nothing at runtime, exactly as jobs.ts's does.

import type { LifeEvent, Tier } from './board';

/** Index into STAGES of the stage the exam opens: 大学. */
export const UNIVERSITY_STAGE = 3;

/**
 * The die's faces, as this module needs them for its clamp.
 *
 * A local copy of state.ts's ROULETTE_MAX rather than an import: state.ts
 * imports *this* module for the rule, so importing back would make the pair
 * a cycle. `exam.test.ts` asserts the two agree — the same arrangement
 * UNIVERSITY_STAGE has with JOB_STAGE.
 */
export const EXAM_FACES = 6;

/** The exam modal's title. */
export const EXAM_TITLE = 'だいがくじゅけん';
/** Its one button. The throw itself reuses the board's die. */
export const EXAM_THROW_LABEL = 'じゅけんする';
/**
 * After a player's name in the turn banner while their exam is pending.
 * Two lines on purpose, exactly as CHOOSING_SUFFIX is: name + suffix on one
 * runs past the メニューへ and リセット buttons flanking the banner.
 */
export const EXAM_SUFFIX = 'が\nじゅけんしています';
export const PASSED_TEXT = '合格！';
export const FAILED_TEXT = '不合格…';

/**
 * How far 賢さ moves the bar: one face per this much.
 *
 * Calibrated against this economy rather than a stat that tops out near 70 —
 * 高校3年 alone deals 賢さ +300 on its best square, and 医者 demands 賢さ 350.
 * At 200 the exam is automatic, comfortably under the hardest career it
 * unlocks: the degree is a gate, not a second trophy.
 */
const SMART_PER_FACE = 40;

/**
 * The face the die must show or beat, 1..EXAM_FACES.
 *
 * Total over whatever `smart` is: the value comes off a network document, so
 * a non-finite one answers with the hardest bar rather than propagating NaN
 * into a comparison that would silently read as a failed exam anyway — but
 * unreadably, and after `examBarText` had already drawn "NaNいじょう".
 */
export function examRequiredRoll(smart: number): number {
  if (!Number.isFinite(smart)) return EXAM_FACES;

  const eased = EXAM_FACES - Math.floor(smart / SMART_PER_FACE);
  return Math.min(EXAM_FACES, Math.max(1, eased));
}

/** Whether that face was cleared. The reducer holds this gate. */
export function examPasses(smart: number, roll: number): boolean {
  return roll >= examRequiredRoll(smart);
}

/**
 * The bar, worded once for both places that draw it.
 *
 * The modal reaches it through `examBarText` from live 賢さ; the result
 * splash passes the log's stored `required` straight in — which is why the
 * log carries that field at all, since 賢さ can move before another client
 * renders the beat.
 */
export function examBarLine(required: number): string {
  return `${required}いじょうで合格`;
}

/**
 * What the die showed, for the result splash.
 *
 * Every client but the examinee's own skips the modal, so the verdict alone
 * would say nothing about why it went that way — a watcher sees 合格！ with
 * no idea what had to be cleared, or what was thrown.
 */
export function examRollText(roll: number): string {
  return `${roll}がでた`;
}

/** The bar as the modal prints it, above the button. */
export function examBarText(smart: number): string {
  return examBarLine(examRequiredRoll(smart));
}

/**
 * The year a failed 大学受験 buys instead: 予備校, 模試, and the retake.
 *
 * Structured as a job's pools are, and substituted the same way — the
 * reducer draws from these rather than 大学's for a player whose `graduated`
 * came back false. Kept here rather than in board.ts because it is the
 * exam's other outcome, not a sixth stage: it has no board of its own, and
 * walks 大学's.
 *
 * Balanced deliberately under 大学 at both ends and over 高校3年: the lost
 * year sets a player back without stranding them on a board the rest of the
 * game has outgrown. `exam.test.ts` holds that band.
 */
export const RONIN_EVENTS: Record<Tier, LifeEvent[]> = {
  great: [
    { label: '予備校で全国1位', effects: { smart: 400, stress: -70 } },
    { label: '独学で才能がひらく', effects: { smart: 350, art: 100 } },
    { label: 'バイト先で頼られる', effects: { money: 350, beauty: 100 } },
    { label: '模試でA判定がつづく', effects: { smart: 380, stress: -50 } },
    { label: '同じ夢の仲間ができる', effects: { beauty: 250, stress: -200 } },
    { label: '好きなことに打ちこむ', effects: { art: 300, sport: 150 } },
  ],
  good: [
    { label: '自習室が居心地いい', effects: { smart: 80, stress: -10 } },
    { label: '過去問がすらすら解ける', effects: { smart: 90, stress: 10 } },
    { label: '夜のジョギングが日課', effects: { sport: 70, stress: -20 } },
    { label: 'バイトでかせぐ', effects: { money: 85, stress: 10 } },
    { label: '好きな小説に出会う', effects: { art: 80, stress: -15 } },
    { label: '生活リズムがととのう', effects: { beauty: 60, sport: 30 } },
  ],
  bad: [
    { label: '同級生の合格をきく', effects: { stress: 110 } },
    { label: '模試の判定が下がる', effects: { smart: -80, stress: 40 } },
    { label: '参考書を買いこむ', effects: { money: -130 } },
    { label: '外に出ない日がつづく', effects: { sport: -90, beauty: -40 } },
    { label: '親に気をつかわれる', effects: { beauty: -30, stress: 90 } },
    { label: '勉強に身が入らない', effects: { smart: -70, stress: 50 } },
  ],
  terrible: [
    { label: '二浪がきまる', effects: { smart: -250, money: -150, stress: 70 } },
    { label: '受験料をむだにする', effects: { money: -300, stress: 150 } },
    { label: '予備校をやめる', effects: { smart: -300, money: -100, stress: 60 } },
    { label: '体調をくずして寝こむ', effects: { sport: -250, smart: -100, stress: 110 } },
    { label: '親と大げんかする', effects: { beauty: -200, stress: 250 } },
    { label: 'スマホに逃げつづける', effects: { smart: -280, art: -100, stress: 80 } },
  ],
};

/**
 * The event a 浪人 landing deals, given a draw in [0, 1). Clamped like
 * `drawEvent` and `drawJobEvent`, and for the same reason: a draw of exactly
 * 1 off the network would otherwise index past the pool.
 */
export function drawRoninEvent(tier: Tier, draw: number): LifeEvent {
  const pool = RONIN_EVENTS[tier];
  return pool[Math.min(pool.length - 1, Math.floor(draw * pool.length))];
}

/**
 * Every character 大学受験 adds to the drawable set, appended to LIFE_GLYPHS
 * wherever it is preloaded. Derived by walking every face the die has, which
 * is every bar and every roll either line can ever print: a copy change to
 * the wording or a change to EXAM_FACES carries automatically, same as
 * JOB_GLYPHS maps its live data.
 */
export const EXAM_GLYPHS =
  EXAM_TITLE +
  EXAM_THROW_LABEL +
  EXAM_SUFFIX +
  PASSED_TEXT +
  FAILED_TEXT +
  Array.from(
    { length: EXAM_FACES },
    (_, face) => examBarLine(face + 1) + examRollText(face + 1),
  ).join('') +
  Object.values(RONIN_EVENTS)
    .flat()
    .map((event) => event.label)
    .join('');
