/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class EarlierPageRead {
  public readonly start: number;
  public readonly before: number;
  public readonly ended: Promise<void>;
  private readonly controller: AbortController = new AbortController();
  private readonly endings: (() => void)[] = [];
  private wanting: number = 0;

  public constructor(start: number, before: number) {
    this.start = start;
    this.before = before;
    this.ended = new Promise(resolve => this.endings.push(resolve));
  }

  public get abort(): AbortSignal {
    return this.controller.signal;
  }

  public join(before: number, left: AbortSignal): void {
    if (left.aborted || before <= this.start || before > this.before)
      return;
    this.wanting++;
    left.addEventListener("abort", () => {
      this.wanting--;
      queueMicrotask(() => this.abortUnwanted());
    }, { once: true });
  }

  public end(): void {
    for (const ending of this.endings)
      ending();
  }

  private abortUnwanted(): void {
    if (this.wanting === 0)
      this.controller.abort();
  }
}
