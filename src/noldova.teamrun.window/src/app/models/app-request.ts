/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Approval, ApprovalKind, type PermissionDetail, PermissionPayload } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { AppRequestRow } from "./app-request-row";
import { UnseenCharacters } from "./unseen-characters";

export class AppRequest {
  public readonly rows: readonly AppRequestRow[];
  public readonly warnings: readonly string[];

  private constructor(rows: readonly AppRequestRow[], warnings: readonly string[]) {
    this.rows = rows;
    this.warnings = warnings;
  }

  public static of(approval: Approval): AppRequest | null {
    if (approval.kind !== ApprovalKind.Permission || approval.nativeKind !== Resources.controlAppAction)
      return null;
    const { details } = PermissionPayload.fromJson(approval.payload);
    if (details.some(t => Object.isNull(t.value)) || !Resources.appRequestNeededLabels.every(t => details.some(u => u.label === t)))
      return null;
    const isWarning = (detail: PermissionDetail): boolean => detail.label === Resources.appRequestWarningLabel;
    return new AppRequest(details.filter(t => !isWarning(t)).map(t => AppRequest.rowOf(t)), details.filter(t => isWarning(t)).map(t => AppRequest.valueOf(t)));
  }

  private static rowOf(detail: PermissionDetail): AppRequestRow {
    const label = Resources.appRequestLabels.get(detail.label) ?? UnseenCharacters.escapeName(detail.label);
    return new AppRequestRow(label, AppRequest.valueOf(detail), detail.label === Resources.appRequestIdentityLabel);
  }

  private static valueOf(detail: PermissionDetail): string {
    const value = detail.value ?? String.empty;
    const words = Resources.appRequestValues.get(detail.label)?.get(value);
    return words ?? (detail.label === Resources.appRequestReasonLabel ? UnseenCharacters.escape(value) : UnseenCharacters.escapeName(value));
  }
}
