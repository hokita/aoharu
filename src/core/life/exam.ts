export const UNIVERSITY_STAGE = 3;

export const EXAM_FACES = 6;

export const EXAM_TITLE = 'だいがくじゅけん';
export const EXAM_THROW_LABEL = 'じゅけんする';
export const EXAM_SUFFIX = 'が\nじゅけんしています';
export const PASSED_TEXT = '合格！';
export const FAILED_TEXT = '不合格…';

const SMART_PER_FACE = 40;

export function examRequiredRoll(smart: number): number {
  if (!Number.isFinite(smart)) return EXAM_FACES;

  const eased = EXAM_FACES - Math.floor(smart / SMART_PER_FACE);
  return Math.min(EXAM_FACES, Math.max(1, eased));
}

export function examPasses(smart: number, roll: number): boolean {
  return roll >= examRequiredRoll(smart);
}

export function examBarLine(required: number): string {
  return `${required}いじょうで合格`;
}

export function examRollText(roll: number): string {
  return `${roll}がでた`;
}

export function examBarText(smart: number): string {
  return examBarLine(examRequiredRoll(smart));
}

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
