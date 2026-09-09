// The jobs a life settles into at 就職, and the events each one deals.
// Rebalancing the careers is edits to this file and nothing else.
//
// 就職 is the transition into 社会人, not a square: every player chooses one
// job there, gated by the stats their school years built, and from then on
// their landings draw from that job's pools instead of the stage's shared
// ones. Data-only like board.ts — and imported by it nowhere, so the module
// tree stays a tree: type-only imports from board.ts cost nothing at runtime.

import type { LifeEvent, Tier } from './board';
import { STAT_LABELS, type StatKey, type Stats } from './stats';

/** Index into STAGES of the stage a job is chosen for: 社会人. */
export const JOB_STAGE = 4;

/** The job modal's title. */
export const CHOOSE_TITLE = 'しょくぎょうをえらぶ';
/**
 * After a player's name in the turn banner while their choice is pending.
 * Two lines on purpose: name + suffix on one can run 24 characters, straight
 * under the メニューへ and リセット buttons flanking the banner.
 */
export const CHOOSING_SUFFIX = 'が\nしょくぎょうをえらんでいます';
/** After the job's label in the splash a landed choice plays. */
export const BECAME_SUFFIX = 'になった！';

export interface Job {
  id: string;
  label: string;
  /**
   * What one 給料マス pays whoever holds this job — the long-term weight
   * behind the choice at 就職, which until now only swapped which pool a
   * landing drew from.
   *
   * Scaled against 社会人's own economy rather than against each other: a
   * stage crosses only a handful of paydays, so a single one stays well under
   * the best `great` event (宝くじで一等, +600) or the walk itself would
   * outweigh the board. フリーター is deliberately far below the rest — it is
   * the one job with no bar to clear, and the wage is what that costs.
   */
  salary: number;
  /** The stat floor to qualify; null is フリーター — always choosable. */
  requirement: { stat: StatKey; min: number } | null;
  /**
   * Whether 就職 also requires the degree from 大学.
   *
   * Its own field rather than a key inside `requirement`, because a degree is
   * not a stat floor and フリーター's `requirement` is null while its
   * `degree` is a plain false. One place still answers "may I take this job"
   * and one still prints it.
   */
  degree: boolean;
  events: Record<Tier, LifeEvent[]>;
}

/**
 * Display order for the modal.
 *
 * The invariants the tests hold these pools to are the stage pools' own:
 * great/good events strictly improve the score and bad/terrible strictly
 * worsen it, no event moves more than three stats — plus one more, because
 * these pools replace 社会人's: each job outswings the stage before it (大学)
 * at both extremes, so choosing a career never de-escalates the endgame.
 */
