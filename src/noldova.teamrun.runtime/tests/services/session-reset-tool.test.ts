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
import { SessionResetTool, TeamRunChanges } from "@noldova/teamrun.runtime";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class SessionResetToolTests {
  @TestMethod
  public async resetsTheCallersOwnSessionWithoutAskingAndAnotherTeammatesAfterAnAskNamingTheTeammateAndTheChat(): Promise<void> {
    const handler = RecordingMethod.answering({ id: "m9" });
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const own = SessionResetToolTests.callOf("c2/t1", {}, permissions);
    const named = SessionResetToolTests.callOf("c2/t1", { teammate_id: "t1" }, permissions);
    const other = SessionResetToolTests.callOf("c2/t1", { teammate_id: "t2" }, permissions);

    const result = await SessionResetToolTests.toolOf(handler).handleAsync(own);
    await SessionResetToolTests.toolOf(handler).handleAsync(named);
    const asked = permissions.requests.length;
    await SessionResetToolTests.toolOf(handler).handleAsync(other);

    Assert.areEqual(JSON.stringify([{ chatId: "c2", teammateId: "t1", senderToken: "token-1" }, { chatId: "c2", teammateId: "t1", senderToken: "token-1" },
      { chatId: "c2", teammateId: "t2", senderToken: "token-1" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, asked);
    Assert.areEqual(JSON.stringify(["teamrun.resetSession", "c2.t2", "Reset Bo's session in the chat \"Bugs\"", [["Teammate", "Bo"], ["Chat", "Bugs"]]]),
      JSON.stringify([permissions.requests[0]?.action, permissions.requests[0]?.subject, permissions.requests[0]?.title,
        permissions.requests[0]?.details.map(t => [t.label, t.value])]));
    Assert.areEqual(JSON.stringify({ id: "m9" }), result.content[0]?.value);
    Assert.areEqual("teamrun:teamrun_reset_session", result.content[0]?.origin);
    Assert.isTrue(other.hasMarkedSending);
    Assert.areEqual(JSON.stringify([]), JSON.stringify(TeamRunChanges.resetSession.inputSchema["required"]));
    Assert.areEqual("Medium", TeamRunChanges.resetSession.risk?.default);
  }

  @TestMethod
  public async refusesTheDefaultTeammatesOwnResetSinceThePersonResetsItFromTheWindow(): Promise<void> {
    const handler = RecordingMethod.answering({ id: "m9" });
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    const thrown = await Assert.throwsAsync(() => SessionResetToolTests.toolOf(handler).handleAsync(SessionResetToolTests.callOf("c5/default", {}, permissions)),
      ToolFailureException);

    Assert.isTrue(thrown.failure.message.startsWith("The chat's default teammate's session is reset by the person, from the window"), thrown.failure.message);
    Assert.areEqual(0, handler.requests.length);
    Assert.areEqual(0, permissions.requests.length);
  }

  @TestMethod
  public async resetsNothingWhenThePersonDeniesTheTeammateIsntInTheChatTheTurnEndedOrTheEngineRefuses(): Promise<void> {
    const handler = RecordingMethod.answering({ id: "m9" });
    const denying = new ScriptedPermissions(() => PermissionDecision.Denied);
    const failures: string[] = [];
    const failOf = async (tool: SessionResetTool, call: ToolCall): Promise<void> => {
      const thrown = await Assert.throwsAsync(() => tool.handleAsync(call), ToolFailureException);
      failures.push(`${thrown.failure.code} ${thrown.failure.message}`);
    };
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.Unauthorized, "Ended.")));

    await failOf(SessionResetToolTests.toolOf(handler), SessionResetToolTests.callOf("c2/t1", { teammate_id: "t2" }, denying));
    await failOf(SessionResetToolTests.toolOf(handler), SessionResetToolTests.callOf("c1/t1", { teammate_id: "t2" }));
    await failOf(SessionResetToolTests.toolOf(handler, null), SessionResetToolTests.callOf("c2/t1", {}));
    await failOf(SessionResetToolTests.toolOf(handler), SessionResetToolTests.callOf("c2/t1", { teammate_id: " " }));
    await failOf(SessionResetToolTests.toolOf(refusing), SessionResetToolTests.callOf("c2/t1", {}));

    Assert.areEqual(0, handler.requests.length);
    Assert.areEqual(5, failures.length);
    Assert.isTrue(failures[1]?.endsWith("Teammate t2 isn't in this chat.") ?? false, failures[1]);
    Assert.isTrue(failures[2]?.endsWith("This call's turn has ended, so it can't reset a session.") ?? false, failures[2]);
    Assert.isTrue(failures[4]?.includes("Ended.") ?? false, failures[4]);
  }

  private static toolOf(handler: RecordingMethod, token: string | null = "token-1"): SessionResetTool {
    const services = new ChangeServices();
    const tokens: ISenderTokens = { senderTokenOf: session => session === "s1" ? token : null };
    return new SessionResetTool("teamrun", handler, tokens, services.conversationsService, services.teammatesService);
  }

  private static callOf(scope: string, input: JsonObject,
    permissions: ScriptedPermissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce)): ToolCall {
    return new ToolCall("s1", scope, {}, input, 30_000, new AbortController().signal, permissions);
  }
}
