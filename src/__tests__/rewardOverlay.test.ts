import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REWARD_SCORE, SUPER_REWARD_SCORE } from '../core/reward';
import { HEIGHT } from '../gameConfig';
import { REWARD_MESSAGE_Y, RewardOverlay, revealGameOver } from '../ui/birdOverlays';

vi.mock('phaser', () => ({ default: {} }));

function fakeButton() {
  const pressed: { handler?: () => void } = {};
  return {
    setInteractive: vi.fn(),
    disableInteractive: vi.fn(),
    once: vi.fn((_event: 'pointerdown', fn: () => void) => {
      pressed.handler = fn;
    }),
    press() {
      pressed.handler?.();
    },
  };
}

function fakeParts() {
  return {
    ui: { setVisible: vi.fn() },
    button: fakeButton(),
    promptUi: { setVisible: vi.fn() },
    promptButton: fakeButton(),
    art: { setTexture: vi.fn(), setScale: vi.fn(), width: 840, height: 1493 },
    hasTexture: vi.fn((_key: string) => true),
  };
}

function fakeReward() {
  return { offer: vi.fn((_key: string, _onDone: () => void) => {}) };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('revealGameOver', () => {
  it('goes straight to the panel below the reward score', () => {
    const reward = fakeReward();
    const showPanel = vi.fn();

    revealGameOver(REWARD_SCORE - 1, reward, showPanel);

    expect(reward.offer).not.toHaveBeenCalled();
    expect(showPanel).toHaveBeenCalledTimes(1);
  });

  it('offers the picture rather than cutting to the panel', () => {
    const reward = fakeReward();
    const showPanel = vi.fn();

    revealGameOver(REWARD_SCORE, reward, showPanel);

    expect(reward.offer).toHaveBeenCalledTimes(1);
    expect(showPanel).not.toHaveBeenCalled();
  });

  it('hands the picture each tier earned to the viewer', () => {
    const base = fakeReward();
    revealGameOver(REWARD_SCORE, base, vi.fn());
    expect(base.offer).toHaveBeenCalledWith('reward', expect.any(Function));

    const rare = fakeReward();
    revealGameOver(SUPER_REWARD_SCORE, rare, vi.fn());
    expect(rare.offer).toHaveBeenCalledWith('reward80', expect.any(Function));
  });
});

describe('RewardOverlay.offer', () => {
  it('walks prompt → picture → panel, one deliberate tap at a time', () => {
    const parts = fakeParts();
    const onDone = vi.fn();

    new RewardOverlay(parts).offer('reward', onDone);

    expect(parts.promptUi.setVisible).toHaveBeenCalledWith(true);
    expect(parts.ui.setVisible).not.toHaveBeenCalled();

    parts.promptButton.press();

    expect(parts.ui.setVisible).toHaveBeenCalledWith(true);
    expect(onDone).not.toHaveBeenCalled();

    parts.button.press();

    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('RewardOverlay.show', () => {
  it('waits on its button before handing back control', () => {
    const parts = fakeParts();

    new RewardOverlay(parts).show('reward', vi.fn());

    expect(parts.button.setInteractive).toHaveBeenCalled();
    expect(parts.ui.setVisible).toHaveBeenCalledWith(true);
  });

  it('hides the picture and hands back control when the button is pressed', () => {
    const parts = fakeParts();
    const onDismiss = vi.fn();

    new RewardOverlay(parts).show('reward', onDismiss);
    expect(onDismiss).not.toHaveBeenCalled();
    parts.button.press();

    expect(parts.ui.setVisible).toHaveBeenLastCalledWith(false);
    expect(parts.button.disableInteractive).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('the reward artwork', () => {
  it('swaps the artwork to the picture the run earned', () => {
    const parts = fakeParts();

    new RewardOverlay(parts).show('reward80', vi.fn());

    expect(parts.art.setTexture).toHaveBeenCalledWith('reward80');
    expect(parts.art.setScale).toHaveBeenCalled();
  });

  it('substitutes the rare picture when the base one is what failed to load', () => {
    const parts = { ...fakeParts(), hasTexture: (key: string) => key === 'reward80' };
    const art = parts.art;

    new RewardOverlay(parts).show('reward', vi.fn());

    expect(art.setTexture).toHaveBeenCalledWith('reward80');
  });

  it('falls back to the base picture when the rarer one failed to load', () => {
    const parts = { ...fakeParts(), hasTexture: (key: string) => key !== 'reward80' };
    const art = parts.art;

    new RewardOverlay(parts).show('reward80', vi.fn());

    expect(art.setTexture).toHaveBeenCalledWith('reward');
  });

  it('still opens when no artwork loaded at all', () => {
    const { art: _art, ...parts } = fakeParts();
    const onDismiss = vi.fn();

    new RewardOverlay(parts).show('reward', onDismiss);
    parts.button.press();

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('reward layout', () => {
  it('sets the message in the lower third, clear of the picture centre', () => {
    expect(REWARD_MESSAGE_Y).toBeGreaterThan(HEIGHT / 2 + 100);
    expect(REWARD_MESSAGE_Y).toBeLessThan(HEIGHT - 200);
  });
});

describe('RewardOverlay.prompt', () => {
  it('waits on its button instead of opening the picture itself', () => {
    const parts = fakeParts();
    const onAccept = vi.fn();

    new RewardOverlay(parts).prompt(onAccept);

    expect(parts.promptUi.setVisible).toHaveBeenCalledWith(true);
    expect(parts.promptButton.setInteractive).toHaveBeenCalled();
    expect(onAccept).not.toHaveBeenCalled();
    expect(parts.ui.setVisible).not.toHaveBeenCalled();
  });

  it('closes itself before handing over to the picture', () => {
    const parts = fakeParts();
    const onAccept = vi.fn(() => {
      expect(parts.promptUi.setVisible).toHaveBeenLastCalledWith(false);
      expect(parts.promptButton.disableInteractive).toHaveBeenCalled();
    });

    new RewardOverlay(parts).prompt(onAccept);
    parts.promptButton.press();

    expect(onAccept).toHaveBeenCalledTimes(1);
  });
});
