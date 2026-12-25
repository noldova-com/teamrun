/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Approval, ApprovalKind, PermissionPayload } from "@noldova/teamrun.protocol";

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
    if (!Resources.appRequestNeededLabels.every(t => details.some(u => u.label === t)))
      return null;
    const rows: AppRequestRow[] = [];
    const warnings: string[] = [];
    for (const { label, value } of details) {
      if (Object.isNull(value))
        return null;
      if (label === Resources.appRequestWarningLabel)
        warnings.push(AppRequest.shownValue(label, value));
      else
        rows.push(new AppRequestRow(Resources.appRequestLabels.get(label) ?? UnseenCharacters.escapeName(label), AppRequest.shownValue(label, value),
          label === Resources.appRequestIdentityLabel));
    }
    return new AppRequest(rows, warnings);
  }

  private static shownValue(label: string, value: string): string {
    const words = Resources.appRequestValues.get(label)?.get(value);
    return words ?? (label === Resources.appRequestReasonLabel ? UnseenCharacters.escape(value) : UnseenCharacters.escapeName(value));
  }
}
