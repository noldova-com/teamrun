/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PageTime {
  public static readonly shared: PageTime = new PageTime();

  private readonly read: () => number = performance.now.bind(performance);
  private readonly askFrame: (run: () => void) => number = window.requestAnimationFrame.bind(window);
  private readonly askTurn: (run: () => void) => number = window.setTimeout.bind(window);
  private readonly start: (run: () => void, interval: number) => number = window.setInterval.bind(window);
  private readonly end: (timer: number) => void = window.clearInterval.bind(window);

  public now(): number {
    return this.read();
  }

  public onFrame(run: () => void): void {
    this.askFrame(run);
  }

  public onTurn(run: () => void): void {
    this.askTurn(run);
  }

  public repeat(run: () => void, interval: number): () => void {
    const timer = this.start(run, interval);
    return () => this.end(timer);
  }
}
