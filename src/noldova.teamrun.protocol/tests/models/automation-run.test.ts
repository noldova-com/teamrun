/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AutomationRun, AutomationRunState } from "@noldova/teamrun.protocol";

@TestClass
export class AutomationRunTests {
  private static readonly run: AutomationRun = new AutomationRun("r1", "a1", "Checks", AutomationRunState.Working, "2026-12-28T17:00:00.000Z", "2026-12-28T17:00:01.000Z", null,
    "started by you", "c1", "m1");

  @TestMethod
  public readsBackWhatItWritesAndIsOpenOnlyWhileItWorksOrWaits(): void {
    const open = Object.values(AutomationRunState).filter(t => {
      const run = AutomationRunTests.run.withState(t, null);
      Assert.areEqual(JSON.stringify(run.toJson()), JSON.stringify(AutomationRun.fromReader(JsonReader.fromValue(run.toJson())).toJson()));
      return run.isOpen;
    });

    Assert.areEqual("Working,WaitsForPerson", open.join());
  }

  @TestMethod
  public changesTheStateTheEndAndTheReasonOnlyWhenGiven(): void {
    const done = AutomationRunTests.run.withState(AutomationRunState.Done, "2026-12-28T17:05:00.000Z");
    const failed = AutomationRunTests.run.withState(AutomationRunState.Failed, "2026-12-28T17:05:00.000Z", "It ended.");

    Assert.areEqual(JSON.stringify({ ...AutomationRunTests.run.toJson(), state: "Done", endedAt: "2026-12-28T17:05:00.000Z" }), JSON.stringify(done.toJson()));
    Assert.areEqual("It ended.", failed.reason);
    Assert.isNull(AutomationRunTests.run.withState(AutomationRunState.Done, null, null).reason);
  }

  @TestMethod
  public refusesABlankTextAndNamesTheField(): void {
    const { Done } = AutomationRunState;
    Assert.areEqual("id", Assert.throws(() => new AutomationRun(" ", "a1", "Checks", Done, "t", null, null, null, null, null), ArgumentException).parameterName);
    Assert.areEqual("automationId", Assert.throws(() => new AutomationRun("r1", " ", "Checks", Done, "t", null, null, null, null, null), ArgumentException).parameterName);
    Assert.areEqual("name", Assert.throws(() => new AutomationRun("r1", "a1", " ", Done, "t", null, null, null, null, null), ArgumentException).parameterName);
    Assert.areEqual("dueAt", Assert.throws(() => new AutomationRun("r1", "a1", "Checks", Done, " ", null, null, null, null, null), ArgumentException).parameterName);
  }
}
