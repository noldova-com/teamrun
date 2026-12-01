/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TrackedWork {
  public readonly settled: Promise<void>;
  private isSettled: boolean = false;

  public constructor(work: Promise<void>) {
    this.settled = work.then(() => {
      this.isSettled = true;
    });
  }

  public isDone(): boolean {
    return this.isSettled;
  }
}
