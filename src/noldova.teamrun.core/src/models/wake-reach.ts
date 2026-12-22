/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Provider, SharedMcpServerDefinition } from "@noldova/teamrun.protocol";

import { SharedMcpValues } from "./shared-mcp-values.js";

export class WakeReach {
  public readonly readOnly: boolean;
  public readonly provider: Provider | null;
  public readonly sharedServers: readonly SharedMcpServerDefinition[];
  public readonly sharedValues: SharedMcpValues;

  public constructor(readOnly: boolean, provider: Provider | null, sharedServers: readonly SharedMcpServerDefinition[],
    sharedValues: SharedMcpValues = SharedMcpValues.none) {
    this.readOnly = readOnly;
    this.provider = provider;
    this.sharedServers = [...sharedServers];
    this.sharedValues = sharedValues;
  }
}
