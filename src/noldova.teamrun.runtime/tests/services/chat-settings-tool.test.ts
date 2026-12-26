/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, PermissionDecision, ToolCall } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import type { ISenderTokens } from "@noldova/teamrun.core";
import { ChatMember, ChatMemberSettings } from "@noldova/teamrun.protocol";
import { ChatSettingsTool, TeamRunChanges } from "@noldova/teamrun.runtime";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";
import { ToolFailureText } from "../fixtures/tool-failure-text.fixture.js";

@TestClass
export class ChatSettingsToolTests {
  @TestMethod
  public async setsTheCallersOwnWithoutAskingAndAnotherTeammatesAfterAnAskNamingTheTeammateTheChatAndTheValues(): Promise<void> {
    const handler = RecordingMethod.answering({ teammateId: "t2" });
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const own = ChatSettingsToolTests.callOf("c2/t1", { model: "opus", effort: "high" }, permissions);
    const named = ChatSettingsToolTests.callOf("c2/t1", { teammate_id: "t1", speed: "fast" }, permissions);
    const other = ChatSettingsToolTests.callOf("c2/t1", { teammate_id: "t2", model: "opus", effort: "high", speed: "fast" }, permissions);

    const result = await ChatSettingsToolTests.toolOf(handler).handleAsync(own);
    await ChatSettingsToolTests.toolOf(handler).handleAsync(named);
    const asked = permissions.requests.length;
    await ChatSettingsToolTests.toolOf(handler).handleAsync(other);

    Assert.areEqual(JSON.stringify([
      { chatId: "c2", teammateId: "t1", settings: { model: "opus", effort: "high", speed: null }, senderToken: "token-1" },
      { chatId: "c2", teammateId: "t1", settings: { model: null, effort: null, speed: "fast" }, senderToken: "token-1" },
      { chatId: "c2", teammateId: "t2", settings: { model: "opus", effort: "high", speed: "fast" }, senderToken: "token-1" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, asked);
    Assert.areEqual(JSON.stringify(["teamrun.setChatSettings", "c2.t2", "Set Bo's model opus, effort high, speed fast in the chat \"Bugs\"",
      [["Teammate", "Bo"], ["Chat", "Bugs"], ["Model", "opus"], ["Effort", "high"], ["Speed", "fast"]]]),
    JSON.stringify([permissions.requests[0]?.action, permissions.requests[0]?.subject, permissions.requests[0]?.title,
      permissions.requests[0]?.details.map(t => [t.label, t.value])]));
    Assert.areEqual(JSON.stringify({ teammateId: "t2" }), result.content[0]?.value);
    Assert.areEqual("teamrun:teamrun_set_chat_settings", result.content[0]?.origin);
    Assert.isTrue(other.hasMarkedSending);
    Assert.areEqual(JSON.stringify([]), JSON.stringify(TeamRunChanges.setChatSettings.inputSchema["required"]));
    Assert.areEqual("Medium", TeamRunChanges.setChatSettings.risk?.default);
  }

  @TestMethod
  public async clearsTheCallersOwnWithoutAskingAndAnotherTeammatesAfterAnAskThatSaysSo(): Promise<void> {
    const handler = RecordingMethod.answering({ teammateId: "t2" });
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await ChatSettingsToolTests.toolOf(handler).handleAsync(ChatSettingsToolTests.callOf("c2/t1", { clear: true }, permissions));
    const asked = permissions.requests.length;
    await ChatSettingsToolTests.toolOf(handler).handleAsync(ChatSettingsToolTests.callOf("c2/t1", { teammate_id: "t2", clear: true }, permissions));

    Assert.areEqual(JSON.stringify([{ chatId: "c2", teammateId: "t1", settings: null, senderToken: "token-1" },
      { chatId: "c2", teammateId: "t2", settings: null, senderToken: "token-1" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, asked);
    Assert.areEqual(JSON.stringify(["Clear Bo's model and effort in the chat \"Bugs\"", [["Teammate", "Bo"], ["Chat", "Bugs"]]]),
      JSON.stringify([permissions.requests[0]?.title, permissions.requests[0]?.details.map(t => [t.label, t.value])]));
  }

  @TestMethod
  public async keepsTheProviderATeammateHasInTheChatWhenItsOwnSettingsAreSetOrCleared(): Promise<void> {
    const handler = RecordingMethod.answering({ teammateId: "t1" });
    const services = new ChangeServices();
    services.members.splice(0, services.members.length, new ChatMember("c2", "t1", "2026-12-25T10:00:00.000Z", null, false, null,
      new ChatMemberSettings("m2", null, null, "v2")));
    const tool = new ChatSettingsTool("teamrun", handler, { senderTokenOf: () => "token-1" }, services.chatsService, services.teammatesService);

    await tool.handleAsync(ChatSettingsToolTests.callOf("c2/t1", { effort: "high" }));
    await tool.handleAsync(ChatSettingsToolTests.callOf("c2/t1", { clear: true }));

    Assert.areEqual(JSON.stringify([
      { chatId: "c2", teammateId: "t1", settings: { model: null, effort: "high", speed: null, providerId: "v2" }, senderToken: "token-1" },
      { chatId: "c2", teammateId: "t1", settings: { model: null, effort: null, speed: null, providerId: "v2" }, senderToken: "token-1" }]),
    JSON.stringify(handler.payloads));
  }

  @TestMethod
  public async setsNothingForBadArgumentsACallWithoutATeammateADenialAnOutsiderAnEndedTurnOrAnEngineRefusal(): Promise<void> {
    const handler = RecordingMethod.answering({ teammateId: "t2" });
    const denying = new ScriptedPermissions(() => PermissionDecision.Denied);
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.InvalidParams, "fake doesn't offer the model huge.")));

    const failures = [
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(handler), ChatSettingsToolTests.callOf("c2/t1", {})),
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(handler), ChatSettingsToolTests.callOf("c2/t1", { model: "opus", clear: true })),
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(handler), ChatSettingsToolTests.callOf("c2/t1", { effort: " " })),
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(handler), ChatSettingsToolTests.callOf("c5/default", { effort: "high" })),
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(handler),
        ChatSettingsToolTests.callOf("c2/t1", { teammate_id: "t2", effort: "high" }, denying)),
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(handler), ChatSettingsToolTests.callOf("c1/t1", { teammate_id: "t2", effort: "high" })),
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(handler, null), ChatSettingsToolTests.callOf("c2/t1", { effort: "high" })),
      await ToolFailureText.ofAsync(ChatSettingsToolTests.toolOf(refusing), ChatSettingsToolTests.callOf("c2/t1", { model: "huge" }))
    ];

    Assert.areEqual(0, handler.requests.length);
    Assert.areEqual(8, failures.length);
    Assert.isTrue(failures[0]?.endsWith("Name a model, effort or speed to set, or set clear to true.") ?? false, failures[0]);
    Assert.isTrue(failures[1]?.endsWith("Either clear the settings or name a model, effort or speed, not both.") ?? false, failures[1]);
    Assert.isTrue(failures[3]?.endsWith("This call's turn has ended, so it can't set a model or effort.") ?? false, failures[3]);
    Assert.isTrue(failures[5]?.endsWith("Teammate t2 isn't in this chat.") ?? false, failures[5]);
    Assert.isTrue(failures[6]?.endsWith("This call's turn has ended, so it can't set a model or effort.") ?? false, failures[6]);
    Assert.isTrue(failures[7]?.includes("doesn't offer the model huge") ?? false, failures[7]);
  }

  private static toolOf(handler: RecordingMethod, token: string | null = "token-1"): ChatSettingsTool {
    const services = new ChangeServices();
    const tokens: ISenderTokens = { senderTokenOf: session => session === "s1" ? token : null };
    return new ChatSettingsTool("teamrun", handler, tokens, services.chatsService, services.teammatesService);
  }

  private static callOf(scope: string, input: JsonObject,
    permissions: ScriptedPermissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce)): ToolCall {
    return new ToolCall("s1", scope, {}, input, 30_000, new AbortController().signal, permissions);
  }
}
