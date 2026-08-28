export interface GameEntry {
  title: string;
  /** One-line pitch shown under the title on the menu card. */
  tagline: string;
  sceneKey: string;
  /** Card highlight colour. */
  accent: number;
}

export const GAMES: GameEntry[] = [
  {
    title: '青鳥',
    tagline: 'タップで羽ばたいて土管をくぐろう',
    sceneKey: 'Bird',
    accent: 0x4da6ff,
  },
];
