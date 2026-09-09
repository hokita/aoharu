import { beforeEach, describe, expect, it, vi } from 'vitest';

// enterGameOver is scene glue, but which of the two endings it picks — the
// reward takeover or the plain panel — is pure enough to exercise directly:
// call the prototype method against a stand-in scene.
vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  audioReady: () => true,
}));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, score: number) => score }));
vi.mock('../firebase', () => ({ fetchTop: vi.fn(), submitScoreOnline: vi.fn() }));
vi.mock('../ui/nameInput', () => ({ promptName: vi.fn() }));
vi.mock('../ui/fontReady', () => ({ ensureGlyphs: () => Promise.resolve() }));
vi.mock('phaser', () => ({ default: { Scene: class {} } }));

const { BirdScene } = await import('../scenes/BirdScene');
const { REWARD_SCORE, SUPER_REWARD_SCORE } = await import('../core/reward');
const { REWARD_MESSAGE_Y } = await import('../scenes/BirdScene');
const { HEIGHT } = await import('../gameConfig');

/** A stand-in for the parts of BirdScene that enterGameOver touches. */
function fakeScene(score: number) {
  return {
    phase: 'playing',
    scoreState: { value: score },
    scene: { key: 'Bird' },
    finalScoreText: { setText: vi.fn() },
    setGameOverUiActive: vi.fn(),
    showRewardPrompt: vi.fn(),
    showReward: vi.fn(),
    runRankingFlow: vi.fn().mockResolvedValue(undefined),
    enterGameOver: BirdScene.prototype['enterGameOver'],
  };
}

