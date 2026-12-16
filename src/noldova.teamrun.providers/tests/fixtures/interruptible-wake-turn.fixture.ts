/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { WakeTurn } from "@noldova/teamrun.core";

export class InterruptibleWakeTurn extends WakeTurn {
  private readonly interruptible: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public constructor() {
    super({});
  }

  public interruptibleAsync(): Promise<void> {
    return this.interruptible.promise;
  }

  public override onInterrupt(interrupt: () => void): void {
    super.onInterrupt(interrupt);
    this.interruptible.resolve();
  }
}
