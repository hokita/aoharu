import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { applyBest, type BoardEntry, periodKey } from './core';
import { runProblem } from './runs';
import { parseBest, parseBoard, parseRun } from './stored';

export interface Run {
  gameKey: string;
  uid: string;
  name: string;
  score: number;
  runId: string;
  now: number;
}

export interface SubmitResult {
  entries: BoardEntry[];
  qualified: boolean;
  best: number;
}

export function recordRun(db: Firestore, run: Run): Promise<SubmitResult> {
  const board = db.collection('leaderboards').doc(run.gameKey);
  const bestIn = (period: string) =>
    db.collection('scores').doc(`${run.gameKey}_${period}`).collection('entries').doc(run.uid);
  const allTime = bestIn('all');
  const weekly = bestIn(periodKey(new Date(run.now)));
  const token = db.collection('runs').doc(run.runId);
  const personal = { uid: run.uid, name: run.name, best: run.score, at: run.now };

  return db.runTransaction(async (tx) => {
    const [tokenSnap, boardSnap, allSnap, weekSnap] = await Promise.all([
      tx.get(token),
      tx.get(board),
      tx.get(allTime),
      tx.get(weekly),
    ]);
    const problem = runProblem(parseRun(tokenSnap.data()), run.uid, run.score, run.now);
    if (problem !== null) throw new HttpsError('failed-precondition', problem);
    tx.update(token, { used: true });
    const allBest = parseBest(allSnap.data());
    const result = applyBest(parseBoard(boardSnap.data()), {
      uid: run.uid,
      name: run.name,
      score: run.score,
      at: run.now,
    });
    if (result.qualified) tx.set(board, { entries: result.entries });
    if (run.score > allBest) tx.set(allTime, personal);
    if (run.score > parseBest(weekSnap.data())) tx.set(weekly, personal);
    return { ...result, best: Math.max(allBest, run.score) };
  });
}
