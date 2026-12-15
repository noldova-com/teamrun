/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ClaudeStopWait {
  private readonly limit: number;
  private timer: NodeJS.Timeout | null = null;

  public constructor(limit: number) {
    this.limit = limit;
  }

  public start(end: () => void): void {
    this.stop();
    this.timer = setTimeout(end, this.limit);
  }

  public stop(): void {
    if (!Object.isNull(this.timer))
      clearTimeout(this.timer);
    this.timer = null;
  }
}
