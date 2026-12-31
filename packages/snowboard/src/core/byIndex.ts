export function byIndex<T>(limit: number, build: (index: number) => T): (index: number) => T {
  const built = new Map<number, { value: T }>();
  return (index) => {
    const known = built.get(index);
    if (known) return known.value;
    const value = build(index);
    built.set(index, { value });
    const oldest = built.keys().next();
    if (built.size > limit && !oldest.done) built.delete(oldest.value);
    return value;
  };
}
