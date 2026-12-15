/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITimer } from "@noldova/teamrun.core";

export class WorkingRests implements ITimer {
  public work: () => Promise<void> = () => Promise.resolve();

  public now(): number {
    return 0;
  }

  public async delayAsync(): Promise<void> {
    await this.work();
    await new Promise<void>(resolve => setImmediate(resolve));
  }
}
