/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";
import { Automation, AutomationRule } from "@noldova/teamrun.protocol";

import type { IAutomationChange } from "../interfaces/i-automation-change.js";
import { Resources } from "../resources.js";
import type { AutomationMode } from "./automation-mode.js";

export class StoredAutomation {
  public readonly id: string;
  public readonly rule: AutomationRule;
  public readonly modeLevel: number;
  public readonly modeName: string | null;
  public readonly isOn: boolean;
  public readonly dueAt: number | null;
  public readonly zone: string;
  public readonly ownChatId: string | null;
  public readonly failures: number;
  public readonly note: string | null;

  public constructor(id: string, rule: AutomationRule, modeLevel: number, modeName: string | null, isOn: boolean, dueAt: number | null,
    zone: string, ownChatId: string | null, failures: number, note: string | null) {
    this.id = id;
    this.rule = rule;
    this.modeLevel = modeLevel;
    this.modeName = modeName;
    this.isOn = isOn;
    this.dueAt = dueAt;
    this.zone = zone;
    this.ownChatId = ownChatId;
    this.failures = failures;
    this.note = note;
  }

  public static create(id: string, rule: AutomationRule, mode: AutomationMode, dueAt: number | null, zone: string): StoredAutomation {
    return new StoredAutomation(id, rule, mode.level, mode.name, true, dueAt, zone, null, 0, null);
  }

  public static fromJson(value: unknown): StoredAutomation {
    const reader = JsonReader.fromValue(value);
    return new StoredAutomation(reader.readNonBlankString(Resources.idField), AutomationRule.fromReader(reader.readObject(Resources.ruleField)),
      reader.readInteger(Resources.modeLevelField), reader.readNullableString(Resources.modeNameField), reader.readBoolean(Resources.isOnField),
      reader.readNullableInteger(Resources.dueAtField), reader.readNonBlankString(Resources.zoneField), reader.readNullableString(Resources.ownChatIdField),
      reader.readInteger(Resources.failuresField), reader.readNullableString(Resources.noteField));
  }

  public with(change: IAutomationChange): StoredAutomation {
    return new StoredAutomation(this.id, change.rule ?? this.rule, change.mode?.level ?? this.modeLevel,
      Object.isUndefined(change.mode) ? this.modeName : change.mode.name, change.isOn ?? this.isOn,
      Object.isUndefined(change.dueAt) ? this.dueAt : change.dueAt, change.zone ?? this.zone,
      Object.isUndefined(change.ownChatId) ? this.ownChatId : change.ownChatId, change.failures ?? this.failures,
      Object.isUndefined(change.note) ? this.note : change.note);
  }

  public toAutomation(): Automation {
    return new Automation(this.id, this.rule, this.isOn, !this.isOn || Object.isNull(this.dueAt) ? null : new Date(this.dueAt).toISOString(),
      this.modeName, this.note);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.ruleField]: this.rule.toJson(),
      [Resources.modeLevelField]: this.modeLevel,
      [Resources.modeNameField]: this.modeName,
      [Resources.isOnField]: this.isOn,
      [Resources.dueAtField]: this.dueAt,
      [Resources.zoneField]: this.zone,
      [Resources.ownChatIdField]: this.ownChatId,
      [Resources.failuresField]: this.failures,
      [Resources.noteField]: this.note
    };
  }
}
