/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SharedSteps } from "@noldova/teamrun.core";

export class HeldTurn implements Disposable {
  public readonly reached: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly gate: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly joinAsync: typeof SharedSteps.joinAsync = SharedSteps.joinAsync;

  public constructor() {
    SharedSteps.joinAsync = async messages => {
      SharedSteps.joinAsync = this.joinAsync;
      this.reached.resolve();
      await this.gate.promise;
      await SharedSteps.joinAsync(messages);
    };
  }

  public release(): void {
    this.gate.resolve();
  }

  public [Symbol.dispose](): void {
    SharedSteps.joinAsync = this.joinAsync;
    this.release();
  }
}
