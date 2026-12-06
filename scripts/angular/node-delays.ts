/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setTimeout as delay } from "node:timers/promises";

import type { IDelays } from "./interfaces/i-delays.ts";

export class NodeDelays implements IDelays {
  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    return delay(milliseconds, undefined, { signal, ref: false });
  }
}
