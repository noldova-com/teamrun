/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalStatus, PermissionDetail, PermissionDetailKind, PermissionPayload, PermissionRisk } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class AppAsk {
  public static readonly PROGRAM: string = "C:\\Program Files\\Trail Notes\\TrailNotes.exe";

  public static details(tier: string, publisher: string | null, reason: string = "Read the notes."): readonly PermissionDetail[] {
    return [
      AppAsk.detail("app", "Trail Notes"),
      AppAsk.detail("identity", AppAsk.PROGRAM),
      ...Object.isNull(publisher) ? [] : [AppAsk.detail("publisher", publisher)],
      AppAsk.detail("tier", tier),
      new PermissionDetail("reason", PermissionDetailKind.AgentText, reason)
    ];
  }

  public static detail(label: string, value: string): PermissionDetail {
    return new PermissionDetail(label, PermissionDetailKind.Text, value);
  }

  public static approval(details: readonly PermissionDetail[], nativeKind: string = "computer-use.controlApp", kind: ApprovalKind = ApprovalKind.Permission): Approval {
    return new Approval("ap1", "m2", kind, nativeKind, "Let this conversation control an app",
      new PermissionPayload("computer-use", AppAsk.PROGRAM, PermissionRisk.High, details).toJson(), SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);
  }
}
