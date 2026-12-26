/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPreparedUpdates } from "@noldova/teamrun.core";

export class FakePreparedUpdates implements IPreparedUpdates {
  private readonly waits: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly over: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public isUpdating: boolean = false;
  public lastUpdate: number = 0;

  public get waited(): Promise<void> {
    return this.waits.promise;
  }

  public giveUp(): void {
    this.isUpdating = false;
    this.lastUpdate++;
    this.over.resolve();
  }

  public untilUpdateEndsAsync(): Promise<void> {
    this.waits.resolve();
    return this.over.promise;
  }

  public hasRefusedSince(): boolean {
    return false;
  }
}
