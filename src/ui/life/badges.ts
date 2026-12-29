import { AWARDS, type Award, type AwardId, childrenOf, type Partner } from '@aoharu/life-core';
import { HEART_THEME, STAT_ICONS } from '../lifeTheme';

export interface Badge {
  texture: string;
  count: number;
  label?: string;
}

export const AWARD_ICONS: Record<AwardId, string> = {
  money: STAT_ICONS.money,
  smart: STAT_ICONS.smart,
  beauty: STAT_ICONS.beauty,
  art: STAT_ICONS.art,
  sport: STAT_ICONS.sport,
  calm: 'life-icon-calm',
  family: 'life-icon-family',
};

const PARTNER_ICONS: Record<Partner, string | null> = {
  none: null,
  dating: HEART_THEME.icon,
  married: 'life-icon-ring',
};

const FAMILY_SLOTS = 2;

export const MAX_BADGES = FAMILY_SLOTS + AWARDS.length;

export function familyBadges(partner: Partner, children: number, name: string | null): Badge[] {
  const badges: Badge[] = [];
  const partnerIcon = PARTNER_ICONS[partner];
  if (partnerIcon !== null) {
    badges.push({ texture: partnerIcon, count: 1, ...(name === null ? {} : { label: name }) });
  }
  const kids = childrenOf({ children });
  if (kids > 0) badges.push({ texture: 'life-icon-baby', count: kids });
  return badges;
}

export function awardBadges(awards: Award[]): Badge[] {
  return AWARDS.filter((award) => awards.includes(award)).map((award) => ({
    texture: AWARD_ICONS[award.id],
    count: 1,
  }));
}
