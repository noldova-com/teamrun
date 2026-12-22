/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import { PlanStepStatus } from "@noldova/teamrun.protocol";

import type { IAcpPlanReader } from "../../interfaces/i-acp-plan.reader.js";
import { AcpPlan } from "../../models/acp-plan.js";
import { Resources } from "../../resources.js";
import { PlanDetails } from "../plan-details.js";

export class CursorPlanReader implements IAcpPlanReader {
  public readonly methods: readonly string[] = Resources.cursorCreatePlanMethods;
  public readonly nativeKind: string = Resources.cursorCreatePlanTool;
  public readonly leavesPlan: boolean = false;

  public read(params: JsonReader): AcpPlan {
    const phases = params.hasField(Resources.cursorPhasesField) ? params.readObjectArray(Resources.cursorPhasesField) : [];
    const todos = [params, ...phases].flatMap(t => t.hasField(Resources.cursorTodosField) ? t.readObjectArray(Resources.cursorTodosField) : []);
    const steps = todos.map(t => PlanDetails.step(t.toJson()[Resources.contentField],
      PlanDetails.statusOf(Resources.acpPlanStatuses, t.toJson()[Resources.statusField], PlanStepStatus.Pending), undefined));
    const shown = [...CursorPlanReader.stepsOf(params), ...phases.flatMap(t =>
      CursorPlanReader.stepOf(t.toJson(), Resources.nameField, Resources.cursorPhaseOwnFields, CursorPlanReader.stepsOf(t)))];
    return new AcpPlan(params.readNonBlankString(Resources.planField), steps.filter(t => !Object.isNull(t)), {
      ...shown.length === 0 ? {} : { [Resources.planStepsLabel]: shown },
      ...PlanDetails.further(params.toJson(), [...Resources.planRequestOwnFields, Resources.cursorTodosField, Resources.cursorPhasesField])
    });
  }

  public reply(_params: JsonReader, approved: boolean | null): JsonObject {
    const outcome = Object.isNull(approved) ? Resources.acpCancelled : approved ? Resources.cursorAcceptedOutcome : Resources.cursorRejectedOutcome;
    return { [Resources.cursorOutcomeField]: { [Resources.cursorOutcomeField]: outcome } };
  }

  private static stepsOf(holder: JsonReader): readonly JsonObject[] {
    const todos = holder.hasField(Resources.cursorTodosField) ? holder.readObjectArray(Resources.cursorTodosField) : [];
    return todos.flatMap(t => CursorPlanReader.stepOf(t.toJson(), Resources.contentField, Resources.cursorToDoOwnFields, []));
  }

  private static stepOf(fields: JsonObject, textField: string, ownFields: readonly string[], steps: readonly JsonObject[]): readonly JsonObject[] {
    const { [textField]: text = null, [Resources.statusField]: status } = fields;
    const isText = Object.isString(text);
    const words = isText && !String.isNullOrWhitespace(text) ? text.trim().split(Resources.planStepLineBreak) : [];
    const rest = { ...isText || Object.isNull(text) ? {} : { [textField]: text }, ...PlanDetails.without(fields, ownFields) };
    const [first, ...details] = [...words, ...Object.entries(rest).map(([name, value]) => Resources.formatPlanStepField(name, value))];
    if (Object.isUndefined(first))
      return steps;
    const isStanding = words.length > 0 && ownFields.includes(Resources.statusField) && Object.isString(status) && !String.isNullOrWhitespace(status)
      && status !== Resources.cursorPendingStatus;
    return [{
      [Resources.planStepTextField]: first,
      ...details.length === 0 ? {} : { [Resources.planStepDetailsField]: details.join(Resources.lineSeparator) },
      ...isStanding ? { [Resources.planStepStateField]: Resources.formatPlanStepState(status) } : {},
      ...steps.length === 0 ? {} : { [Resources.planStepStepsField]: steps }
    }];
  }
}