/** A stand-in for the parts of BirdScene that showReward touches. */
function fakeRewardScene() {
  const handlers: Record<string, () => void> = {};
  const button = () => ({
    setInteractive: vi.fn(),
    disableInteractive: vi.fn(),
    once: vi.fn((event: string, fn: () => void) => {
      handlers[event] = fn;
    }),
  });
  return {
    handlers,
    rewardArt: { setTexture: vi.fn(), setScale: vi.fn(), width: 840, height: 1493 },
    textures: { exists: vi.fn((_key: string) => true) },
    rewardUi: { setVisible: vi.fn() },
    rewardBackdrop: { setInteractive: vi.fn(), disableInteractive: vi.fn() },
    rewardButton: button(),
    rewardPromptUi: { setVisible: vi.fn() },
    rewardPromptButton: button(),
    showReward: BirdScene.prototype['showReward'],
    showRewardPrompt: BirdScene.prototype['showRewardPrompt'],
    setRewardArt: BirdScene.prototype['setRewardArt'],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('enterGameOver', () => {
  it('goes straight to the panel below the reward score', () => {
    const scene = fakeScene(REWARD_SCORE - 1);

    scene.enterGameOver();

    expect(scene.showRewardPrompt).not.toHaveBeenCalled();
    expect(scene.showReward).not.toHaveBeenCalled();
    expect(scene.setGameOverUiActive).toHaveBeenCalledWith(true);
    expect(scene.runRankingFlow).toHaveBeenCalledWith(REWARD_SCORE - 1);
  });

  it('offers the picture rather than cutting to it', () => {
    const scene = fakeScene(REWARD_SCORE);

    scene.enterGameOver();

    expect(scene.showRewardPrompt).toHaveBeenCalledTimes(1);
    expect(scene.showReward).not.toHaveBeenCalled();
    // The name prompt is a DOM dialog: letting the ranking flow start here
    // would pop it over the offer, and later over the picture itself.
    expect(scene.setGameOverUiActive).not.toHaveBeenCalled();
    expect(scene.runRankingFlow).not.toHaveBeenCalled();
  });

  it('hands the picture each tier earned to the viewer', () => {
    const base = fakeScene(REWARD_SCORE);
    base.enterGameOver();
    base.showRewardPrompt.mock.calls[0][0]();
    expect(base.showReward).toHaveBeenCalledWith('reward', expect.any(Function));

    const rare = fakeScene(SUPER_REWARD_SCORE);
    rare.enterGameOver();
    rare.showRewardPrompt.mock.calls[0][0]();
    expect(rare.showReward).toHaveBeenCalledWith('reward80', expect.any(Function));
  });

  it('walks prompt → picture → panel, one deliberate tap at a time', () => {
    const scene = fakeScene(REWARD_SCORE);

    scene.enterGameOver();
    scene.showRewardPrompt.mock.calls[0][0]();

    expect(scene.showReward).toHaveBeenCalledTimes(1);
    expect(scene.setGameOverUiActive).not.toHaveBeenCalled();

    scene.showReward.mock.calls[0][1]();

    expect(scene.setGameOverUiActive).toHaveBeenCalledWith(true);
    expect(scene.runRankingFlow).toHaveBeenCalledWith(REWARD_SCORE);
  });
});

describe('showReward', () => {
  it('dismisses from its button only, never from a tap on the picture', () => {
    const scene = fakeRewardScene();

    scene.showReward('reward', vi.fn());

    // A stray tap is how this game is played: the picture itself must not be
    // a dismiss target, or the run that earned it closes it by accident.
    expect(scene.rewardBackdrop.setInteractive).not.toHaveBeenCalled();
    expect(scene.rewardButton.setInteractive).toHaveBeenCalled();
    expect(scene.rewardUi.setVisible).toHaveBeenCalledWith(true);
  });

  it('hides the picture and hands back control when the button is pressed', () => {
    const scene = fakeRewardScene();
    const onDismiss = vi.fn();

    scene.showReward('reward', onDismiss);
    expect(onDismiss).not.toHaveBeenCalled();
    scene.handlers.pointerdown();

    expect(scene.rewardUi.setVisible).toHaveBeenLastCalledWith(false);
    // Hidden children still land in the hit-test: leaving it interactive
    // would put a dead button over the game-over panel underneath.
    expect(scene.rewardButton.disableInteractive).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('setRewardArt', () => {
  it('swaps the artwork to the picture the run earned', () => {
    const scene = fakeRewardScene();

    scene.showReward('reward80', vi.fn());

    expect(scene.rewardArt.setTexture).toHaveBeenCalledWith('reward80');
    // The two pictures need not share dimensions, so the cover-fit scale is
    // recomputed after every swap.
    expect(scene.rewardArt.setScale).toHaveBeenCalled();
  });

  it('substitutes the rare picture when the base one is what failed to load', () => {
    const scene = fakeRewardScene();
    scene.textures.exists = vi.fn((key: string): boolean => key === 'reward80');

    scene.showReward('reward', vi.fn());

    expect(scene.rewardArt.setTexture).toHaveBeenCalledWith('reward80');
  });

  it('falls back to the base picture when the rarer one failed to load', () => {
    const scene = fakeRewardScene();
    scene.textures.exists = vi.fn((key: string): boolean => key !== 'reward80');

    scene.showReward('reward80', vi.fn());

    expect(scene.rewardArt.setTexture).toHaveBeenCalledWith('reward');
  });
});

describe('reward layout', () => {
  it('sets the message in the lower third, clear of the picture centre', () => {
    expect(REWARD_MESSAGE_Y).toBeGreaterThan(HEIGHT / 2 + 100);
    // Low enough to sit off the centre line, high enough to leave the
    // dismiss button its own room at the foot of the picture.
    expect(REWARD_MESSAGE_Y).toBeLessThan(HEIGHT - 200);
  });
});

describe('showRewardPrompt', () => {
  it('waits on its button instead of opening the picture itself', () => {
    const scene = fakeRewardScene();
    const onAccept = vi.fn();

    scene.showRewardPrompt(onAccept);

    expect(scene.rewardPromptUi.setVisible).toHaveBeenCalledWith(true);
    expect(scene.rewardPromptButton.setInteractive).toHaveBeenCalled();
    expect(onAccept).not.toHaveBeenCalled();
    // The picture stays off screen until the player asks for it.
    expect(scene.rewardUi.setVisible).not.toHaveBeenCalled();
  });

  it('closes itself before handing over to the picture', () => {
    const scene = fakeRewardScene();
    const onAccept = vi.fn(() => {
      // The prompt must already be gone by the time the picture opens,
      // or its panel shows through on top of the artwork.
      expect(scene.rewardPromptUi.setVisible).toHaveBeenLastCalledWith(false);
      expect(scene.rewardPromptButton.disableInteractive).toHaveBeenCalled();
    });

    scene.showRewardPrompt(onAccept);
    scene.handlers.pointerdown();

    expect(onAccept).toHaveBeenCalledTimes(1);
  });
});
