import { describe, expect, it, vi } from 'vitest';

import { TurnSplash } from '../ui/life/playback/turnSplash';
import { SPLASH_HOLD } from '../ui/life/splash';
import { FakeSprite, fakeFxScene } from './support/fakeFxScene';

function rig() {
  const fx = fakeFxScene();
  const host = { halted: false, finishTurn: vi.fn() };
  const exam = new FakeSprite();
  const splash = new TurnSplash(fx.scene, host, () => exam);
  const runThrough = () => {
    fx.finishTweens();
    fx.advance(SPLASH_HOLD);
    fx.finishTweens();
  };
  return { fx, host, exam, splash, runThrough };
}

describe('TurnSplash', () => {
  it('plays a line, then finishes the turn once it fades', () => {
    const { fx, host, splash, runThrough } = rig();
    const done = vi.fn();

    splash.play('てもちがいっぱい', done);
    expect(fx.texts.map((text) => text.texture)).toEqual(['てもちがいっぱい']);
    runThrough();

    expect(host.finishTurn).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('cuts a line short on a halted board, without finishing the turn', () => {
    const { host, splash, runThrough } = rig();
    const done = vi.fn();
    splash.play('おまもりはつどう', done);

    host.halted = true;
    runThrough();

    expect(host.finishTurn).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('tells a held line whether the board halted while it showed', () => {
    const { host, splash, runThrough } = rig();
    const resume = vi.fn();
    splash.hold('きゅうりょう', resume);

    host.halted = true;
    runThrough();

    expect(resume).toHaveBeenCalledWith(true);
  });

  it('holds the exam verdict and finishes the turn after it', () => {
    const { exam, host, splash, runThrough } = rig();
    const done = vi.fn();

    splash.verdict({ roll: 4, required: 50, passed: true }, done);
    runThrough();

    expect(exam.alpha).toBe(0);
    expect(exam.destroyed).toBe(true);
    expect(host.finishTurn).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('announces a job, then finishes the turn', () => {
    const { fx, host, splash, runThrough } = rig();

    splash.announce('ひろは\nいしゃになった', vi.fn());
    runThrough();

    expect(fx.texts).toHaveLength(1);
    expect(host.finishTurn).toHaveBeenCalledTimes(1);
  });

  it('hands the stage title’s hold and fade to the caller', () => {
    const { host, splash, runThrough } = rig();
    const end = { cut: vi.fn(), held: vi.fn(), faded: vi.fn() };

    splash.stage('高校2年！', end, 300);
    runThrough();

    expect([end.held.mock.calls.length, end.faded.mock.calls.length]).toEqual([1, 1]);
    expect(host.finishTurn).not.toHaveBeenCalled();
  });
});
