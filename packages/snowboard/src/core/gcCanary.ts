export function watchCollections(collected: () => void): () => void {
  let watching = true;
  const registry = new FinalizationRegistry<null>(() => {
    if (!watching) return;
    collected();
    arm();
  });
  const arm = () => registry.register({}, null);
  arm();
  return () => {
    watching = false;
  };
}
