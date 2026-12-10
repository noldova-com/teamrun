/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SharedMcpServerDefinition } from "@noldova/teamrun.protocol";

export class SharedMcpRead {
  public readonly definition: SharedMcpServerDefinition;
  public readonly values: ReadonlyMap<string, string>;
  public readonly reason: string | null;

  public constructor(definition: SharedMcpServerDefinition, values: ReadonlyMap<string, string>, reason: string | null) {
    this.definition = definition;
    this.values = values;
    this.reason = reason;
  }
}
