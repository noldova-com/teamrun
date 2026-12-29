/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class HeldRead {
  private readonly arrival: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly gate: PromiseWithResolvers<void> = Promise.withResolvers();

  public get reached(): Promise<void> {
    return this.arrival.promise;
  }

  public release(): void {
    this.gate.resolve();
  }

  public enterAsync(): Promise<void> {
    this.arrival.resolve();
    return this.gate.promise;
  }
}
