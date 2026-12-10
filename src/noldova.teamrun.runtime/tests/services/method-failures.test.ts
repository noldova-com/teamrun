/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, PermissionDecision, type ToolFailure, ToolFailureCode } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MethodFailures, Resources } from "@noldova/teamrun.runtime";

@TestClass
export class MethodFailuresTests {
  @TestMethod
  public reportsAMethodsFailureWithItsQualifiedCodeAndAnyOtherErrorByItsMessageAsUncertain(): void {
    const failures = [
      MethodFailures.of("teamrun", new MethodFailureException(new Failure(FailureCode.Conflict, "Taken."))),
      MethodFailures.of("teamrun", new Error("Broken.")),
      MethodFailures.of("teamrun", "Lost.")
    ];

    Assert.areEqual(JSON.stringify([
      [ToolFailureCode.OutcomeUncertain, Resources.formatQualifiedName("teamrun", FailureCode.Conflict), "Taken."],
      [ToolFailureCode.OutcomeUncertain, null, "Broken."],
      [ToolFailureCode.OutcomeUncertain, null, "Lost."]
    ]), JSON.stringify(failures.map(t => MethodFailuresTests.partsOf(t))));
  }

  @TestMethod
  public refusesARefusableMethodFailureAndLeavesAnyOtherUncertain(): void {
    const refused = [FailureCode.InvalidParams, FailureCode.NotFound, FailureCode.Conflict, FailureCode.Unauthorized]
      .map(t => MethodFailures.ofRefusable("teamrun", new MethodFailureException(new Failure(t, "No."))));
    const unavailable = MethodFailures.ofRefusable("teamrun", new MethodFailureException(new Failure(FailureCode.Unavailable, "Closing.")));
    const thrown = MethodFailures.ofRefusable("teamrun", new Error("Broken."));

    Assert.isTrue(refused.every(t => t.code === ToolFailureCode.Refused));
    Assert.areEqual(Resources.formatQualifiedName("teamrun", FailureCode.NotFound), refused[1]?.moduleCode);
    Assert.areEqual(JSON.stringify([ToolFailureCode.OutcomeUncertain, Resources.formatQualifiedName("teamrun", FailureCode.Unavailable), "Closing."]),
      JSON.stringify(MethodFailuresTests.partsOf(unavailable)));
    Assert.areEqual(JSON.stringify([ToolFailureCode.OutcomeUncertain, null, "Broken."]), JSON.stringify(MethodFailuresTests.partsOf(thrown)));
  }

  @TestMethod
  public turnsAnUnansweredDecisionIntoItsOwnFailureAndAnyOtherIntoADenial(): void {
    const failures = [PermissionDecision.Expired, PermissionDecision.Withdrawn, PermissionDecision.Denied].map(t => MethodFailures.ofDecision(t));

    Assert.areEqual(JSON.stringify([
      [ToolFailureCode.Expired, Resources.permissionExpired],
      [ToolFailureCode.Withdrawn, Resources.permissionWithdrawn],
      [ToolFailureCode.Denied, Resources.permissionDenied]
    ]), JSON.stringify(failures.map(t => [t.code, t.message])));
  }

  private static partsOf(failure: ToolFailure): readonly (string | null)[] {
    return [failure.code, failure.moduleCode ?? null, failure.message];
  }
}
