import type { SnowFlow } from './flow';
import { formatMetres } from './metres';
import { distanceOf, type Ride } from './ride';

export type ScreenAction = 'start' | 'resume' | 'reload' | 'menu';

interface ScreenButton {
  label: string;
  action: ScreenAction;
}

export interface Screen {
  heading: string;
  lines: string[];
  primary?: ScreenButton;
  text?: ScreenButton;
  back: boolean;
  board: boolean;
}

const COPY = {
  title: '白銀',
  tagline: '山をくだれ、どこまでも',
  hint: '画面の左右をおして まがる',
  spinHint: 'ジャンプ中は おして スピン',
  distance: 'きょり',
  tricks: 'トリック',
  missed: 'スピンの とちゅうで ちゃくち',
  plus: '＋',
  best: 'ベスト',
  start: 'すべる',
  rode: 'すべった',
  newBest: 'ベストこうしん！',
  again: 'もう一度',
  toMenu: 'メニューへ',
  back: 'メニュー',
  loading: 'よみこみ中…',
  failed: 'よみこめませんでした',
  reload: 'ページをよみこみなおす',
  unsupported: 'この端末では あそべません',
  paused: 'ひと休み',
  resume: 'つづける',
} as const;

export const BACK_LABEL = COPY.back;
export const SNOW_GLYPHS = `${Object.values(COPY).join('')}0123456789, m+`;

const bestLine = (best: number) => `${COPY.best} ${formatMetres(best)}`;

function titleScreen(state: SnowFlow): Screen {
  const best = state.best === null ? [] : [bestLine(state.best)];
  return {
    heading: COPY.title,
    lines: [COPY.tagline, COPY.hint, COPY.spinHint, ...best],
    primary: { label: COPY.start, action: 'start' },
    back: true,
    board: false,
  };
}

function breakdown(ride: Ride): string[] {
  if (ride.bonus === 0) return [];
  const distance = `${COPY.distance} ${formatMetres(distanceOf(ride))}`;
  return [`${distance} ${COPY.plus} ${COPY.tricks} ${formatMetres(ride.bonus)}`];
}

function cause(ride: Ride): string[] {
  return ride.missed === null ? [] : [COPY.missed];
}

function resultScreen(state: SnowFlow): Screen {
  const best = state.newBest || state.best === null ? COPY.newBest : bestLine(state.best);
  return {
    heading: `${formatMetres(state.score)} ${COPY.rode}`,
    lines: [...cause(state.ride), ...breakdown(state.ride), best],
    primary: { label: COPY.again, action: 'start' },
    text: { label: COPY.toMenu, action: 'menu' },
    back: false,
    board: true,
  };
}

export function screenFor(state: SnowFlow): Screen | null {
  switch (state.phase) {
    case 'loading':
      return { heading: COPY.loading, lines: [], back: true, board: false };
    case 'title':
      return titleScreen(state);
    case 'riding':
      return null;
    case 'result':
      return resultScreen(state);
    case 'failed':
      return {
        heading: COPY.failed,
        lines: [],
        primary: { label: COPY.reload, action: 'reload' },
        back: true,
        board: false,
      };
    case 'unsupported':
      return {
        heading: COPY.unsupported,
        lines: [],
        text: { label: COPY.toMenu, action: 'menu' },
        back: false,
        board: false,
      };
    case 'paused':
      return {
        heading: COPY.paused,
        lines: [],
        primary: { label: COPY.resume, action: 'resume' },
        back: true,
        board: false,
      };
  }
}
