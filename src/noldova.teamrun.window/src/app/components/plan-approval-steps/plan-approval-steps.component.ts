/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type InputSignal, input } from "@angular/core";

import type { ApprovalPlanStep } from "../../models/approval-plan-step";

@Component({
  selector: "nol-teamrun-plan-approval-steps",
  templateUrl: "./plan-approval-steps.component.html",
  styleUrl: "./plan-approval-steps.component.css"
})
export class PlanApprovalStepsComponent {
  public readonly steps: InputSignal<readonly ApprovalPlanStep[]> = input.required<readonly ApprovalPlanStep[]>();
}
