type Entry = { at: number; physics: number; note: string | null };

export type FrameJournal = {
  physics: (ms: number, at: number) => void;
  note: (label: string, at: number) => void;
  between: (from: number, to: number) => { physics: number; notes: string[] };
};

export function createFrameJournal(): FrameJournal {
  let entries: Entry[] = [];
  return {
    physics: (ms, at) => {
      entries.push({ at, physics: ms, note: null });
    },
    note: (label, at) => {
      entries.push({ at, physics: 0, note: label });
    },
    between: (from, to) => {
      const inside = entries.filter((entry) => entry.at >= from && entry.at < to);
      entries = entries.filter((entry) => entry.at >= to);
      const notes = inside.flatMap((entry) => (entry.note === null ? [] : [entry.note]));
      return {
        physics: inside.reduce((sum, entry) => sum + entry.physics, 0),
        notes: [...new Set(notes)],
      };
    },
  };
}
