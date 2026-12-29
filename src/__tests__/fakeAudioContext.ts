class FakeParam {
  readonly events: { kind: 'set' | 'ramp' | 'target'; value: number; time: number }[] = [];

  setValueAtTime(value: number, time: number): this {
    this.events.push({ kind: 'set', value, time });
    return this;
  }

  setTargetAtTime(value: number, time: number): this {
    this.events.push({ kind: 'target', value, time });
    return this;
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    if (value <= 0) throw new RangeError('exponential ramp to zero');
    this.events.push({ kind: 'ramp', value, time });
    return this;
  }
}

class FakeNode {
  disconnected = false;

  connect(destination: FakeNode): FakeNode {
    return destination;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeOscillator extends FakeNode {
  type = 'sine';
  readonly frequency = new FakeParam();
  started: number | null = null;
  stopped: number | null = null;

  start(time: number): void {
    this.started = time;
  }
  stop(time: number): void {
    this.stopped = time;
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

class FakeFilter extends FakeNode {
  type = 'lowpass';
  readonly frequency = { value: 0 };
  readonly Q = { value: 0 };
}

class FakeBufferSource extends FakeNode {
  buffer: { length: number } | null = null;
  loop = false;
  started: number | null = null;
  stopped: number | null = null;

  start(time = 0): void {
    this.started = time;
  }
  stop(time = 0): void {
    this.stopped = time;
  }
}

export class FakeAudioContext {
  static last: FakeAudioContext | null = null;

  state = 'running';
  currentTime = 12.5;
  readonly destination = new FakeNode();
  readonly oscillators: FakeOscillator[] = [];
  readonly gains: FakeGain[] = [];

  constructor() {
    FakeAudioContext.last = this;
  }

  createOscillator(): FakeOscillator {
    const osc = new FakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }

  readonly sources: FakeBufferSource[] = [];
  readonly sampleRate = 48000;

  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { length, getChannelData: () => data };
  }

  createBufferSource(): FakeBufferSource {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }

  createBiquadFilter(): FakeFilter {
    return new FakeFilter();
  }

  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
}
