/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, PermissionDecision, ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import type { ISenderTokens } from "@noldova/teamrun.core";
import { AnswerPersonTool, Resources, TeamRunTools } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class AnswerPersonToolTests {
  @TestMethod
  public async showsTheAnswerWordForWordWithTheCallersTokenWithoutAskingAndChangesNothingElse(): Promise<void> {
    const handler = RecordingMethod.answering(null);
    const permissions = new ScriptedPermissions(() => PermissionDecision.Denied);

    const result = await AnswerPersonToolTests.toolOf(handler).handleAsync(AnswerPersonToolTests.callOf({ text: "**Yes**,\n\n- short" }, permissions));

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", text: "**Yes**,\n\n- short" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual(`${Resources.answerPersonShown}|teamrun:teamrun_answer_person`, `${result.content[0]?.value}|${result.content[0]?.origin}`);
    Assert.areEqual(JSON.stringify([["text"], { isReadOnly: true, isDestructive: false, isOpenWorld: false }]),
      JSON.stringify([TeamRunTools.answerPerson.inputSchema["required"], TeamRunTools.answerPerson.hints]));
  }

  @TestMethod
  public async showsNothingForABlankTextAnEndedTurnOrARefusalOfTheEngine(): Promise<void> {
    const handler = RecordingMethod.answering(null);
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.Conflict, "No message waits.")));
    const failures: string[] = [];
    for (const [tool, input] of new Map<AnswerPersonTool, JsonObject>([[AnswerPersonToolTests.toolOf(handler), { text: " " }],
      [AnswerPersonToolTests.toolOf(handler, null), { text: "Yes." }], [AnswerPersonToolTests.toolOf(refusing), { text: "Yes." }]]))
      failures.push((await Assert.throwsAsync(() => tool.handleAsync(AnswerPersonToolTests.callOf(input)), ToolFailureException)).failure.message);

    Assert.areEqual(0, handler.requests.length);
    Assert.areEqual(3, failures.length);
    Assert.areEqual(Resources.answerPersonNoRunningTurn, failures[1]);
    Assert.isTrue(failures[2]?.includes("No message waits.") ?? false, failures[2]);
  }

  private static toolOf(handler: RecordingMethod, token: string | null = "token-1"): AnswerPersonTool {
    const tokens: ISenderTokens = { senderTokenOf: session => session === "s1" ? token : null };
    return new AnswerPersonTool("teamrun", handler, tokens);
  }

  private static callOf(input: JsonObject, permissions: ScriptedPermissions = new ScriptedPermissions(() => PermissionDecision.Denied)): ToolCall {
    return new ToolCall("s1", "c2/t1", {}, input, 30_000, new AbortController().signal, permissions);
  }
}
