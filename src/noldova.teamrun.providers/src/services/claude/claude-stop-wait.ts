/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class ClaudeStopWait {
  private readonly limit: number;
  private timer: NodeJS.Timeout | null = null;
  private followed: AbortController = new AbortController();

  public constructor(limit: number) {
    this.limit = limit;
  }

  public follow(signal: AbortSignal, end: () => void): void {
    this.stop();
    signal.addEventListener(Resources.abortEvent, () => this.start(end), { once: true, signal: this.followed.signal });
  }

  public start(end: () => void): void {
    this.stop();
    this.timer = setTimeout(end, this.limit);
  }

  public stop(): void {
    if (!Object.isNull(this.timer))
      clearTimeout(this.timer);
    this.timer = null;
    this.followed.abort();
    this.followed = new AbortController();
  }
}
