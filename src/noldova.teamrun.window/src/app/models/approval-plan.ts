/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type Approval, ApprovalKind } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ApprovalPlanStep } from "./approval-plan-step";

export class ApprovalPlan {
  public readonly text: string;
  public readonly steps: readonly ApprovalPlanStep[];

  private constructor(text: string, steps: readonly ApprovalPlanStep[]) {
    this.text = text;
    this.steps = steps;
  }

  public static of(approval: Approval): ApprovalPlan | null {
    const payload = approval.payload;
    if (approval.kind !== ApprovalKind.Plan || !ApprovalPlan.isObject(payload))
      return null;
    const { [Resources.approvalPlanField]: text, [Resources.approvalPlanStepsField]: steps } = payload;
    return Object.isString(text) && !String.isNullOrWhitespace(text) ? new ApprovalPlan(text, ApprovalPlanStep.listOf(steps)) : null;
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
