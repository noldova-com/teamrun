/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PiKeyEntry } from "./pi-key-entry.js";

export class PiKeyHold {
  public readonly ready: Promise<PiKeyEntry | null>;
  public count: number = 1;

  public constructor(ready: Promise<PiKeyEntry | null>) {
    this.ready = ready;
  }
}
