export interface VisitToken {
  live(): boolean;
  readonly signal: AbortSignal;
}

export class SceneVisit {
  private current = 0;
  private controller = new AbortController();

  begin(): void {
    this.current += 1;
    this.controller = new AbortController();
  }

  end(): void {
    this.current += 1;
    this.controller.abort();
  }

  token(): VisitToken {
    const mine = this.current;
    return { live: () => mine === this.current, signal: this.controller.signal };
  }
}
