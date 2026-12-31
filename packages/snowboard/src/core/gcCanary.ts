export type Collections = { any: () => void; full: () => void };

const COLLECTIONS_TO_GROW_OLD = 2;
const REARM_MS = 250;

type Ageing = { held: object; bornAt: number };

function oncePerCleanupJob(report: () => void): () => void {
  let reportedThisJob = false;
  return () => {
    if (reportedThisJob) return;
    reportedThisJob = true;
    queueMicrotask(() => {
      reportedThisJob = false;
    });
    report();
  };
}

export function watchCollections({ any, full }: Collections): () => void {
  let watching = true;
  let seen = 0;
  let ageing: Ageing[] = [{ held: {}, bornAt: 0 }];
  const armYoung = () => young.register({}, null);
  const collected = oncePerCleanupJob(() => {
    seen += 1;
    any();
    const grown = ageing.filter((canary) => seen - canary.bornAt >= COLLECTIONS_TO_GROW_OLD);
    ageing = ageing.filter((canary) => seen - canary.bornAt < COLLECTIONS_TO_GROW_OLD);
    for (const canary of grown) old.register(canary.held, null);
    ageing.push({ held: {}, bornAt: seen });
    armYoung();
  });
  const young = new FinalizationRegistry<null>(() => {
    if (watching) collected();
  });
  const fullCollected = oncePerCleanupJob(full);
  const old = new FinalizationRegistry<null>(() => {
    if (watching) fullCollected();
  });
  armYoung();
  const rearm = setInterval(armYoung, REARM_MS);
  return () => {
    watching = false;
    clearInterval(rearm);
  };
}
