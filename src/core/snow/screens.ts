import type { SnowFlow } from './flow';
import { formatMetres } from './metres';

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
}

const COPY = {
  title: '白銀',
  tagline: '山をくだれ、どこまでも',
  hint: '画面の左右をおして まがる',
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
export const SNOW_GLYPHS = `${Object.values(COPY).join('')}0123456789, m`;

const bestLine = (best: number) => `${COPY.best} ${formatMetres(best)}`;

function titleScreen(state: SnowFlow): Screen {
  const best = state.best === null ? [] : [bestLine(state.best)];
  return {
    heading: COPY.title,
    lines: [COPY.tagline, COPY.hint, ...best],
    primary: { label: COPY.start, action: 'start' },
    back: true,
  };
}

function resultScreen(state: SnowFlow): Screen {
  const best = state.newBest || state.best === null ? COPY.newBest : bestLine(state.best);
  return {
    heading: `${formatMetres(state.score)} ${COPY.rode}`,
    lines: [best],
    primary: { label: COPY.again, action: 'start' },
    text: { label: COPY.toMenu, action: 'menu' },
    back: false,
  };
}

export function screenFor(state: SnowFlow): Screen | null {
  switch (state.phase) {
    case 'loading':
      return { heading: COPY.loading, lines: [], back: true };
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
      };
    case 'unsupported':
      return {
        heading: COPY.unsupported,
        lines: [],
        text: { label: COPY.toMenu, action: 'menu' },
        back: false,
      };
    case 'paused':
      return {
        heading: COPY.paused,
        lines: [],
        primary: { label: COPY.resume, action: 'resume' },
        back: true,
      };
  }
}
