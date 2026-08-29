// Pure billing kill-switch logic — no Google Cloud imports, unit-tested
// without a billing account.

function finiteNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Whether a Cloud Billing budget notification means the project should have
 * its billing account detached.
 *
 * Budgets publish on every threshold, including routine ones well under the
 * limit, so the amounts decide — not the mere arrival of a message. Anything
 * unreadable leaves billing on: a payload this cannot parse is not evidence
 * of overspend, and the next notification arrives within hours anyway.
 */
export function shouldDisableBilling(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  const { costAmount, budgetAmount } = data as Record<string, unknown>;

  const cost = finiteNumber(costAmount);
  const budget = finiteNumber(budgetAmount);
  if (cost === null || budget === null) return false;

  // A zero budget is exceeded by any spend at all, including the ¥0
  // notification itself, so it would detach billing on the first message.
  if (budget <= 0) return false;

  return cost > budget;
}
