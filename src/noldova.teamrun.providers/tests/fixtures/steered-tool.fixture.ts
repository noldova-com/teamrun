/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class SteeredTool {
  public readonly id: string;
  public readonly name: string;
  public readonly input: JsonObject;

  public constructor(id: string, name: string, input: JsonObject = {}) {
    this.id = id;
    this.name = name;
    this.input = input;
  }
}
