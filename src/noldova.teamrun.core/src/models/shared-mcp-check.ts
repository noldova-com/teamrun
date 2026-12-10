/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SharedMcpVariable } from "@noldova/teamrun.protocol";

import type { SharedMcpRefusal } from "./shared-mcp-refusal.js";

export class SharedMcpCheck {
  public readonly variables: readonly SharedMcpVariable[];
  public readonly refusal: SharedMcpRefusal | null;

  public constructor(variables: readonly SharedMcpVariable[], refusal: SharedMcpRefusal | null) {
    this.variables = variables;
    this.refusal = refusal;
  }
}
