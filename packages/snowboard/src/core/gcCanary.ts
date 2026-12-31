export type Collections = { any: () => void; full: () => void };

const COLLECTIONS_TO_GROW_OLD = 2;

type Ageing = { held: object; bornAt: number };

export function watchCollections({ any, full }: Collections): () => void {
  let watching = true;
  let seen = 0;
  let fullReportedThisJob = false;
  let ageing: Ageing[] = [{ held: {}, bornAt: 0 }];
  const young = new FinalizationRegistry<null>(() => {
    if (!watching) return;
    seen += 1;
    any();
    const grown = ageing.filter((canary) => seen - canary.bornAt >= COLLECTIONS_TO_GROW_OLD);
    ageing = ageing.filter((canary) => seen - canary.bornAt < COLLECTIONS_TO_GROW_OLD);
    for (const canary of grown) old.register(canary.held, null);
    ageing.push({ held: {}, bornAt: seen });
    young.register({}, null);
  });
  const old = new FinalizationRegistry<null>(() => {
    if (!watching || fullReportedThisJob) return;
    fullReportedThisJob = true;
    queueMicrotask(() => {
      fullReportedThisJob = false;
    });
    full();
  });
  young.register({}, null);
  return () => {
    watching = false;
  };
}
