export interface RunTicket<T> {
  next(): void;
  current(): Promise<T>;
}

export function runTicket<T>(start: () => Promise<T>): RunTicket<T> {
  let latest: Promise<T> | null = null;
  return {
    next() {
      latest = start();
      latest.catch(() => {});
    },
    current() {
      return latest ?? Promise.reject(new Error('no run readied'));
    },
  };
}