export const JOBS: Job[] = [
  {
    id: 'doctor',
    salary: 160,
    label: '医者',
    requirement: { stat: 'smart', min: 350 },
    degree: true,
    events: {
      great: [
        { label: '難手術を成功させる', effects: { smart: 350, money: 200, stress: -50 } },
        { label: '新薬を発明する', effects: { smart: 400, money: 150 } },
        { label: '命の恩人とよばれる', effects: { beauty: 250, stress: -150 } },
      ],
      good: [
        { label: '学会で発表する', effects: { smart: 90, stress: 10 } },
        { label: 'かんじゃに感謝される', effects: { beauty: 70, stress: -30 } },
        { label: '昇進して給料アップ', effects: { money: 120, stress: 20 } },
      ],
      bad: [
        { label: '当直で寝不足', effects: { beauty: -20, stress: 90 } },
        { label: '論文がとおらない', effects: { smart: -50, stress: 60 } },
        { label: '医療機器を買いかえ', effects: { money: -120 } },
      ],
      terrible: [
        { label: '医療ミスでうったえられる', effects: { money: -400, smart: -100, stress: 200 } },
        { label: '過労でたおれる', effects: { sport: -250, money: -100, stress: 180 } },
        { label: '病院が経営難', effects: { money: -450, stress: 100 } },
      ],
    },
  },
  {
    id: 'lawyer',
    salary: 170,
    label: '弁護士',
    requirement: { stat: 'smart', min: 300 },
    degree: true,
    events: {
      great: [
        { label: '大きな裁判に勝つ', effects: { smart: 350, money: 250 } },
        { label: '冤罪を晴らす', effects: { beauty: 300, smart: 200, stress: -50 } },
        { label: '法律事務所をひらく', effects: { money: 400, smart: 150 } },
      ],
      good: [
        { label: '依頼人に感謝される', effects: { beauty: 80, stress: -30 } },
        { label: '大きな契約をまとめる', effects: { smart: 90, money: 40 } },
        { label: '顧問先がふえる', effects: { money: 120, stress: 20 } },
      ],
      bad: [
        { label: '徹夜で書面を書く', effects: { beauty: -30, stress: 90 } },
        { label: '裁判に負ける', effects: { smart: -60, stress: 70 } },
        { label: '事務所の家賃が上がる', effects: { money: -130 } },
      ],
      terrible: [
        { label: '大事件で敗訴する', effects: { money: -300, smart: -150, stress: 150 } },
        { label: '依頼人にうらぎられる', effects: { money: -400, beauty: -100, stress: 100 } },
        { label: '資格をうしないかける', effects: { smart: -400, stress: 180 } },
      ],
    },
  },
  {
    id: 'researcher',
    salary: 110,
    label: '研究者',
    requirement: { stat: 'smart', min: 200 },
    degree: true,
    events: {
      great: [
        { label: '世紀の大発見をする', effects: { smart: 450, money: 150 } },
        { label: '論文が世界にひろまる', effects: { smart: 400, beauty: 150 } },
        { label: '大きな研究費をとる', effects: { money: 400, smart: 180 } },
      ],
      good: [
        { label: '実験がうまくいく', effects: { smart: 110, stress: -20 } },
        { label: '国際学会によばれる', effects: { smart: 90, beauty: 30 } },
        { label: '後輩がなついてくる', effects: { beauty: 70, stress: -40 } },
      ],
      bad: [
        { label: '実験が失敗つづき', effects: { smart: -70, stress: 60 } },
        { label: '研究費がたりない', effects: { money: -140 } },
        { label: '論文をつきかえされる', effects: { smart: -50, stress: 80 } },
      ],
      terrible: [
        { label: '研究がふりだしにもどる', effects: { smart: -350, stress: 200 } },
        { label: '予算を打ち切られる', effects: { money: -450, smart: -100, stress: 100 } },
        { label: 'データをうしなう', effects: { smart: -300, art: -100, stress: 180 } },
      ],
    },
  },
  {
    id: 'athlete',
    salary: 100,
    label: 'スポーツ選手',
    requirement: { stat: 'sport', min: 140 },
    degree: false,
    events: {
      great: [
        { label: '世界大会で金メダル', effects: { sport: 400, money: 150, stress: -50 } },
        { label: 'プロ契約を勝ちとる', effects: { money: 300, sport: 200 } },
        { label: '国民的スターになる', effects: { beauty: 300, sport: 150, stress: 50 } },
      ],
      good: [
        { label: '大会で入賞する', effects: { sport: 90, money: 30 } },
        { label: 'ファンがふえる', effects: { beauty: 80, stress: -10 } },
        { label: 'トレーニングが好調', effects: { sport: 100, stress: 20 } },
      ],
      bad: [
        { label: '練習で肉ばなれ', effects: { sport: -90, stress: 30 } },
        { label: 'スランプにおちいる', effects: { sport: -60, stress: 50 } },
        { label: '遠征費がかさむ', effects: { money: -130 } },
      ],
      terrible: [
        { label: '大けがで長期離脱', effects: { sport: -400, money: -150, stress: 150 } },
        { label: '契約を打ち切られる', effects: { money: -400, stress: 200 } },
        { label: '引退の危機', effects: { sport: -300, beauty: -100, stress: 150 } },
      ],
    },
  },
  {
    id: 'artist',
    salary: 90,
    label: 'アーティスト',
    requirement: { stat: 'art', min: 180 },
    degree: false,
    events: {
      great: [
        { label: '作品が世界でバズる', effects: { art: 400, money: 200 } },
        { label: '大きな賞を受賞する', effects: { art: 350, beauty: 100, stress: -50 } },
        { label: '美術館にかざられる', effects: { art: 300, money: 150 } },
      ],
      good: [
        { label: '個展がにぎわう', effects: { art: 90, money: 30 } },
        { label: 'ひらめきがとまらない', effects: { art: 100, stress: -20 } },
        { label: 'ファンレターがとどく', effects: { beauty: 60, stress: -30 } },
      ],
      bad: [
        { label: 'スランプで筆が止まる', effects: { art: -80, stress: 40 } },
        { label: '画材代がかさむ', effects: { money: -120, stress: 10 } },
        { label: 'ライバルに先をこされる', effects: { art: -50, stress: 60 } },
      ],
      terrible: [
        { label: '作品が大炎上する', effects: { art: -300, beauty: -100, stress: 150 } },
        { label: '盗作をうたがわれる', effects: { art: -250, money: -200, stress: 100 } },
        { label: 'アトリエが火事になる', effects: { art: -200, money: -350 } },
      ],
    },
  },
  {
    id: 'model',
    salary: 100,
    label: 'モデル',
    requirement: { stat: 'beauty', min: 140 },
    degree: false,
    events: {
      great: [
        { label: 'パリコレに出演する', effects: { beauty: 400, money: 200 } },
        { label: '雑誌の表紙をかざる', effects: { beauty: 350, art: 120 } },
        { label: '世界的ブランドと契約', effects: { money: 350, beauty: 150 } },
      ],
      good: [
        { label: 'さつえいが大成功', effects: { beauty: 90, money: 30 } },
        { label: '美容ケアがばっちり', effects: { beauty: 100, stress: -20 } },
        { label: 'ファッション誌にのる', effects: { beauty: 80, art: 20 } },
      ],
      bad: [
        { label: '徹夜のさつえい', effects: { beauty: -40, stress: 80 } },
        { label: '衣装代がかさむ', effects: { money: -130 } },
        { label: 'SNSで悪口を書かれる', effects: { beauty: -50, stress: 70 } },
      ],
      terrible: [
        { label: 'スキャンダルで大炎上', effects: { beauty: -350, money: -100, stress: 150 } },
        { label: '契約を全て失う', effects: { money: -450, stress: 120 } },
        { label: '体調をくずして休業', effects: { beauty: -200, sport: -150, stress: 150 } },
      ],
    },
  },
  {
    id: 'president',
    salary: 200,
    label: '社長',
    requirement: { stat: 'money', min: 500 },
    degree: false,
    events: {
      great: [
        { label: '会社が大成長する', effects: { money: 500, smart: 100 } },
        { label: '新事業が大当たり', effects: { money: 400, art: 100, stress: -50 } },
        { label: '株で大もうけ', effects: { money: 450, stress: 50 } },
      ],
      good: [
        { label: '大きな契約がまとまる', effects: { money: 120, stress: 10 } },
        { label: '社員にしたわれる', effects: { beauty: 70, stress: -40 } },
        { label: '経営セミナーで学ぶ', effects: { smart: 90, money: -20 } },
      ],
      bad: [
        { label: '経費がかさむ', effects: { money: -130 } },
        { label: 'クレーム対応におわれる', effects: { smart: -20, stress: 90 } },
        { label: 'ライバル会社に負ける', effects: { money: -80, stress: 40 } },
      ],
      terrible: [
        { label: '会社が倒産寸前', effects: { money: -500, stress: 200 } },
        { label: 'だまされて大損する', effects: { money: -450, smart: -100, stress: 100 } },
        { label: '株が大暴落する', effects: { money: -400, stress: 150 } },
      ],
    },
  },
  {
    id: 'freeter',
    salary: 30,
    label: 'フリーター',
    requirement: null,
    degree: false,
    events: {
      great: [
        { label: '宝くじで大当たり', effects: { money: 500, stress: -100 } },
        { label: 'バズって有名人になる', effects: { beauty: 300, money: 150, stress: 50 } },
        { label: '天職に出会う', effects: { smart: 200, art: 150, stress: -150 } },
      ],
      good: [
        { label: 'バイト代が入る', effects: { money: 100 } },
        { label: '自由な時間を楽しむ', effects: { art: 30, stress: -80 } },
        { label: '新しい趣味を見つける', effects: { art: 80, sport: 30 } },
      ],
      bad: [
        { label: 'バイトをクビになる', effects: { money: -90, stress: 30 } },
        { label: '生活がだらける', effects: { sport: -70, smart: -40 } },
        { label: '家賃がはらえない', effects: { money: -100, stress: 20 } },
      ],
      terrible: [
        { label: '借金がふくらむ', effects: { money: -450, stress: 150 } },
        { label: '体をこわして働けない', effects: { sport: -250, money: -200, stress: 100 } },
        { label: 'ギャンブルで大負け', effects: { money: -450, stress: 120 } },
      ],
    },
  },
];

