type Data = Record<string, unknown>;

export interface MemoryRef {
  path: string;
  id: string;
  collection(name: string): { doc(id?: string): MemoryRef };
}

interface Snapshot {
  exists: boolean;
  id: string;
  data(): Data | undefined;
}

let autoId = 0;

function refAt(path: string): MemoryRef {
  return {
    path,
    id: path.slice(path.lastIndexOf('/') + 1),
    collection: (name) => ({ doc: (id) => refAt(`${path}/${name}/${id ?? `auto${++autoId}`}`) }),
  };
}

export function memoryFirestore() {
  const docs = new Map<string, Data>();
  const snapshot = (ref: MemoryRef): Snapshot => ({
    exists: docs.has(ref.path),
    id: ref.id,
    data: () => docs.get(ref.path),
  });

  async function runTransaction<T>(fn: (tx: ReturnType<typeof transaction>['tx']) => Promise<T>) {
    const { tx, commit } = transaction();
    const result = await fn(tx);
    commit();
    return result;
  }

  function transaction() {
    const writes: Array<() => void> = [];
    const tx = {
      get: async (ref: MemoryRef) => snapshot(ref),
      set: (ref: MemoryRef, data: Data) => {
        writes.push(() => docs.set(ref.path, data));
      },
      create: (ref: MemoryRef, data: Data) => {
        if (docs.has(ref.path)) throw new Error(`already exists: ${ref.path}`);
        writes.push(() => docs.set(ref.path, data));
      },
      update: (ref: MemoryRef, data: Data) => {
        writes.push(() => {
          const current = docs.get(ref.path);
          if (current === undefined) throw new Error(`missing: ${ref.path}`);
          docs.set(ref.path, { ...current, ...data });
        });
      },
      delete: (ref: MemoryRef) => {
        writes.push(() => docs.delete(ref.path));
      },
    };
    const commit = () => {
      for (const write of writes) write();
    };
    return { tx, commit };
  }

  return {
    docs,
    db: {
      collection: (name: string) => ({
        doc: (id?: string) => refAt(`${name}/${id ?? `auto${++autoId}`}`),
      }),
      runTransaction,
    },
  };
}
