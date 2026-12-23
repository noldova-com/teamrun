/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RunningSettings, RunningSettingsParams } from "@noldova/teamrun.protocol";

@TestClass
export class RunningSettingsTests {
  @TestMethod
  public leavesOutWhatIsntSetAndReadsItBack(): void {
    const full = new RunningSettings("Work", "Opus 5.6", "High", "Fast", "Plan");
    const plain = new RunningSettings("Work", null, null, null, null);

    Assert.areEqual(JSON.stringify({ provider: "Work", model: "Opus 5.6", effort: "High", speed: "Fast", mode: "Plan" }), JSON.stringify(full.toJson()));
    Assert.areEqual(JSON.stringify({ provider: "Work" }), JSON.stringify(plain.toJson()));
    for (const settings of [full, plain])
      Assert.areEqual(JSON.stringify(settings), JSON.stringify(RunningSettings.fromJson(settings.toJson())));
    Assert.areEqual("$.input.model", Assert.throws(() => RunningSettings.fromJson({ provider: "Work", model: 5 }, "$.input"), JsonException).path);
    Assert.throws(() => new RunningSettings(" ", null, null, null, null), ArgumentException);
  }

  @TestMethod
  public takesTheTurnsToken(): void {
    Assert.areEqual("token-1", RunningSettingsParams.fromJson(new RunningSettingsParams("token-1").toJson()).senderToken);
    Assert.throws(() => new RunningSettingsParams(" "), ArgumentException);
    Assert.throws(() => RunningSettingsParams.fromJson({}), JsonException);
  }
}
