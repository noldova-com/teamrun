/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, PermissionDecision, ToolFailure, ToolFailureCode } from "@noldova/desktop.runtime";

import { Resources } from "../resources.js";

export class MethodFailures {
  private static readonly UNANSWERED: ReadonlyMap<PermissionDecision, ToolFailure> = new Map([
    [PermissionDecision.Expired, new ToolFailure(ToolFailureCode.Expired, Resources.permissionExpired)],
    [PermissionDecision.Withdrawn, new ToolFailure(ToolFailureCode.Withdrawn, Resources.permissionWithdrawn)]
  ]);
  private static readonly DENIED: ToolFailure = new ToolFailure(ToolFailureCode.Denied, Resources.permissionDenied);
  private static readonly REFUSED: readonly string[] = [FailureCode.InvalidParams, FailureCode.NotFound, FailureCode.Conflict, FailureCode.Unauthorized];

  public static of(moduleId: string, error: unknown): ToolFailure {
    if (error instanceof MethodFailureException)
      return new ToolFailure(ToolFailureCode.OutcomeUncertain, error.failure.message, Resources.formatQualifiedName(moduleId, error.failure.code));

    return new ToolFailure(ToolFailureCode.OutcomeUncertain, error instanceof Error ? error.message : String(error));
  }

  public static ofRefusable(moduleId: string, error: unknown): ToolFailure {
    return error instanceof MethodFailureException && MethodFailures.REFUSED.includes(error.failure.code)
      ? new ToolFailure(ToolFailureCode.Refused, error.failure.message, Resources.formatQualifiedName(moduleId, error.failure.code))
      : MethodFailures.of(moduleId, error);
  }

  public static ofDecision(decision: PermissionDecision): ToolFailure {
    return MethodFailures.UNANSWERED.get(decision) ?? MethodFailures.DENIED;
  }
}
