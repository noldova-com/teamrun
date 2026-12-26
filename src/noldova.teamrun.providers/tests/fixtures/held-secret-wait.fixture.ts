/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources, SecretWait, SecretWaitNotice } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

export class HeldSecretWait {
  public readonly told: string[] = [];
  public readonly wait: SecretWait;
  private readonly timer: ManualTimer = new ManualTimer();
  private readonly stopping: AbortController = new AbortController();

  public constructor() {
    this.wait = new SecretWait(this.stopping.signal, new SecretWaitNotice(t => {
      this.told.push(t);
      return Promise.resolve();
    }, null, this.timer, "linux"));
  }

  public get signal(): AbortSignal {
    return this.stopping.signal;
  }

  public get pending(): number {
    return this.timer.pending;
  }

  public async tellAsync(): Promise<void> {
    this.timer.advance(Resources.secretWaitDelay);
    await new Promise<void>(resolve => setImmediate(resolve));
  }

  public stop(): void {
    this.stopping.abort();
  }
}
