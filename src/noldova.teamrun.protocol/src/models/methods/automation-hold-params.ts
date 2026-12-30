/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class AutomationHoldParams {
  public readonly isHeld: boolean;

  public constructor(isHeld: boolean) {
    this.isHeld = isHeld;
  }

  public static fromJson(value: unknown, path?: string): AutomationHoldParams {
    return new AutomationHoldParams(JsonReader.fromValue(value, path).readBoolean(Resources.isHeldField));
  }

  public toJson(): JsonObject {
    return { [Resources.isHeldField]: this.isHeld };
  }
}
