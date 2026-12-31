import { describe, expect, it } from 'vitest';
import { isAudible, voices } from '../sfx.ts';

describe('isAudible', () => {
  it('plays only while the audio clock runs, so nothing piles up while muted or hidden', () => {
    expect(isAudible('running')).toBe(true);
    expect(isAudible('suspended')).toBe(false);
    expect(isAudible('closed')).toBe(false);
  });
});

describe('voices', () => {
  const voice = () => {
    const made = {
      stopped: 0,
      stop: () => {
        made.stopped += 1;
      },
    };
    return made;
  };

  it('stops every sound still playing, once', () => {
    const playing = voices();
    const a = voice();
    const b = voice();
    playing.add(a);
    playing.add(b);
    playing.stopAll();
    playing.stopAll();
    expect([a.stopped, b.stopped]).toEqual([1, 1]);
  });

  it('forgets a sound that has ended, so it is not stopped later', () => {
    const playing = voices();
    const done = voice();
    playing.add(done);
    playing.ended(done);
    playing.stopAll();
    expect(done.stopped).toBe(0);
  });
});
