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
import { AutomationRule } from "../automation-rule.js";

export class AutomationSaveParams {
  public readonly automationId: string | null;
  public readonly rule: AutomationRule;

  public constructor(automationId: string | null, rule: AutomationRule) {
    if (!Object.isNull(automationId))
      ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);

    this.automationId = automationId;
    this.rule = rule;
  }

  public static fromJson(value: unknown, path?: string): AutomationSaveParams {
    const reader = JsonReader.fromValue(value, path);
    return new AutomationSaveParams(reader.readNullableString(Resources.automationIdField), AutomationRule.fromReader(reader.readObject(Resources.ruleField)));
  }

  public toJson(): JsonObject {
    return { [Resources.automationIdField]: this.automationId, [Resources.ruleField]: this.rule.toJson() };
  }
}
