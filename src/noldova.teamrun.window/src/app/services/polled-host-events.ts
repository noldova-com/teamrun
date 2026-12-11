/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IHostEvents } from "../interfaces/i-host-events";

export class PolledHostEvents implements IHostEvents {
  public covers(): boolean {
    return false;
  }

  public watch(): void {
    return;
  }

  public unwatch(): void {
    return;
  }
}
