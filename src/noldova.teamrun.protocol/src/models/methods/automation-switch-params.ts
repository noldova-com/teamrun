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

export class AutomationSwitchParams {
  public readonly automationId: string;
  public readonly isOn: boolean;

  public constructor(automationId: string, isOn: boolean) {
    ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);

    this.automationId = automationId;
    this.isOn = isOn;
  }

  public static fromJson(value: unknown, path?: string): AutomationSwitchParams {
    const reader = JsonReader.fromValue(value, path);
    return new AutomationSwitchParams(reader.readNonBlankString(Resources.automationIdField), reader.readBoolean(Resources.isOnField));
  }

  public toJson(): JsonObject {
    return { [Resources.automationIdField]: this.automationId, [Resources.isOnField]: this.isOn };
  }
}
