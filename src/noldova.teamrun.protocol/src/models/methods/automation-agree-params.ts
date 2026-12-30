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

export class AutomationAgreeParams {
  public readonly automationId: string;
  public readonly offerKey: string;

  public constructor(automationId: string, offerKey: string) {
    ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);
    ArgumentException.throwIfNullOrWhitespace(offerKey, Resources.offerKeyField);

    this.automationId = automationId;
    this.offerKey = offerKey;
  }

  public static fromJson(value: unknown, path?: string): AutomationAgreeParams {
    const reader = JsonReader.fromValue(value, path);
    return new AutomationAgreeParams(reader.readNonBlankString(Resources.automationIdField), reader.readNonBlankString(Resources.offerKeyField));
  }

  public toJson(): JsonObject {
    return { [Resources.automationIdField]: this.automationId, [Resources.offerKeyField]: this.offerKey };
  }
}
