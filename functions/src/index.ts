import { CloudBillingClient } from '@google-cloud/billing';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onMessagePublished } from 'firebase-functions/v2/pubsub';

import { shouldDisableBilling } from './billing';
import { applyScore, isValidScore, sanitizeName, type Entry } from './core';

const GAME_KEYS = new Set(['bird']);
const REGION = 'asia-northeast1';
/** The topic the Cloud Billing budget publishes to. */
const BUDGET_TOPIC = 'billing-alerts';

initializeApp();
const db = getFirestore();

/**
 * One instance is far more than this game's audience needs, and it is the cap
 * that bounds a flood: without it the default lets an abusive caller autoscale
 * the function to 100 containers, each billing compute and Firestore writes.
 */
export const submitScore = onCall({ region: REGION, maxInstances: 1 }, async (request) => {
  const data = (request.data ?? {}) as Record<string, unknown>;

  const gameKey = data.gameKey;
  if (typeof gameKey !== 'string' || !GAME_KEYS.has(gameKey)) {
    throw new HttpsError('invalid-argument', 'unknown game');
  }
  if (!isValidScore(data.score)) {
    throw new HttpsError('invalid-argument', 'invalid score');
  }
  const name = sanitizeName(data.name);
  if (name === null) {
    throw new HttpsError('invalid-argument', 'invalid name');
  }
  const score = data.score;

  const ref = db.collection('leaderboards').doc(gameKey);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const entries = (snap.data()?.entries ?? []) as Entry[];
    const result = applyScore(entries, { name, score, at: Date.now() });
    if (result.qualified) tx.set(ref, { entries: result.entries });
    return result;
  });
});

/**
 * Detaches the billing account when spend passes the budget — the only hard
 * cap Google Cloud offers, since a budget on its own merely notifies.
 *
 * Detaching stops every paid service in the project: Firestore and this
 * function included, so the leaderboard goes down until billing is manually
 * reattached in the console. Hosting keeps serving on the free tier, so the
 * game itself stays playable. That degradation is the point — it is the
 * failure mode chosen over an unbounded bill.
 */
export const stopBilling = onMessagePublished(
  { topic: BUDGET_TOPIC, region: REGION, maxInstances: 1 },
  async (event) => {
    if (!shouldDisableBilling(event.data.message.json)) return;

    const name = `projects/${process.env.GCLOUD_PROJECT}`;
    const billing = new CloudBillingClient();

    // Budgets keep publishing after the threshold is crossed; without this
    // check every later message would retry a detach that already happened.
    const [info] = await billing.getProjectBillingInfo({ name });
    if (!info.billingEnabled) return;

    // An empty account name is what detaches billing from the project.
    await billing.updateProjectBillingInfo({
      name,
      projectBillingInfo: { billingAccountName: '' },
    });
    console.warn(`billing detached from ${name}: budget exceeded`);
  },
);
