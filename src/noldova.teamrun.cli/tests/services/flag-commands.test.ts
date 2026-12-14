/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { UsageException } from "@noldova/desktop.cli";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PersonFlag, SenderEnvironment } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class FlagCommandsTests {
  @TestMethod
  public async flagsTheRestOfTheLineAndRemovesAFlagUnderTheTurnsToken(): Promise<void> {
    const context = await RecordingCliContext.activateAsync(SenderEnvironment.of("token-1"));
    const flag = new PersonFlag("f1", "c1", "t1", "m1", 1, "Which name?", SampleData.time);
    context.answer("teamrun.personFlagAdd", () => flag.toJson()).answer("teamrun.personFlagRemove", () => null);

    const raised = await context.runAsync("teamrun.flagForPerson", { line: ["Which", "name?"] });
    const removed = await context.runAsync("teamrun.removeFlag", { flagId: "f1" });

    Assert.areEqual("Flagged for the person as f1: Which name?", raised.text);
    Assert.areEqual(JSON.stringify(flag.toJson()), JSON.stringify(raised.value));
    Assert.areEqual("Removed flag f1.", removed.text);
    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", line: "Which name?" }]), JSON.stringify(context.payloadsOf("teamrun.personFlagAdd")));
    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", flagId: "f1" }]), JSON.stringify(context.payloadsOf("teamrun.personFlagRemove")));
  }

  @TestMethod
  public async refusesBothOutsideATeammatesTurn(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();

    const flagged = await Assert.throwsAsync(() => context.runAsync("teamrun.flagForPerson", { line: ["Look"] }), UsageException);
    await Assert.throwsAsync(() => context.runAsync("teamrun.removeFlag", { flagId: "f1" }), UsageException);

    Assert.areEqual("Only a teammate's running turn flags something for the person or removes a flag.", flagged.message);
    Assert.areEqual(0, context.requests.length);
  }
}
