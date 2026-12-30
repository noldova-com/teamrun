/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class AutomationIdParams {
  public readonly automationId: string;

  public constructor(automationId: string) {
    ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);

    this.automationId = automationId;
  }

  public static fromJson(value: unknown, path?: string): AutomationIdParams {
    return new AutomationIdParams(JsonReader.fromValue(value, path).readNonBlankString(Resources.automationIdField));
  }

  public toJson(): JsonObject {
    return { [Resources.automationIdField]: this.automationId };
  }
}
