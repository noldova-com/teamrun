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
import { AutomationModeLevel } from "../automation-mode-level.js";
import { AutomationRule } from "../automation-rule.js";

export class AutomationSaveParams {
  public readonly automationId: string | null;
  public readonly rule: AutomationRule;
  public readonly openedMode: AutomationModeLevel | null;
  public readonly shownMode: AutomationModeLevel | null;

  public constructor(automationId: string | null, rule: AutomationRule, openedMode: AutomationModeLevel | null, shownMode: AutomationModeLevel | null) {
    if (!Object.isNull(automationId))
      ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);

    this.automationId = automationId;
    this.rule = rule;
    this.openedMode = openedMode;
    this.shownMode = shownMode;
  }

  public static fromJson(value: unknown, path?: string): AutomationSaveParams {
    const reader = JsonReader.fromValue(value, path);
    return new AutomationSaveParams(reader.readNullableString(Resources.automationIdField), AutomationRule.fromReader(reader.readObject(Resources.ruleField)),
      AutomationSaveParams.modeOf(reader, Resources.openedModeField), AutomationSaveParams.modeOf(reader, Resources.shownModeField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.automationIdField]: this.automationId,
      [Resources.ruleField]: this.rule.toJson(),
      ...Object.isNull(this.openedMode) ? {} : { [Resources.openedModeField]: this.openedMode.toJson() },
      ...Object.isNull(this.shownMode) ? {} : { [Resources.shownModeField]: this.shownMode.toJson() }
    };
  }

  private static modeOf(reader: JsonReader, field: string): AutomationModeLevel | null {
    return reader.hasField(field) ? AutomationModeLevel.fromReader(reader.readObject(field)) : null;
  }
}
