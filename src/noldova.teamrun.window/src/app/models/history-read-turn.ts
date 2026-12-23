/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HistoryReadTurn {
  public readonly start: number;
  public readonly abort: AbortSignal;
  public readonly isAsked: () => boolean;
  public readonly taken: Promise<boolean>;
  private readonly answers: ((isTaken: boolean) => void)[] = [];

  public constructor(start: number, abort: AbortSignal, isAsked: () => boolean) {
    this.start = start;
    this.abort = abort;
    this.isAsked = isAsked;
    this.taken = new Promise<boolean>(resolve => this.answers.push(resolve));
  }

  public give(isTaken: boolean): void {
    for (const answer of this.answers)
      answer(isTaken);
  }
}
