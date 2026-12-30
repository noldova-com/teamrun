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
import { AutomationModeLevel } from "./automation-mode-level.js";
import { AutomationOffer } from "./automation-offer.js";
import { AutomationRule } from "./automation-rule.js";

export class Automation {
  public readonly id: string;
  public readonly rule: AutomationRule;
  public readonly isOn: boolean;
  public readonly nextAt: string | null;
  public readonly modeName: string | null;
  public readonly note: string | null;
  public readonly offer: AutomationOffer | null;
  public readonly mode: AutomationModeLevel | null;

  public constructor(id: string, rule: AutomationRule, isOn: boolean, nextAt: string | null, modeName: string | null, note: string | null,
    offer: AutomationOffer | null = null, mode: AutomationModeLevel | null = null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);

    this.id = id;
    this.rule = rule;
    this.isOn = isOn;
    this.nextAt = nextAt;
    this.modeName = modeName;
    this.note = note;
    this.offer = offer;
    this.mode = mode;
  }

  public static fromReader(reader: JsonReader): Automation {
    return new Automation(reader.readNonBlankString(Resources.idField), AutomationRule.fromReader(reader.readObject(Resources.ruleField)),
      reader.readBoolean(Resources.isOnField), reader.readNullableString(Resources.nextAtField), reader.readNullableString(Resources.modeNameField),
      reader.readNullableString(Resources.noteField),
      reader.hasField(Resources.offerField) ? AutomationOffer.fromReader(reader.readObject(Resources.offerField)) : null,
      reader.hasField(Resources.modeField) ? AutomationModeLevel.fromReader(reader.readObject(Resources.modeField)) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.ruleField]: this.rule.toJson(),
      [Resources.isOnField]: this.isOn,
      [Resources.nextAtField]: this.nextAt,
      [Resources.modeNameField]: this.modeName,
      [Resources.noteField]: this.note,
      ...Object.isNull(this.offer) ? {} : { [Resources.offerField]: this.offer.toJson() },
      ...Object.isNull(this.mode) ? {} : { [Resources.modeField]: this.mode.toJson() }
    };
  }
}
