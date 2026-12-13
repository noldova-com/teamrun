/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Provider } from "@noldova/teamrun.protocol";

import type { PiKeyEntry } from "./pi-key-entry.js";

export class PiKeyHold {
  public readonly key: string;
  public readonly provider: Provider;
  public readonly ready: Promise<PiKeyEntry | null>;
  public count: number = 1;

  public constructor(key: string, provider: Provider, ready: Promise<PiKeyEntry | null>) {
    this.key = key;
    this.provider = provider;
    this.ready = ready;
  }
}
