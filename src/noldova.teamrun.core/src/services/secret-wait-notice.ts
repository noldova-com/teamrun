/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ILog } from "../interfaces/i-log.js";
import type { ITimer } from "../interfaces/i-timer.js";
import { Resources } from "../resources.js";
import { NodeTimer } from "./node-timer.js";

export class SecretWaitNotice {
  private readonly tellAsync: (text: string) => Promise<void>;
  private readonly log: ILog | null;
  private readonly timer: ITimer;
  private readonly text: string;
  private isTold: boolean = false;

  public constructor(tellAsync: (text: string) => Promise<void>, log: ILog | null = null, timer: ITimer = new NodeTimer(), platform: string = process.platform) {
    this.tellAsync = tellAsync;
    this.log = log;
    this.timer = timer;
    this.text = Resources.secretWaitingOn(platform);
  }

  public async tellAfterDelayAsync(signal: AbortSignal): Promise<void> {
    if (this.isTold)
      return;
    try {
      await this.timer.delayAsync(Resources.secretWaitDelay, signal);
    }
    catch {
      return;
    }
    if (this.isTold)
      return;
    this.isTold = true;
    try {
      await this.tellAsync(this.text);
    }
    catch (error) {
      this.log?.write(Resources.formatSecretWaitNotTold(Resources.formatFailureKind(error)));
    }
  }
}
