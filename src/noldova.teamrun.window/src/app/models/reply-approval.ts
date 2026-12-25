/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Approval } from "@noldova/teamrun.protocol";
import type { PermissionRequest } from "@noldova/ui.components.angular";

import type { AppRequest } from "./app-request";
import type { ApprovalAnswer } from "./approval-answer";
import type { ApprovalPlan } from "./approval-plan";

export class ReplyApproval {
  public readonly approval: Approval;
  public readonly answer: ApprovalAnswer | null;
  public readonly request: PermissionRequest | null;
  public readonly plan: ApprovalPlan | null;
  public readonly app: AppRequest | null;

  public constructor(approval: Approval, answer: ApprovalAnswer | null, request: PermissionRequest | null, plan: ApprovalPlan | null = null,
    app: AppRequest | null = null) {
    this.approval = approval;
    this.answer = answer;
    this.request = request;
    this.plan = plan;
    this.app = app;
  }
}
