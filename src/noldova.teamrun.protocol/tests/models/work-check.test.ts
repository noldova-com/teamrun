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
import { WorkCheck, WorkChecksPayload, WorkCheckState } from "@noldova/teamrun.protocol";

@TestClass
export class WorkCheckTests {
  private static readonly json: object = {
    chatId: "c1", messageId: "m1", checkerId: "t1", checker: "Ada", provider: "Codex", writer: "Ben", state: "Done", at: "2026-12-29T10:00:00.000Z", step: "",
    what: "The cart keeps its items.", why: "They were lost at a restart.", files: 3, added: 40, removed: 7, found: 2,
    points: [{ text: "It stops at zero.", reply: null, path: "src/cart.ts", line: 12 }], runs: [{ text: "The build failed.", state: "Failed",
    output: "one error" }],
    unsure: ["Keep it for a week?"], limits: ["Not shown to Ada: big.csv."], changedSince: ["src/cart.ts"]
  };

  @TestMethod
  public roundTripsThroughJsonAndRefusesAnotherState(): void {
    Assert.areEqual(JSON.stringify(WorkCheckTests.json), JSON.stringify(WorkCheck.fromJson(WorkCheckTests.json).toJson()));
    Assert.throws(() => WorkCheck.fromJson({ ...WorkCheckTests.json, state: "Paused" }), JsonException);
  }

  @TestMethod
  public startsWithNothingFoundAndRefusesBlankIds(): void {
    const check = new WorkCheck("c1", "m1", "t1", "Ada", "Codex", "Ben", WorkCheckState.Running, "2026-12-29T10:00:00.000Z");

    Assert.areEqual("true,,,,0,0,0,0,0,0,0,0,0", [check.isRunning, check.step, check.what, check.why, check.files, check.added, check.removed, check.found,
      check.points.length, check.runs.length, check.unsure.length, check.limits.length, check.changedSince.length].join(","));
    Assert.areEqual("chatId", Assert.throws(() => new WorkCheck(" ", "m1", "", "", "", "", WorkCheckState.Running, ""), ArgumentException).parameterName);
    Assert.areEqual("messageId", Assert.throws(() => new WorkCheck("c1", " ", "", "", "", "", WorkCheckState.Running, ""), ArgumentException).parameterName);
  }

  @TestMethod
  public changesItsValuesButNeverWhoseCheckItIs(): void {
    const check = WorkCheck.fromJson(WorkCheckTests.json);

    const accepted = check.with({ messageId: "m2", checker: "Eve", state: WorkCheckState.Accepted, limits: [] });

    Assert.areEqual(JSON.stringify({ ...WorkCheckTests.json, state: "Accepted", limits: [] }), JSON.stringify(accepted.toJson()));
    Assert.areEqual("Done false", `${check.state} ${check.isRunning}`);
  }

  @TestMethod
  public listsAChatsChecksAndWhetherOneIsOffered(): void {
    const json = { chatId: "c1", checks: [WorkCheckTests.json], isOffered: true };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(WorkChecksPayload.fromJson(json).toJson()));
    Assert.areEqual("chatId", Assert.throws(() => new WorkChecksPayload(" ", [], false), ArgumentException).parameterName);
    Assert.throws(() => WorkChecksPayload.fromJson({ ...json, isOffered: null }), JsonException);
  }
}
