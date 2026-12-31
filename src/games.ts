import type { Target } from './ui/target';

export interface GameEntry {
  title: string;
  tagline: string;
  target: Target;
  gameKey: string;
  accent: number;
  icon: 'bird' | 'die' | 'snowboard';
  unreleased?: boolean;
}

export const GAMES: GameEntry[] = [
  {
    title: '青鳥',
    tagline: '空をとべ、どこまでも',
    target: { scene: 'Bird' },
    gameKey: 'bird',
    accent: 0x4da6ff,
    icon: 'bird',
  },
  {
    title: '人生ゲーム',
    tagline: 'サイコロをふって、ゴールへ',
    target: { scene: 'LifeLobby' },
    gameKey: 'life',
    accent: 0xffb347,
    icon: 'die',
    unreleased: true,
  },
  {
    title: 'Powder Rin',
    tagline: 'ゲレンデを、すべりおりろ',
    target: { href: '/snowboard/' },
    gameKey: 'snowboard',
    accent: 0x7fdbd4,
    icon: 'snowboard',
    unreleased: true,
  },
  {
    title: 'スノボ（デバッグ）',
    tagline: '性能表示つきで遊ぶ',
    target: { href: '/snowboard/?debug=stats' },
    gameKey: 'snowboard-debug',
    accent: 0x7fdbd4,
    icon: 'snowboard',
    unreleased: true,
  },
  {
    title: 'キャラクター確認',
    tagline: 'スノーボードのライダーを見る',
    target: { href: '/snowboard/?debug=viewer' },
    gameKey: 'snowboard-viewer',
    accent: 0x7fdbd4,
    icon: 'snowboard',
    unreleased: true,
  },
];

export function visibleGames(games: GameEntry[], debug: boolean): GameEntry[] {
  return debug ? games : games.filter((game) => game.unreleased !== true);
}

export function gameGlyphs(games: GameEntry[]): string {
  return games.map((game) => game.title + game.tagline).join('');
}
