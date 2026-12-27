import { canThrow } from '../../lifeDice';
import type { ThrowHooks } from '../die';

export interface TumblingDie {
  show(): void;
  hide(): void;
  startTumble(): void;
  stopTumble(): void;
  throw(roll: number, hooks: ThrowHooks): void;
}

export class Tumble {
  private armedAt = 0;
  private inHand = false;

  constructor(
    private readonly die: TumblingDie,
    private readonly clock: { readonly now: number },
  ) {}

  get active(): boolean {
    return this.inHand;
  }

  start(): void {
    this.inHand = true;
    this.armedAt = this.clock.now;
    this.die.show();
    this.die.startTumble();
  }

  ready(): boolean {
    return canThrow(this.armedAt, this.clock.now);
  }

  cancel(): boolean {
    if (!this.inHand) return false;
    this.inHand = false;
    this.die.stopTumble();
    this.die.hide();
    return true;
  }

  throw(roll: number, hooks: ThrowHooks): void {
    this.inHand = false;
    this.die.throw(roll, hooks);
  }
}
