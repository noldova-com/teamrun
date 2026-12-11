/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Provider } from "@noldova/teamrun.protocol";

import type { SharedMcpSelection } from "./shared-mcp-selection.js";

export class LaunchServers {
  public readonly provider: Provider | null;
  public readonly shared: SharedMcpSelection;

  public constructor(provider: Provider | null, shared: SharedMcpSelection) {
    this.provider = provider;
    this.shared = shared;
  }
}
