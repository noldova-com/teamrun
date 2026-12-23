/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PersonFlag, SenderEnvironment } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class FlagForPersonCommandTests {
  @TestMethod
  public async flagsTheRestOfTheLineUnderTheTurnsTokenAndNamesTheFlag(): Promise<void> {
    const context = await RecordingCliContext.activateAsync(SenderEnvironment.of("token-1"));
    const flag = new PersonFlag("f1", "c1", "t1", "m1", 1, "Which name?", SampleData.time);
    context.answer("teamrun.personFlagAdd", () => flag.toJson());

    const raised = await context.runAsync("teamrun.flagForPerson", { line: ["Which", "name?"] });

    Assert.areEqual("Flagged for the person as f1: Which name?", raised.text);
    Assert.areEqual(JSON.stringify(flag.toJson()), JSON.stringify(raised.value));
    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", line: "Which name?" }]), JSON.stringify(context.payloadsOf("teamrun.personFlagAdd")));
  }
  @TestMethod
  public async suggestsTheAnswerItWasGiven(): Promise<void> {
    const context = await RecordingCliContext.activateAsync(SenderEnvironment.of("token-1"));
    context.answer("teamrun.personFlagAdd", () => new PersonFlag("f1", "c1", "t1", "m1", 1, "Release today?", SampleData.time, "Yes, release it.").toJson());

    await context.runAsync("teamrun.flagForPerson", { line: ["Release", "today?"], answer: "Yes, release it." });

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", line: "Release today?", suggestedAnswer: "Yes, release it." }]),
      JSON.stringify(context.payloadsOf("teamrun.personFlagAdd")));
  }
}
