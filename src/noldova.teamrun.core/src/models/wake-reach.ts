/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Provider } from "@noldova/teamrun.protocol";

export class WakeReach {
  public readonly readOnly: boolean;
  public readonly provider: Provider | null;
  public readonly sharedServers: readonly string[];

  public constructor(readOnly: boolean, provider: Provider | null, sharedServers: readonly string[]) {
    this.readOnly = readOnly;
    this.provider = provider;
    this.sharedServers = [...sharedServers];
  }
}
