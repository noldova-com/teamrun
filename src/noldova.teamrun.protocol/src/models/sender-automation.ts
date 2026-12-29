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

import { Resources } from "../resources.js";

export class SenderAutomation {
  public readonly automationId: string;
  public readonly modeLevel: number;

  public constructor(automationId: string, modeLevel: number) {
    ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);
    if (!Number.isInteger(modeLevel) || modeLevel < 0)
      throw new ArgumentException(Resources.automationLevelInvalid, Resources.modeLevelField);

    this.automationId = automationId;
    this.modeLevel = modeLevel;
  }

  public static fromReader(reader: JsonReader): SenderAutomation {
    return new SenderAutomation(reader.readNonBlankString(Resources.automationIdField), reader.readInteger(Resources.modeLevelField));
  }

  public toJson(): JsonObject {
    return { [Resources.automationIdField]: this.automationId, [Resources.modeLevelField]: this.modeLevel };
  }
}
