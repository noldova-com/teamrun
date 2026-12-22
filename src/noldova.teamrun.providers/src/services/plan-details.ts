/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { TurnDetail } from "@noldova/teamrun.core";
import { ApprovalOption, ApprovalOutcome, ApprovalScope, DetailKind, PlanStep, type PlanStepStatus, ReplyPlan } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class PlanDetails {
  public static step(text: unknown, status: PlanStepStatus, activeText: unknown): PlanStep | null {
    if (!Object.isString(text) || String.isNullOrWhitespace(text))
      return null;
    return new PlanStep(text, status, Object.isString(activeText) && !String.isNullOrWhitespace(activeText) ? activeText : null);
  }

  public static statusOf(statuses: Readonly<Record<string, PlanStepStatus>>, status: unknown, fallback: PlanStepStatus): PlanStepStatus {
    return Object.isString(status) && Object.hasOwn(statuses, status) ? statuses[status]! : fallback;
  }

  public static detail(steps: readonly (PlanStep | null)[], explanation: JsonValue | undefined, id: string): TurnDetail {
    const plan = new ReplyPlan(steps.filter(t => !Object.isNull(t)), Object.isString(explanation) ? explanation : null);
    return new TurnDetail(DetailKind.Plan, Resources.formatPlanDetail(plan.completedCount, plan.steps.length), plan.toJson(), id);
  }

  public static text(text: unknown, rejected: boolean = false, approved: boolean = false): TurnDetail | null {
    if (!Object.isString(text) || String.isNullOrWhitespace(text))
      return null;
    const plan = new ReplyPlan([], null, text, rejected, approved);
    return new TurnDetail(DetailKind.Plan, plan.title!, plan.toJson(), Resources.planTextDetailId);
  }

  public static further(request: JsonObject | readonly JsonValue[], ownFields: readonly string[]): JsonObject {
    const rest = PlanDetails.without(request, ownFields);
    return Object.keys(rest).length === 0 ? {} : { [Resources.inputField]: rest };
  }

  public static without(fields: JsonObject | readonly JsonValue[], names: readonly string[]): JsonObject {
    return Object.fromEntries(Object.entries(fields).filter(([name]) => !names.includes(name)));
  }

  public static decisions(approveId: string, keepId: string): readonly ApprovalOption[] {
    return [new ApprovalOption(approveId, Resources.approvePlanLabel, ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(keepId, Resources.keepPlanningLabel, ApprovalOutcome.Denied, ApprovalScope.Once)];
  }
}
