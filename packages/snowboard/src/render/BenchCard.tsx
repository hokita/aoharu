import type { BenchPass } from '../core/benchPlan.ts';
import {
  growthText,
  type PassResult,
  passHeadline,
  routeLine,
  slowFrameLine,
} from '../core/benchStats.ts';
import { buildLabel } from '../core/build.ts';
import type { Tier } from '../core/quality.ts';

const STRIP_CEILING_MS = 50;
const ON_TIME_MS = 1000 / 60;
const TWO_FRAMES_MS = 1000 / 30;

const height = (ms: number) => STRIP_CEILING_MS - Math.min(ms, STRIP_CEILING_MS);

function FrameStrip({ strip }: { strip: number[] }) {
  const points = strip.map((ms, slice) => `${slice},${height(ms)}`).join(' ');
  return (
    <svg
      viewBox={`0 0 ${strip.length - 1} ${STRIP_CEILING_MS}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="longest frame per moment of the pass, up to 50 ms"
    >
      <line
        className="on-time"
        x1={0}
        x2={strip.length}
        y1={height(ON_TIME_MS)}
        y2={height(ON_TIME_MS)}
      />
      <line
        className="two-frames"
        x1={0}
        x2={strip.length}
        y1={height(TWO_FRAMES_MS)}
        y2={height(TWO_FRAMES_MS)}
      />
      <polyline points={points} />
    </svg>
  );
}

function PassRow({ result }: { result: PassResult }) {
  const slow = slowFrameLine(result.summary.over33);
  const route = routeLine(result.events);
  return (
    <div className="bench-pass">
      <p>
        <strong>{result.name}</strong> {passHeadline(result)}
        {result.hidden ? ' · screen was off' : ''}
      </p>
      {slow && <p>{slow}</p>}
      {route && <p>{route}</p>}
      <FrameStrip strip={result.strip} />
      {result.baseline && <p>{growthText(result.growth)}</p>}
    </div>
  );
}

type Props = { plan: BenchPass[]; index: number; results: PassResult[]; done: boolean; tier: Tier };

export function BenchCard({ plan, index, results, done, tier }: Props) {
  if (!done) {
    return (
      <p className="bench-progress" role="status">
        bench {index + 1}/{plan.length} · {plan[index]?.name} · keep the screen on
      </p>
    );
  }
  return (
    <section className="bench" aria-labelledby="bench-title">
      <h2 id="bench-title">
        bench · {tier} · {buildLabel(__BUILD__)}
      </h2>
      <p>strips: longest frame over the pass · dashed 16.7 ms · orange 33 ms</p>
      {results.map((result) => (
        <PassRow key={result.name} result={result} />
      ))}
    </section>
  );
}
