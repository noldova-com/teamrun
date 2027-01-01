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
import { Automation } from "../automation.js";
import { AutomationRun } from "../automation-run.js";

export class AutomationsPayload {
  public readonly automations: readonly Automation[];
  public readonly runs: readonly AutomationRun[];
  public readonly isHeld: boolean;
  public readonly areAgentsStopped: boolean;
  public readonly isHoldUnsaved: boolean;
  public readonly isHoldLostOnClose: boolean;
  public readonly isHoldUnknown: boolean;

  public constructor(automations: readonly Automation[], runs: readonly AutomationRun[], isHeld: boolean, areAgentsStopped: boolean = false,
    isHoldUnsaved: boolean = false, isHoldLostOnClose: boolean = false, isHoldUnknown: boolean = false) {
    if (new Set(automations.map(t => t.id)).size !== automations.length)
      throw new ArgumentException(Resources.automationTwice, Resources.automationsField);

    this.automations = [...automations];
    this.runs = [...runs];
    this.isHeld = isHeld;
    this.areAgentsStopped = areAgentsStopped;
    this.isHoldUnsaved = isHoldUnsaved;
    this.isHoldLostOnClose = isHoldLostOnClose;
    this.isHoldUnknown = isHoldUnknown;
  }

  public static fromJson(value: unknown, path?: string): AutomationsPayload {
    const reader = JsonReader.fromValue(value, path);
    return new AutomationsPayload(reader.readObjectArray(Resources.automationsField).map(t => Automation.fromReader(t)),
      reader.readObjectArray(Resources.runsField).map(t => AutomationRun.fromReader(t)), reader.readBoolean(Resources.isHeldField),
      reader.readBoolean(Resources.areAgentsStoppedField), reader.readBoolean(Resources.isHoldUnsavedField),
      reader.readBoolean(Resources.isHoldLostOnCloseField), reader.readBoolean(Resources.isHoldUnknownField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.automationsField]: this.automations.map(t => t.toJson()),
      [Resources.runsField]: this.runs.map(t => t.toJson()),
      [Resources.isHeldField]: this.isHeld,
      [Resources.areAgentsStoppedField]: this.areAgentsStopped,
      [Resources.isHoldUnsavedField]: this.isHoldUnsaved,
      [Resources.isHoldLostOnCloseField]: this.isHoldLostOnClose,
      [Resources.isHoldUnknownField]: this.isHoldUnknown
    };
  }
}
