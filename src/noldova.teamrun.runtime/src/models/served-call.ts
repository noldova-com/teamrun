/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class ServedCall {
  public readonly tool: string;
  public readonly input: JsonObject;

  public constructor(tool: string, input: JsonObject) {
    this.tool = tool;
    this.input = input;
  }
}
