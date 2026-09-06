// The exam that opens 大学, and the strings it draws.
//
// 大学 is a stage, not a square: every player throws for it once at the head
// of the board, and passing sets the degree that 就職 gates three careers on.
// Failing sets no degree and opens 就職 a stage early instead: the player
// spends 大学's board working, from the same modal 社会人 uses, minus the
// three careers the degree gates. See `mustChoose`.
// Data-and-arithmetic only, like jobs.ts — nothing here imports board.ts at
// runtime, so the module tree stays a tree.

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
  ).join('');
