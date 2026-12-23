/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBackgroundSaves } from "@noldova/desktop.runtime";

export class HeldDiskSaves implements IBackgroundSaves {
  private readonly flush: () => void;
  private gate: PromiseWithResolvers<void> | null = null;
  private waited: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public isFailing: boolean = false;
  public asks: number = 0;
  public ready: Promise<void> = Promise.resolve();

  public constructor(flush: () => void) {
    this.flush = flush;
  }

  public start(): void {
    this.flush();
  }

  public readyAsync(): Promise<void> {
    return this.ready;
  }

  public savedAsync(): Promise<void> {
    const saved = this.saveAsync();
    saved.catch(() => undefined);
    return saved;
  }

  public hold(): void {
    this.gate = Promise.withResolvers<void>();
    this.waited = Promise.withResolvers<void>();
  }

  public whenWaitedForAsync(): Promise<void> {
    return this.waited.promise;
  }

  public release(): void {
    this.gate?.resolve();
    this.gate = null;
  }

  private async saveAsync(): Promise<void> {
    this.asks += 1;
    this.waited.resolve();
    if (this.isFailing)
      throw new Error("The disk failed.");
    if (!Object.isNull(this.gate))
      await this.gate.promise;
    this.flush();
  }
}
