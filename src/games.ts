export interface GameEntry {
  title: string;
  /** One-line pitch shown under the title on the menu card. */
  tagline: string;
  sceneKey: string;
  /** Firestore leaderboard doc id (lowercase, stable). */
  gameKey: string;
  /** Card highlight colour. */
  accent: number;
}

export const GAMES: GameEntry[] = [
  {
    title: '青鳥',
    tagline: '空をとべ、どこまでも',
    sceneKey: 'Bird',
    gameKey: 'bird',
    accent: 0x4da6ff,
  },
];
