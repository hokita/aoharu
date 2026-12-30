import { nextPhrase, type Phrase, type Sequence, startSequence } from './arrangement.ts';
import { PHRASE_SECONDS } from './theory.ts';

export const LOOKAHEAD_SECONDS = 1;
export const START_LEAD_SECONDS = 0.05;

export type Clock = { nextStart: number; sequence: Sequence };
export type PhraseStart = { at: number; phrase: Phrase };

export function startClock(now: number): Clock {
  return { nextStart: now + START_LEAD_SECONDS, sequence: startSequence() };
}

export function schedule(
  clock: Clock,
  now: number,
  started: boolean,
  isReady: (phrase: Phrase) => boolean = () => true,
): { clock: Clock; starts: PhraseStart[] } {
  let { nextStart, sequence } = clock;
  if (nextStart <= now) nextStart = now + START_LEAD_SECONDS;
  const starts: PhraseStart[] = [];
  while (nextStart - now <= LOOKAHEAD_SECONDS) {
    const next = nextPhrase(sequence, started);
    if (!isReady(next.phrase)) break;
    starts.push({ at: nextStart, phrase: next.phrase });
    sequence = next.sequence;
    nextStart += PHRASE_SECONDS;
  }
  return { clock: { nextStart, sequence }, starts };
}
