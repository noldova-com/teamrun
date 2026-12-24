/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBackgroundSaves } from "@noldova/desktop.runtime";

export class MemoryBackgroundSaves implements IBackgroundSaves {
  private readonly isInTransaction: () => boolean;

  public isStarted: boolean = false;
  public startFailure: Error | null = null;
  public flushes: number = 0;
  public failures: number = 0;
  public flush: Promise<void> = Promise.resolve();
  public ready: Promise<void> = Promise.resolve();

  public constructor(isInTransaction: () => boolean) {
    this.isInTransaction = isInTransaction;
  }

  public start(): void {
    if (!Object.isNull(this.startFailure))
      throw this.startFailure;
    this.isStarted = true;
  }

  public readyAsync(): Promise<void> {
    return this.ready;
  }

  public savedAsync(): Promise<void> {
    this.flushes += 1;
    const saved = this.answerAsync();
    saved.catch(() => undefined);
    return saved;
  }

  public eraseDeletedAsync(): Promise<never> {
    return Promise.reject(new Error("This double erases nothing."));
  }

  private answerAsync(): Promise<void> {
    if (this.isInTransaction())
      return Promise.reject(new Error("The change's transaction is still open."));
    if (this.failures === 0)
      return this.flush;
    this.failures -= 1;
    return Promise.reject(new Error("The disk is full."));
  }
}
