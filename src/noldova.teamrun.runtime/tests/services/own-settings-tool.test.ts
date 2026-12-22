/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { OwnSettingsTool, TeamRunTools } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";

@TestClass
export class OwnSettingsToolTests {
  @TestMethod
  public async readsTheCallersRunningReplyWithItsTokenAndAsksNoOne(): Promise<void> {
    const handler = RecordingMethod.answering({ provider: "Work", model: "Opus 5.6", effort: "High" });

    const result = await new OwnSettingsTool("teamrun", handler, { senderTokenOf: () => "token-1" }).handleAsync(OwnSettingsToolTests.ownSettingsCall());

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify([JSON.stringify({ provider: "Work", model: "Opus 5.6", effort: "High" }), "teamrun:teamrun_own_settings"]),
      JSON.stringify([result.content[0]?.value, result.content[0]?.origin]));
    Assert.areEqual("true Low {}", [String(TeamRunTools.ownSettings.hints?.isReadOnly), TeamRunTools.ownSettings.risk?.maximum,
      JSON.stringify(TeamRunTools.ownSettings.inputSchema["properties"])].join(" "));
  }

  @TestMethod
  public async refusesACallWhoseTurnHasEnded(): Promise<void> {
    const handler = RecordingMethod.answering(null);
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.Unauthorized, "The turn has ended.")));

    const ended = await Assert.throwsAsync(() => new OwnSettingsTool("teamrun", handler, { senderTokenOf: () => null })
      .handleAsync(OwnSettingsToolTests.ownSettingsCall()), ToolFailureException);
    const refused = await Assert.throwsAsync(() => new OwnSettingsTool("teamrun", refusing, { senderTokenOf: () => "token-1" })
      .handleAsync(OwnSettingsToolTests.ownSettingsCall()), ToolFailureException);

    Assert.areEqual("Refused This call's turn has ended, so it has no running reply to read.", `${ended.failure.code} ${ended.failure.message}`);
    Assert.areEqual("Refused The turn has ended.", `${refused.failure.code} ${refused.failure.message}`);
    Assert.areEqual(0, handler.requests.length);
  }

  private static ownSettingsCall(): ToolCall {
    return new ToolCall("s1", "c2/t1", {}, {}, 30_000, new AbortController().signal);
  }
}
