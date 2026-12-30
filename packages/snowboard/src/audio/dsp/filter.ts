import { SAMPLE_RATE } from '../theory.ts';

const MAX_CUTOFF = SAMPLE_RATE * 0.45;

export class Svf {
  low = 0;
  band = 0;
  high = 0;
  private state1 = 0;
  private state2 = 0;

  run(input: number, cutoff: number, damping: number): void {
    const g = Math.tan((Math.PI * Math.min(cutoff, MAX_CUTOFF)) / SAMPLE_RATE);
    const a1 = 1 / (1 + g * (g + damping));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = input - this.state2;
    const v1 = a1 * this.state1 + a2 * v3;
    const v2 = this.state2 + a2 * this.state1 + a3 * v3;
    this.state1 = 2 * v1 - this.state1;
    this.state2 = 2 * v2 - this.state2;
    this.low = v2;
    this.band = v1;
    this.high = input - damping * v1 - v2;
  }
}

export class OnePole {
  private value = 0;
  private readonly coefficient: number;

  constructor(coefficient: number) {
    this.coefficient = coefficient;
  }

  run(input: number): number {
    this.value += this.coefficient * (input - this.value);
    return this.value;
  }
}
