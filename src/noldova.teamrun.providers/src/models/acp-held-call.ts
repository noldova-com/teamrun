/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class AcpHeldCall {
  public readonly id: string;
  public readonly tool: JsonObject;
  public readonly name: string | null;

  public constructor(id: string, tool: JsonObject, name: string | null) {
    this.id = id;
    this.tool = tool;
    this.name = name;
  }
}
