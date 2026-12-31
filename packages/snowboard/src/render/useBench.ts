import { useCallback, useState } from 'react';

import { benchPlan } from '../core/benchPlan.ts';
import { benchInput } from '../core/benchRide.ts';
import type { PassResult } from '../core/benchStats.ts';

export function useBench(search: string, restart: () => void) {
  const [plan] = useState(() => benchPlan(search));
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState(benchInput);
  const [results, setResults] = useState<PassResult[]>([]);
  const [begun, setBegun] = useState(false);
  const pass = plan?.[index] ?? null;
  const done = plan !== null && results.length === plan.length;

  const begin = useCallback(() => {
    if (!plan || begun) return;
    setBegun(true);
    setInput(benchInput());
    restart();
  }, [plan, begun, restart]);

  const passDone = useCallback(
    (result: PassResult) => {
      setResults((before) => [...before, result]);
      if (!plan || index + 1 >= plan.length) return;
      setIndex(index + 1);
      setInput(benchInput());
      restart();
    },
    [plan, index, restart],
  );

  return { plan, pass, index, input, results, done, begun, begin, passDone };
}