/**
 * The job `id` names, or null.
 *
 * Total over `unknown` on purpose: `isRenderable` calls this with whatever a
 * network document held for `player.job`, so a non-string must answer null
 * rather than throw.
 */
export function jobById(id: unknown): Job | null {
  if (typeof id !== 'string') return null;
  return JOBS.find((job) => job.id === id) ?? null;
}

/** Whether `stats` and the degree clear the job's bar. The reducer holds this. */
export function canChoose(job: Job, stats: Stats, graduated: boolean | null): boolean {
  // `!== true` rather than `=== false`: a legacy document's absent flag reads
  // as "no degree", not as a free pass.
  if (job.degree && graduated !== true) return false;
  return job.requirement === null || stats[job.requirement.stat] >= job.requirement.min;
}

/** The requirement as the modal prints it under the job's name. */
export function requirementText(job: Job): string {
  const degree = job.degree ? '・学士' : '';
  if (job.requirement === null) return `じょうけんなし${degree}`;
  return `${STAT_LABELS[job.requirement.stat]}${job.requirement.min}以上${degree}`;
}

/**
 * The event a job landing deals, given a draw in [0, 1). Clamped like
 * `drawEvent`, and for the same reason: a draw of exactly 1 off the network
 * would otherwise index past the pool.
 */
export function drawJobEvent(job: Job, tier: Tier, draw: number): LifeEvent {
  const pool = job.events[tier];
  return pool[Math.min(pool.length - 1, Math.floor(draw * pool.length))];
}

/**
 * Every character 就職 adds to the drawable set, appended to LIFE_GLYPHS
 * wherever it is preloaded — derived from the pools so it cannot rot, same
 * as LIFE_GLYPHS itself. The trailing 'は' is the splash's connective:
 * 「◯◯は(職業)になった！」.
 */
export const JOB_GLYPHS =
  JOBS.map(
    (job) =>
      job.label +
      requirementText(job) +
      Object.values(job.events)
        .flat()
        .map((event) => event.label)
        .join(''),
  ).join('') +
  CHOOSE_TITLE +
  CHOOSING_SUFFIX +
  BECAME_SUFFIX +
  'は';
