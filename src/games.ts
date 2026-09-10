export interface GameEntry {
  title: string;
  /** One-line pitch shown under the title on the menu card. */
  tagline: string;
  sceneKey: string;
  /** Firestore leaderboard doc id (lowercase, stable). */
  gameKey: string;
  /** Card highlight colour. */
  accent: number;
  /**
   * The card's icon. 'bird' is the drawn sprite 青鳥 uses; 'die' is 人生ゲーム's
   * own die, the one it rolls to move; 'disc' is a plain circle in the
   * entry's accent for any later game that has nothing of its own to show
   * yet.
   */
  icon: 'bird' | 'die' | 'disc';
  /** Kept out of the menu unless ?debug=true. */
  unreleased?: boolean;
}

export const GAMES: GameEntry[] = [
  {
    title: '青鳥',
    tagline: '空をとべ、どこまでも',
    sceneKey: 'Bird',
    gameKey: 'bird',
    accent: 0x4da6ff,
    icon: 'bird',
  },
  {
    title: '人生ゲーム',
    tagline: 'サイコロをふって、ゴールへ',
    sceneKey: 'LifeLobby',
    gameKey: 'life',
    accent: 0xffb347,
    icon: 'die',
    unreleased: true,
  },
];

/**
 * The entries the menu should draw.
 *
 * An unreleased game stays in the registry rather than living on a branch, so
 * building one needs no conditional anywhere else — it is simply invisible
 * until `debug` says otherwise.
 */
export function visibleGames(games: GameEntry[], debug: boolean): GameEntry[] {
  return debug ? games : games.filter((game) => game.unreleased !== true);
}
