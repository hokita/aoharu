import { TIERS } from './board';
import { CARDS } from './cards';
import { STAGES } from './stages';
import { STAT_KEYS, STAT_LABELS } from './stats';

export const STALLED_SUFFIX = 'が\nとまっています';

const UI_TEXT =
  '人生ゲームサイコロをふって、ゴールへ' +
  '総合ベストもう一度メニューへ開発中あなたゴール！' +
  '青春' +
  'プレイヤーをえらぶスタートリセット空使用中のばんかんせん中位せつぞくできません（）' +
  'サイコロを振る' +
  'なげる！' +
  'まえのゲームをリセットしてください' +
  'ステータスとじる▶' +
  'にきゅうりょう' +
  'のイベント' +
  'ストレスで運がにげた…' +
  'みんな' +
  'もういちど あそぶ · 他' +
  'エラー' +
  STALLED_SUFFIX +
  'カードつかうかうまいえらんでだれにどの目？もどる' +
  'がっをつかった→おまもりはつどうカードをひいたてもちがいっぱい' +
  STAT_KEYS.map((key) => STAT_LABELS[key]).join('') +
  'P+-×0123456789';

export const LIFE_GLYPHS =
  STAGES.map(
    (stage) =>
      stage.name +
      stage.board.map((square) => square.label).join('') +
      TIERS.flatMap((tier) => stage.events[tier].map((event) => event.label)).join(''),
  ).join('') +
  CARDS.map((card) => card.label).join('') +
  UI_TEXT;
