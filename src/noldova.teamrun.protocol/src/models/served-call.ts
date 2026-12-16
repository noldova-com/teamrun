/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ServedCall {
  public readonly tool: string;
  public readonly input: JsonObject;

  public constructor(tool: string, input: JsonObject) {
    ArgumentException.throwIfNullOrWhitespace(tool, Resources.servedToolField);

    this.tool = tool;
    this.input = input;
  }
}
