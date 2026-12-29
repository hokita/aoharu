export interface GameEntry {
  title: string;
  tagline: string;
  sceneKey: string;
  gameKey: string;
  accent: number;
  icon: 'bird' | 'die' | 'disc' | 'board';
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
  {
    title: '白銀',
    tagline: '山をくだれ、どこまでも',
    sceneKey: 'Snow',
    gameKey: 'snow',
    accent: 0x5ec8d8,
    icon: 'board',
    unreleased: true,
  },
];

export function visibleGames(games: GameEntry[], debug: boolean): GameEntry[] {
  return debug ? games : games.filter((game) => game.unreleased !== true);
}
