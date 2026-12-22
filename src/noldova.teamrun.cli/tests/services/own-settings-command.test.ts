/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RunningSettings, SenderEnvironment } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class OwnSettingsCommandTests {
  @TestMethod
  public async printsWhatTheTurnsReplyRunsWithLeavingOutWhatIsntSet(): Promise<void> {
    const context = await RecordingCliContext.activateAsync(SenderEnvironment.of("token-1"));
    const read = [new RunningSettings("Work", "Opus 5.6", "High", "Fast", "Plan"), new RunningSettings("Work", null, null, null, null)];
    const printed: string[] = [];

    for (const settings of read) {
      context.answer("teamrun.runningSettingsRead", () => settings.toJson());
      const result = await context.runAsync("teamrun.ownSettings");
      printed.push(result.text, JSON.stringify(result.value));
    }

    Assert.areEqual(["provider Work, model Opus 5.6, effort High, speed Fast, mode Plan", JSON.stringify(read[0]?.toJson()), "provider Work",
      JSON.stringify({ provider: "Work" })].join("|"), printed.join("|"));
    Assert.areEqual(JSON.stringify({ senderToken: "token-1" }), JSON.stringify(context.payloadsOf("teamrun.runningSettingsRead")[0]));
  }
}
