/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, renameSync, symlinkSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import {
  type IMethodHandler,
  type IToolCallPermissions,
  MethodFailureException,
  PermissionDecision,
  ToolCall,
  ToolFailureException
} from "@noldova/desktop.runtime";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import { FolderState, type IOrganizationService } from "@noldova/teamrun.core";
import {
  Chat,
  ChatPlace,
  ChatStoppedReply,
  ChatWork,
  Department,
  DetailKind,
  ErrorCode,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  NodeType,
  ObservedSettings,
  Organization,
  OrganizationChat,
  OrganizationParent,
  Project,
  Provenance,
  RequestedSettings,
  Teammate,
  TeammatePlacement
} from "@noldova/teamrun.protocol";
import { MethodTool, Resources as RuntimeResources, TeamRunChanges } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { FakeOrganizationService } from "../fixtures/fake-organization-service.fixture.js";
import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class MethodToolTests {
  private static readonly at: string = "2026-11-28T10:00:00.000Z";
  private static readonly refused: RegExp = /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u;

  @TestMethod
  public async makesALowRiskChangeWithoutAskingAndAnswersWithTheMethodsResult(): Promise<void> {
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve({ id: "c9", title: "Plans" }));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const call = MethodToolTests.callOf("c1/t1", { project_id: "p1", teammate_id: "t2" }, permissions);

    const created = await MethodToolTests.toolOf("teamrun_create_chat", services, handler).handleAsync(call);
    const renamed = await MethodToolTests.toolOf("teamrun_rename_chat", services, new RecordingMethod(() => Promise.resolve(null)))
      .handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c2", title: "Known bugs" }, permissions));

    Assert.areEqual(JSON.stringify([{ title: null, projectId: "p1", teammateId: "t2" }]), JSON.stringify(handler.payloads));
    const [context] = handler.requests;
    Assert.isDefined(context);
    Assert.areEqual(JSON.stringify(["teamrun.tools", 0]), JSON.stringify([context.client, context.connection]));
    Assert.isTrue(context.signal === call.signal);
    Assert.areEqual(0, permissions.requests.length);
    Assert.isTrue(call.hasMarkedSending);
    const [answer] = created.content;
    Assert.isDefined(answer);
    Assert.areEqual(JSON.stringify({ id: "c9", title: "Plans" }), answer.value);
    Assert.isTrue(answer.isUntrusted);
    Assert.areEqual("Done.", renamed.content.at(0)?.value);
  }

  @TestMethod
  public async startsAChatWithoutAProjectWhenNoneIsNamedAndNamesNoArgumentAsRequired(): Promise<void> {
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve({ id: "c9", title: "Scratch", projectId: null }));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const tool = MethodToolTests.toolOf("teamrun_create_chat", services, handler);
    const change = TeamRunChanges.all.find(t => t.descriptor.name === "teamrun_create_chat");
    Assert.isDefined(change);
    const schema = JSON.stringify(change.descriptor.inputSchema);

    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { teammate_id: "t1" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { title: "Scratch", teammate_id: "t2" }, permissions));

    Assert.areEqual(JSON.stringify([{ title: null, projectId: null, teammateId: "t1" }, { title: "Scratch", projectId: null, teammateId: "t2" }]), JSON.stringify(handler.payloads));
    Assert.isTrue(schema.includes("\"required\":[]"), schema);
    Assert.areEqual(0, permissions.requests.length);
  }

  @TestMethod
  public async movesSeveralTeammatesAfterOneQuestionAndNeverSendsAPermissionMode(): Promise<void> {
    const answers = [{
      teammateId: "t1", worksOn: { providerId: "v2", model: null, effort: null }, reason: null, resetsAt: null, message: "Ada goes on with Codex."
    }];
    const handler = new RecordingMethod(() => Promise.resolve(answers));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const tool = MethodToolTests.toolOf("teamrun_move_teammates", new ChangeServices(), handler);

    const moved = await tool.handleAsync(MethodToolTests.callOf("c1/t1", { teammate_ids: ["t1", "t2"], provider_id: "v2" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c2", provider_id: "v2", model: "gpt" }, permissions));

    Assert.areEqual(JSON.stringify([{ teammateIds: ["t1", "t2"], providerId: "v2" }, { chatId: "c2", providerId: "v2", model: "gpt" }]),
      JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify(answers), moved.content.at(0)?.value);
    Assert.areEqual(2, permissions.requests.length);
    Assert.isFalse(JSON.stringify(permissions.requests.map(t => t.details)).includes(RuntimeResources.modeLabel));
  }

  @TestMethod
  public async givesATeammateAnIssueAndTakesItAwayWhenNoneIsNamedWithoutAsking(): Promise<void> {
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const tool = MethodToolTests.toolOf("teamrun_give_issue", new ChangeServices(), handler);

    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { issue: "noldova-com/app#12", teammate_id: "t2" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { issue: "noldova-com/app#12" }, permissions));

    Assert.areEqual(JSON.stringify([{ teammateId: "t2", issue: "noldova-com/app#12" }, { teammateId: null, issue: "noldova-com/app#12" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, permissions.requests.length);
  }

  @TestMethod
  public async placesANewChatUnderAUnitOrTeammateOfAnOrganizationTheCallerIsPlacedIn(): Promise<void> {
    const services = new ChangeServices();
    services.organizations.push(MethodToolTests.studio());
    const handler = new RecordingMethod(() => Promise.resolve({ id: "c9", title: "Plan" }));
    const tool = MethodToolTests.toolOf("teamrun_create_chat", services, handler);
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { title: "Plan", organization_id: "o1", unit_id: "d1" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { organization_id: "o1", teammate_id: "t2" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { organization_id: "o1", unit_id: "d2", teammate_id: "t2" }, permissions));

    Assert.areEqual(JSON.stringify([
      { title: "Plan", projectId: null, place: { organizationId: "o1", parent: { kind: "Department", id: "d1" } } },
      { title: null, projectId: null, teammateId: "t2", place: { organizationId: "o1", parent: { kind: "Teammate", id: "t2" } } },
      { title: null, projectId: null, teammateId: "t2", place: { organizationId: "o1", parent: { kind: "Department", id: "d2" } } }
    ]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, permissions.requests.length);
  }

  @TestMethod
  public async refusesAChatWhereNobodyWouldAnswerAnIncompletePlaceOrOneOutsideTheCallersOrganizationsWithoutCallingItsMethod(): Promise<void> {
    const services = new ChangeServices();
    services.organizations.push(MethodToolTests.studio());
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const tool = MethodToolTests.toolOf("teamrun_create_chat", services, handler);
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const incomplete = "Name organization_id with unit_id or teammate_id to place a chat.";
    const nobody = "Name the teammate who answers in this chat.";
    const outside = "A chat can be placed only in an organization you belong to.";
    const cases: readonly MethodCase[] = [
      new MethodCase("c1/t1", { unit_id: "d1" }, incomplete),
      new MethodCase("c1/t1", { organization_id: "o1" }, incomplete),
      new MethodCase("c1/t1", { unit_id: "d1", teammate_id: "t2" }, incomplete),
      new MethodCase("c1/t1", {}, nobody),
      new MethodCase("c1/t1", { title: "Plan", project_id: "p1" }, nobody),
      new MethodCase("c1/t1", { organization_id: "o1", unit_id: "d2" }, nobody),
      new MethodCase("c1/t2", { organization_id: "o1", unit_id: "d1" }, outside),
      new MethodCase("c1/default", { organization_id: "o1", unit_id: "d1" }, outside),
      new MethodCase("c1/t1", { organization_id: "o9", unit_id: "d1" }, outside)
    ];

    for (const { scope, input, expected } of cases) {
      const call = MethodToolTests.callOf(scope, input, permissions);
      const failure = await Assert.throwsAsync(() => tool.handleAsync(call), ToolFailureException);
      Assert.areEqual(`Refused ${expected}`, `${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
    }

    Assert.areEqual(0, handler.payloads.length);
  }

  @TestMethod
  public async asksForEachRiskyChangeWithItsTitleAndDetailsBeforeCallingItsMethod(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_forget_project", { project_id: "p2" }),
      new ToolCase("teamrun_archive_chat", { chat_id: "c3", anyway: true }),
      new ToolCase("teamrun_delete_chat", { chat_id: "c3" }),
      new ToolCase("teamrun_remove_teammate_from_chat", { chat_id: "c2", teammate_id: "t2" }),
      new ToolCase("teamrun_cancel_replies", { chat_id: "c2" }),
      new ToolCase("teamrun_create_teammate", { name: "Cy", provider_id: "v2", model: "m3" }),
      new ToolCase("teamrun_update_teammate", { teammate_id: "t2", name: "Bea", effort: "low" }),
      new ToolCase("teamrun_delete_teammate", { teammate_id: "t2" })
    ];

    const handler = new RecordingMethod(() => Promise.resolve(null));
    for (const item of cases)
      await MethodToolTests.toolOf(item.tool, services, handler).handleAsync(MethodToolTests.callOf("c1/t1", item.input, permissions));

    Assert.areEqual(cases.length, handler.payloads.length);
    Assert.areEqual(JSON.stringify([
      ["teamrun.forgetProject", "p2", "Forget the project \"Docs\" and delete its chat", "High", ["AllowOnce", "Deny"],
        [["Project", "Text", "Docs"], ["Folder", "Code", "/work/docs"], ["Chats", "Text", "1"]]],
      ["teamrun.archiveChat", "c3", "Archive the chat \"Guide\"", "Medium", ["AllowOnce", "Deny"], [["Chat", "Text", "Guide"], ["Project", "Text", "Docs"]]],
      ["teamrun.deleteChat", "c3", "Delete the chat \"Guide\"", "High", ["AllowOnce", "Deny"], [["Chat", "Text", "Guide"], ["Project", "Text", "Docs"]]],
      ["teamrun.removeTeammateFromChat", "c2.t2", "Remove Bo from the chat \"Bugs\"", "Medium", ["AllowOnce", "Deny"],
        [["Teammate", "Text", "Bo"], ["Chat", "Text", "Bugs"]]],
      ["teamrun.cancelReplies", "c2", "Stop the replies in the chat \"Bugs\"", "Medium", ["AllowOnce", "Deny"], [["Chat", "Text", "Bugs"], ["Project", "Text", "Site"]]],
      ["teamrun.createTeammate", "Cy", "Add the teammate Cy", "Medium", ["AllowOnce", "Deny"],
        [["Name", "AgentText", "Cy"], ["Provider", "Text", "Codex"], ["Model", "AgentText", "m3"]]],
      ["teamrun.updateTeammate", "t2", "Change the teammate Bo", "Medium", ["AllowOnce", "Deny"],
        [["Teammate", "Text", "Bo"], ["Name", "AgentText", "Bea"], ["Provider", "Text", "Claude"], ["Effort", "AgentText", "low"]]],
      ["teamrun.deleteTeammate", "t2", "Delete the teammate Bo", "High", ["AllowOnce", "Deny"], [["Teammate", "Text", "Bo"]]]
    ]), JSON.stringify(permissions.requests.map(t => [t.action, t.subject, t.title, t.risk, t.options, t.details.map(u => [u.label, u.kind, u.value])])));
  }

  @TestMethod
  public async asksWithATitleCleanedOfControlAndBidirectionalControlCharactersAndShowsTheNameAsItIs(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf("teamrun_create_teammate", new ChangeServices(), handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { name: "\tCy\u202E\u2066 Lee\r\n", provider_id: "v2" }, permissions));

    Assert.areEqual(JSON.stringify([["Add the teammate Cy Lee", false, "\tCy\u202E\u2066 Lee\r\n"]]),
      JSON.stringify(permissions.requests.map(t => [t.title, MethodToolTests.refused.test(t.title), t.details[0]?.value])));
    Assert.areEqual(1, handler.payloads.length);
  }

  @TestMethod
  @TestData("\u061C")
  @TestData("\u200E")
  @TestData("\u200F")
  public async asksWithATitleCleanedOfAMarkDesktopRefusesAndRunsTheChange(mark: string): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf("teamrun_create_teammate", new ChangeServices(), handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { name: `Cy${mark} Lee`, provider_id: "v2" }, permissions));

    Assert.areEqual(JSON.stringify([["Add the teammate Cy Lee", false, `Cy${mark} Lee`]]),
      JSON.stringify(permissions.requests.map(t => [t.title, MethodToolTests.refused.test(t.title), t.details[0]?.value])));
    Assert.areEqual(1, handler.payloads.length);
  }

  @TestMethod
  public async showsATeammatesRoleAndWhatItsChangeKeepsAsTheTeammatesOwn(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf("teamrun_update_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/default", { teammate_id: "t1", role: "Lead" }, permissions));
    await MethodToolTests.toolOf("teamrun_delete_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/default", { teammate_id: "t1" }, permissions));
    await MethodToolTests.toolOf("teamrun_create_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/default", { name: "Di", role: "Tester", provider_id: "v1", effort: "high" }, permissions));

    Assert.areEqual(JSON.stringify([
      [["Teammate", "Text", "Ada"], ["Name", "Text", "Ada"], ["Role", "AgentText", "Lead"], ["Provider", "Text", "Claude"], ["Model", "Text", "m1"],
        ["Effort", "Text", "high"]],
      [["Teammate", "Text", "Ada"], ["Role", "Text", "Reviewer"]],
      [["Name", "AgentText", "Di"], ["Role", "AgentText", "Tester"], ["Provider", "Text", "Claude"], ["Effort", "AgentText", "high"]]
    ]), JSON.stringify(permissions.requests.map(t => t.details.map(u => [u.label, u.kind, u.value]))));
    Assert.areEqual(JSON.stringify([
      { role: "Lead", teammateId: "t1" },
      { teammateId: "t1" },
      { role: "Tester", harness: "Provider", model: null, effort: "high", name: "Di", providerId: "v1" }
    ]), JSON.stringify(handler.payloads));
  }

  @TestMethod
  public async sendsOnlyWhatAnUpdateNamesClearingTheSpeedWithAModelOrProviderAndNeverNamingAModeReadOnTheTeammatesProvider(): Promise<void> {
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const tool = MethodToolTests.toolOf("teamrun_update_teammate", services, handler);
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", model: "m2" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", provider_id: "v2" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", provider_id: "v1" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t9", name: "Ghost" }, permissions));

    Assert.areEqual(JSON.stringify([
      { speed: null, expectedProviderId: "v1", model: "m2", teammateId: "t1" },
      { speed: null, contextWindow: null, expectedProviderId: "v1", providerId: "v2", teammateId: "t1" },
      { expectedProviderId: "v1", providerId: "v1", teammateId: "t1" },
      { name: "Ghost", teammateId: "t9" }
    ]), JSON.stringify(handler.payloads));
    Assert.areEqual(3, permissions.requests.length);
  }

  @TestMethod
  public async asksAtHighRiskOffTheSessionForAnUpdateThatMovesATeammateToAnotherProviderAndAtMediumForAnyOtherUpdate(): Promise<void> {
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const tool = MethodToolTests.toolOf("teamrun_update_teammate", services, handler);
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", provider_id: "v2" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", provider_id: "v2", model: "m3", effort: "low" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", provider_id: "v1" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", provider_id: "v1", model: "m2" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/t2", { teammate_id: "t1", name: "Bea", role: "Lead", effort: "low" }, permissions));

    Assert.areEqual(JSON.stringify([["High", false], ["High", false], ["Medium", false], ["Medium", false], ["Medium", false]]),
      JSON.stringify(permissions.requests.map(t => [t.risk, t.isSessionOwned === true])));
    Assert.areEqual(5, handler.payloads.length);
  }

  @TestMethod
  public async sendsAndShowsTheContextWindowACallNamesAndTheOneAnUpdateKeeps(): Promise<void> {
    const services = new ChangeServices();
    services.teammates[0] = new Teammate("t1", "Ada", "Reviewer", "v1", Harness.Provider, "m1", "high", MethodToolTests.at, MethodToolTests.at, "fast", null, 200_000);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await MethodToolTests.toolOf("teamrun_create_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/default", { name: "Di", provider_id: "v1", context_window: 1_000_000 }, permissions));
    await MethodToolTests.toolOf("teamrun_update_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/default", { teammate_id: "t2", context_window: 150_000 }, permissions));
    await MethodToolTests.toolOf("teamrun_update_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/default", { teammate_id: "t1", context_window: null }, permissions));
    await MethodToolTests.toolOf("teamrun_update_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/default", { teammate_id: "t1", name: "Ava" }, permissions));

    const ada = [["Role", "Text", "Reviewer"], ["Provider", "Text", "Claude"], ["Model", "Text", "m1"], ["Effort", "Text", "high"]];
    Assert.areEqual(JSON.stringify([
      [["Name", "AgentText", "Di"], ["Provider", "Text", "Claude"], ["Context window", "AgentText", "1,000,000 tokens"]],
      [["Teammate", "Text", "Bo"], ["Name", "Text", "Bo"], ["Provider", "Text", "Claude"], ["Context window", "AgentText", "150,000 tokens"]],
      [["Teammate", "Text", "Ada"], ["Name", "Text", "Ada"], ...ada],
      [["Teammate", "Text", "Ada"], ["Name", "AgentText", "Ava"], ...ada, ["Context window", "Text", "200,000 tokens"]]
    ]), JSON.stringify(permissions.requests.map(t => t.details.map(u => [u.label, u.kind, u.value]))));
    Assert.areEqual(JSON.stringify([
      { role: null, harness: "Provider", model: null, effort: null, name: "Di", providerId: "v1", contextWindow: 1_000_000 },
      { expectedProviderId: "v1", contextWindow: 150_000, teammateId: "t2" },
      { expectedProviderId: "v1", contextWindow: null, teammateId: "t1" },
      { name: "Ava", teammateId: "t1" }
    ]), JSON.stringify(handler.payloads));
  }

  @TestMethod
  public async asksBeforeChangingATeammateWhoseProviderWasDeletedShowingItHasNone(): Promise<void> {
    const services = new ChangeServices();
    services.providers.splice(0, 1);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const permissions = new ScriptedPermissions(() => PermissionDecision.Denied);

    await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_update_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { teammate_id: "t2", name: "Bea" }, permissions)), ToolFailureException);

    Assert.areEqual(JSON.stringify([["Teammate", "Text", "Bo"], ["Name", "AgentText", "Bea"], ["Provider", "Text", "No provider"]]),
      JSON.stringify(permissions.requests.map(t => t.details.map(u => [u.label, u.kind, u.value]))[0]));
    Assert.areEqual(0, handler.payloads.length);
  }

  @TestMethod
  @TestData("token-1", "token-1")
  @TestData(null, null)
  public async sendsTheCallingTurnsTokenWithAStopSoThatItNamesTheTeammate(token: string | null, sent: string | null): Promise<void> {
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const change = TeamRunChanges.all.find(t => t.method === MethodName.ChatCancel);
    Assert.isDefined(change);
    const tool = new MethodTool("teamrun", change, handler, services.createSubjects(), services.chatsService, null, null, { senderTokenOf: () => token });

    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c1" }, new ScriptedPermissions(() => PermissionDecision.Denied)));

    Assert.areEqual(JSON.stringify([{ chatId: "c1", ...Object.isNull(sent) ? {} : { senderToken: sent } }]), JSON.stringify(handler.payloads));
  }

  @TestMethod
  public async stopsTheRepliesOfItsOwnChatWithoutAsking(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.Denied);
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf("teamrun_cancel_replies", new ChangeServices(), handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c1" }, permissions));

    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual(JSON.stringify([{ chatId: "c1" }]), JSON.stringify(handler.payloads));
  }

  @TestMethod
  public async answersACancelWithTheIdAndTeammateOfEachStoppedReplyAndOfEachWhoseHelpersItStoppedWithoutTheirSteps(): Promise<void> {
    const steps = Array.from({ length: 3_000 }, (_, index) => new MessageDetail(index, DetailKind.Command, `$ step ${index}`, { output: "line ".repeat(200) }, "t"));
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const stopped = [
      new ChatStoppedReply(new Message("r1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Cancelled, steps, provenance, "t", "t", "t", [], "t2", "Bob"), false),
      new ChatStoppedReply(new Message("r2", "c1", 2, MessageAuthor.Provider, null, MessageStatus.Cancelled, [], provenance, "t", null, "t"), false),
      new ChatStoppedReply(new Message("r3", "c1", 0, MessageAuthor.Provider, null, MessageStatus.Completed, steps, provenance, "t", "t", "t", [], "t3", "Ann"), true),
      new ChatStoppedReply(new Message("r4", "c1", 3, MessageAuthor.Provider, null, MessageStatus.Cancelled, steps, provenance, "t", "t", "t", [], "t2", "Bob"), true)
    ];

    const result = await MethodToolTests.toolOf("teamrun_cancel_replies", new ChangeServices(), RecordingMethod.answering(stopped.map(t => t.toJson())))
      .handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c1" }, new ScriptedPermissions(() => PermissionDecision.Denied)));

    Assert.areEqual(JSON.stringify({
      stopped: [{ id: "r1", teammateId: "t2", teammateName: "Bob" }, { id: "r2", teammateId: null, teammateName: null }],
      helpersStopped: [{ id: "r3", teammateId: "t3", teammateName: "Ann" }, { id: "r4", teammateId: "t2", teammateName: "Bob" }]
    }),
      result.content.map(t => t.value).join("+"));
  }

  @TestMethod
  public async asksBeforeOpeningAProjectOrMovingEvenItsOwnChatToOneNamingTheFolderAndChangesNothingWhenDenied(): Promise<void> {
    using directory = new TemporaryDirectory();
    const fresh = await MethodToolTests.folderIn(directory, "new");
    const other = await MethodToolTests.folderIn(directory, "other");
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const allowing = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const denying = new ScriptedPermissions(() => PermissionDecision.Denied);

    await MethodToolTests.toolOf("teamrun_open_project", services, handler).handleAsync(MethodToolTests.callOf("c4/t1", { folder: fresh }, allowing));
    await MethodToolTests.toolOf("teamrun_move_chat", services, handler)
      .handleAsync(MethodToolTests.callOf("c4/t1", { chat_id: "c4", project_id: "p1" }, allowing));
    await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_open_project", services, handler)
      .handleAsync(MethodToolTests.callOf("c4/t1", { folder: other }, denying)), ToolFailureException);
    await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_move_chat", services, handler)
      .handleAsync(MethodToolTests.callOf("c4/t1", { chat_id: "c4", project_id: "p1" }, denying)), ToolFailureException);

    Assert.areEqual(JSON.stringify([
      [fresh, "Open the folder \"new\" as a project", "Medium", [["Folder", "Code", fresh]]],
      ["c4", "Move the chat \"Notes\" to the project \"Site\"", "Medium",
        [["Chat", "Text", "Notes"], ["Project", "Text", "Site"], ["Folder", "Code", "/work/site"]]]
    ]), JSON.stringify(allowing.requests.map(t => [t.subject, t.title, t.risk, t.details.map(u => [u.label, u.kind, u.value])])));
    Assert.areEqual(2, denying.requests.length);
    Assert.areEqual(JSON.stringify([{ rootPath: fresh }, { chatId: "c4", projectId: "p1", expectedFiles: 0 }]), JSON.stringify(handler.payloads));
  }

  @TestMethod
  public async refusesTheChangesItsCallersReplyCouldntRecord(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const cases: readonly RefusalCase[] = [
      new RefusalCase("teamrun_forget_project", { project_id: "p1" }, "A teammate can't forget the project of the chat it is answering in, since its reply couldn't record the result."),
      new RefusalCase("teamrun_delete_chat", { chat_id: "c1" }, "A teammate can't delete the chat it is answering in, since its reply couldn't record the result."),
      new RefusalCase("teamrun_delete_chat", { chat_id: "c2" },
        "A teammate can't delete a chat in the project it is answering in, since TeamRun changes no chat of a project while a turn runs there."),
      new RefusalCase("teamrun_remove_teammate_from_chat", { chat_id: "c1", teammate_id: "t1" },
        "A teammate can't remove itself from the chat it is answering in, since its reply couldn't record the result."),
      new RefusalCase("teamrun_delete_teammate", { teammate_id: "t1" }, "A teammate can't delete itself while it answers, since its reply couldn't record the result.")
    ];

    for (const item of cases) {
      const call = MethodToolTests.callOf("c1/t1", item.input, permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(item.tool, services, handler).handleAsync(call), ToolFailureException);
      Assert.areEqual(`Refused ${item.message}`, `${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
    }
    const allowed = [new ToolCase("teamrun_remove_teammate_from_chat", { chat_id: "c1", teammate_id: "t1" }), new ToolCase("teamrun_delete_teammate", { teammate_id: "t1" }),
      new ToolCase("teamrun_forget_project", { project_id: "p1" }), new ToolCase("teamrun_delete_chat", { chat_id: "c3" }),
      new ToolCase("teamrun_delete_chat", { chat_id: "missing" })];
    for (const item of allowed)
      await MethodToolTests.toolOf(item.tool, services, handler).handleAsync(MethodToolTests.callOf(item.tool === "teamrun_forget_project" ? "gone/t1" : "c1/default",
        item.input, permissions));
    await MethodToolTests.toolOf("teamrun_delete_chat", services, handler).handleAsync(MethodToolTests.callOf("gone/t1", { chat_id: "c2" }, permissions));

    Assert.areEqual(6, handler.payloads.length);
    Assert.areEqual(5, permissions.requests.length);
  }

  @TestMethod
  public async writesAnOpenRemindersTimeInThePersonsFormatOnTheCardAndAsStoredToTheTeammate(): Promise<void> {
    const services = new ChangeServices();
    const dueAt = new Date(2026, 11, 29, 15, 0).toISOString();
    services.works.set("c3", new ChatWork([], [], 0, dueAt));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const tool = MethodToolTests.toolOf("teamrun_archive_chat", services, new RecordingMethod(() => Promise.resolve(null)));
    const askAsync = async (): Promise<void> => {
      await tool.handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c3", anyway: true }, permissions));
    };

    const failure = await Assert.throwsAsync(() => tool.handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c3" }, permissions)), ToolFailureException);
    await askAsync();
    services.settings.write("desktop.dateTimeFormat", "yyyy-MM-dd HH:mm");
    await askAsync();

    Assert.isTrue(failure.failure.message.includes(`a reminder is due at ${dueAt}.`), failure.failure.message);
    Assert.areEqual("a reminder is due at Dec 29, 2026, 3:00 PM|a reminder is due at 2026-12-29 15:00",
      permissions.requests.map(t => t.details.find(u => u.label === "Still open")?.value).join("|"));
  }

  @TestMethod
  public async refusesToArchiveAChatWithOpenWorkBeforeAskingAndNamesTheWorkToThePersonWhenItIsArchivedAnyway(): Promise<void> {
    const services = new ChangeServices();
    services.works.set("c3", new ChatWork(["Ann"], [], 1, null));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const tool = MethodToolTests.toolOf("teamrun_archive_chat", services, handler);
    const call = MethodToolTests.callOf("c1/t1", { chat_id: "c3" }, permissions);

    const failure = await Assert.throwsAsync(() => tool.handleAsync(call), ToolFailureException);
    const asked = [permissions.requests.length, handler.payloads.length].join();
    await tool.handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c3", anyway: true }, permissions));
    for (const chatId of ["c2", "missing"])
      await tool.handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: chatId }, permissions));

    const work = "Ann still replies and a background task still runs";
    Assert.areEqual(`Refused The chat isn't archived yet: in it, ${work}. That goes on when the chat is archived anyway, so ask for it with "anyway".`,
      `${failure.failure.code} ${failure.failure.message}`);
    Assert.isFalse(call.hasMarkedSending);
    Assert.areEqual("0,0", asked);
    Assert.areEqual("c3,c2,missing", handler.payloads.map(t => t["chatId"]).join());
    Assert.areEqual(JSON.stringify([[["Chat", "Guide"], ["Project", "Docs"], ["Still open", work]], [["Chat", "Bugs"], ["Project", "Site"]]]),
      JSON.stringify(permissions.requests.map(t => t.details.map(u => [u.label, u.value]))));
  }

  @TestMethod
  public async letsAChatWithoutAProjectChangeAnotherSuchChatOrAProjectAndShowsNoProjectForIt(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf("teamrun_delete_chat", services, handler).handleAsync(MethodToolTests.callOf("c4/t1", { chat_id: "c5" }, permissions));
    await MethodToolTests.toolOf("teamrun_forget_project", services, handler).handleAsync(MethodToolTests.callOf("c4/t1", { project_id: "p1" }, permissions));
    await MethodToolTests.toolOf("teamrun_cancel_replies", services, handler).handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c4" }, permissions));

    Assert.areEqual(3, handler.payloads.length);
    Assert.areEqual("3,none,none", handler.payloads.map(t => t["expectedFiles"] ?? "none").join(","));
    Assert.areEqual(JSON.stringify([["c5", "Delete the chat \"Scratch\" and the 3 files it holds", [["Chat", "Text", "Scratch"], ["Files", "Text", "3"]]],
      ["p1", "Forget the project \"Site\" and delete its 2 chats", [["Project", "Text", "Site"], ["Folder", "Code", "/work/site"], ["Chats", "Text", "2"]]],
      ["c4", "Stop the replies in the chat \"Notes\"", [["Chat", "Text", "Notes"]]]]),
    JSON.stringify(permissions.requests.map(t => [t.subject, t.title, t.details.map(u => [u.label, u.kind, u.value])])));
  }

  @TestMethod
  public async refusesToMoveAChatWithoutAProjectWhoseFolderHoldsFilesAndMovesAnEmptyOneAChatOfAProjectOrPassesAnUnknownOneOn(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const call = MethodToolTests.callOf("c1/t1", { chat_id: "c5", project_id: "p1" }, permissions);

    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_move_chat", services, handler).handleAsync(call), ToolFailureException);
    for (const chatId of ["c4", "c3", "missing"])
      await MethodToolTests.toolOf("teamrun_move_chat", services, handler).handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: chatId, project_id: "p1" }, permissions));

    Assert.areEqual("Refused A teammate can't move a chat without a project whose folder holds files; the person moves it with Move to project… in TeamRun's window, which asks first.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.isFalse(call.hasMarkedSending);
    Assert.areEqual("c4,c3,missing", handler.payloads.map(t => t["chatId"]).join(","));
    Assert.areEqual("0,0,0", handler.payloads.map(t => t["expectedFiles"]).join(","));
  }

  @TestMethod
  public async failsWithoutChangingWhenThePersonDoesntAllowIt(): Promise<void> {
    const cases: readonly DecisionCase[] = [
      new DecisionCase(PermissionDecision.Denied, "Denied The person didn't allow it, so nothing changed."),
      new DecisionCase(PermissionDecision.DeniedAlways, "Denied The person didn't allow it, so nothing changed."),
      new DecisionCase(PermissionDecision.Expired, "Expired Nobody answered in time, so nothing changed."),
      new DecisionCase(PermissionDecision.Withdrawn, "Withdrawn The call ended before the person answered, so nothing changed.")
    ];
    const handler = new RecordingMethod(() => Promise.resolve(null));

    for (const item of cases) {
      const call = MethodToolTests.callOf("c1/t1", { chat_id: "c3" }, new ScriptedPermissions(() => item.decision));
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_delete_chat", new ChangeServices(), handler).handleAsync(call),
        ToolFailureException);
      Assert.areEqual(item.expected, `${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
    }

    Assert.areEqual(0, handler.payloads.length);
  }

  @TestMethod
  public async failsAsStaleWhenWhatThePersonAllowedChangedOrWentFirst(): Promise<void> {
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const renaming = new ScriptedPermissions(() => {
      services.chats[2] = new Chat("c3", "p2", "Handbook", MethodToolTests.at, MethodToolTests.at);
      return PermissionDecision.AllowedOnce;
    });
    const removing = new ScriptedPermissions(() => {
      services.teammates.splice(1, 1);
      return PermissionDecision.AllowedOnce;
    });
    const adding = new ScriptedPermissions(() => {
      services.folderFiles.set("c5", 4);
      return PermissionDecision.AllowedOnce;
    });

    const renamed = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_delete_chat", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c3" }, renaming)), ToolFailureException);
    const removed = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_delete_teammate", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { teammate_id: "t2" }, removing)), ToolFailureException);
    const added = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_delete_chat", services, handler)
      .handleAsync(MethodToolTests.callOf("c4/t1", { chat_id: "c5" }, adding)), ToolFailureException);

    for (const failure of [renamed, removed, added])
      Assert.areEqual("Stale What the person allowed changed before TeamRun acted, so nothing changed.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual(0, handler.payloads.length);
  }

  @TestMethod
  public async refusesADeleteOrMoveWhoseChatsFilesCantBeCountedAtTheAskTheCheckAfterItOrTheGuard(): Promise<void> {
    const services = new ChangeServices();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const counting = services.countFiles;
    const unreadable = (): number => {
      throw new Error("EACCES: permission denied, scandir");
    };
    const asking = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const breaking = new ScriptedPermissions(() => {
      services.countFiles = unreadable;
      return PermissionDecision.AllowedOnce;
    });

    services.countFiles = unreadable;
    const asked = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_delete_chat", services, handler)
      .handleAsync(MethodToolTests.callOf("c4/t1", { chat_id: "c5" }, asking)), ToolFailureException);
    const guarded = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_move_chat", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c5", project_id: "p1" }, asking)), ToolFailureException);
    services.countFiles = counting;
    const checked = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_delete_chat", services, handler)
      .handleAsync(MethodToolTests.callOf("c4/t1", { chat_id: "c5" }, breaking)), ToolFailureException);

    for (const failure of [asked, guarded, checked])
      Assert.areEqual("Refused Couldn't count the chat's files, so nothing changed.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual("0 1 0", `${asking.requests.length} ${breaking.requests.length} ${handler.payloads.length}`);
  }

  @TestMethod
  public async leavesAChangeWhoseSubjectIsGoneForItsMethodToRefuse(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const missing = new RecordingMethod(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.NotFound, "No such item."))));
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_forget_project", { project_id: "p9" }), new ToolCase("teamrun_delete_chat", { chat_id: "c9" }),
      new ToolCase("teamrun_remove_teammate_from_chat", { chat_id: "c9", teammate_id: "t1" }), new ToolCase("teamrun_remove_teammate_from_chat", { chat_id: "c1", teammate_id: "t9" }),
      new ToolCase("teamrun_remove_teammate_from_chat", { chat_id: "c1", teammate_id: "t2" }), new ToolCase("teamrun_create_teammate", { name: "Cy", provider_id: "v9" }),
      new ToolCase("teamrun_update_teammate", { teammate_id: "t1", provider_id: "v9" }), new ToolCase("teamrun_delete_teammate", { teammate_id: "t9" })
    ];

    for (const item of cases) {
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(item.tool, services, missing)
        .handleAsync(MethodToolTests.callOf("c2/t2", item.input, permissions)), ToolFailureException);
      Assert.areEqual("OutcomeUncertain teamrun.notFound No such item.", `${failure.failure.code} ${failure.failure.moduleCode} ${failure.failure.message}`);
    }

    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual(cases.length, missing.payloads.length);
  }

  @TestMethod
  public async reportsAMethodsFailureAsUncertainSinceItCameAfterThePointOfNoReturn(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const cases: readonly ErrorCase[] = [
      new ErrorCase(new MethodFailureException(new Failure(FailureCode.Conflict, "Taken.")), "OutcomeUncertain teamrun.conflict Taken."),
      new ErrorCase(new MethodFailureException(new Failure(FailureCode.Unavailable, "Closing.")), "OutcomeUncertain teamrun.unavailable Closing."),
      new ErrorCase(new Error("Broken."), "OutcomeUncertain null Broken."),
      new ErrorCase("Lost.", "OutcomeUncertain null Lost.")
    ];

    for (const item of cases) {
      const call = MethodToolTests.callOf("c1/t1", { chat_id: "c2", title: "Known bugs" }, permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_rename_chat", new ChangeServices(),
        new RecordingMethod(() => Promise.reject(item.error))).handleAsync(call), ToolFailureException);
      Assert.areEqual(item.expected, `${failure.failure.code} ${String(failure.failure.moduleCode ?? null)} ${failure.failure.message}`);
      Assert.isTrue(call.hasMarkedSending);
    }
  }

  @TestMethod
  public async asksForEachOrganizationChangeWithWhatItChangesAndSendsItsMethodThePlacedPayload(): Promise<void> {
    const services = MethodToolTests.organized();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_create_organization", { name: "Shop" }),
      new ToolCase("teamrun_rename_organization", { organization_id: "o1", name: "Studio 2" }),
      new ToolCase("teamrun_move_organization", { organization_id: "o1", order: 1 }),
      new ToolCase("teamrun_delete_organization", { organization_id: "o1" }),
      new ToolCase("teamrun_create_unit", { organization_id: "o1", name: "Ops", lead_id: "t2", under_teammate_id: "t1" }),
      new ToolCase("teamrun_update_unit", { organization_id: "o1", unit_id: "d2", name: "Site", type_id: "y9", lead_id: null }),
      new ToolCase("teamrun_update_unit", { organization_id: "o1", unit_id: "d2", color: "teal" }),
      new ToolCase("teamrun_update_unit", { organization_id: "o1", unit_id: "d2", color: null }),
      new ToolCase("teamrun_move_unit", { organization_id: "o1", unit_id: "d2", under_unit_id: null, order: 0 }),
      new ToolCase("teamrun_delete_unit", { organization_id: "o1", unit_id: "d1" }),
      new ToolCase("teamrun_place_teammate", { organization_id: "o1", teammate_id: "t2", under_unit_id: "d2" }),
      new ToolCase("teamrun_remove_teammate_from_organization", { organization_id: "o1", teammate_id: "t2" })
    ];

    const handler = new RecordingMethod(() => Promise.resolve(null));
    for (const item of cases)
      await MethodToolTests.toolOf(item.tool, services, handler).handleAsync(MethodToolTests.callOf("c1/t1", item.input, permissions));

    Assert.areEqual(JSON.stringify([
      { folder: null, name: "Shop" },
      { organizationId: "o1", name: "Studio 2" },
      { organizationId: "o1", order: 1 },
      { organizationId: "o1" },
      { leaderId: "t2", organizationId: "o1", name: "Ops", parent: { kind: "Teammate", id: "t1" }, typeId: "y1" },
      { organizationId: "o1", departmentId: "d2", name: "Site", typeId: "y9", leaderId: null },
      { organizationId: "o1", departmentId: "d2", color: "teal" },
      { organizationId: "o1", departmentId: "d2", color: null },
      { organizationId: "o1", departmentId: "d2", order: 0, parent: { kind: "Person", id: null } },
      { organizationId: "o1", departmentId: "d1" },
      { organizationId: "o1", teammateId: "t2", parent: { kind: "Department", id: "d2" }, order: 0 },
      { parent: null, order: 0, organizationId: "o1", teammateId: "t2" }
    ]), JSON.stringify(handler.payloads));
    const studio = ["Organization", "Text", "Studio"];
    Assert.areEqual(JSON.stringify([
      ["teamrun.createOrganization", "Shop", "Create the organization \"Shop\"", "Medium", [["Name", "AgentText", "Shop"]]],
      ["teamrun.renameOrganization", "o1", "Rename the organization \"Studio\"", "Medium", [studio, ["Name", "AgentText", "Studio 2"]]],
      ["teamrun.moveOrganization", "o1", "Move the organization \"Studio\"", "Medium", [studio, ["Position", "AgentText", "2"]]],
      ["teamrun.deleteOrganization", "o1", "Delete the organization \"Studio\"", "High", [studio, ["Units", "Text", "2"], ["Teammates", "Text", "2"]]],
      ["teamrun.createUnit", "o1.Ops", "Add the unit \"Ops\" to \"Studio\"", "Medium", [studio, ["Name", "AgentText", "Ops"], ["Type", "AgentText", "Team"],
        ["Reports to", "AgentText", "Ada"], ["Lead", "AgentText", "Bo"]]],
      ["teamrun.updateUnit", "o1.d2", "Change the unit \"Web\"", "Medium", [studio, ["Unit", "Text", "Web"], ["Name", "AgentText", "Site"], ["Type", "AgentText", "y9"],
        ["Lead", "AgentText", "None"]]],
      ["teamrun.updateUnit", "o1.d2", "Change the unit \"Web\"", "Medium", [studio, ["Unit", "Text", "Web"], ["Color", "AgentText", "teal"]]],
      ["teamrun.updateUnit", "o1.d2", "Change the unit \"Web\"", "Medium", [studio, ["Unit", "Text", "Web"], ["Color", "AgentText", "The type's color"]]],
      ["teamrun.moveUnit", "o1.d2", "Move the unit \"Web\"", "Medium", [studio, ["Unit", "Text", "Web"], ["Under", "AgentText", "Top of the organization"],
        ["Position", "AgentText", "1"]]],
      ["teamrun.deleteUnit", "o1.d1", "Delete the unit \"Design\"", "High", [studio, ["Unit", "Text", "Design"]]],
      ["teamrun.placeTeammate", "o1.t2", "Place Bo in \"Studio\"", "Medium", [studio, ["Teammate", "Text", "Bo"], ["Under", "AgentText", "Web"],
        ["Position", "AgentText", "1"]]],
      ["teamrun.removeTeammateFromOrganization", "o1.t2", "Remove Bo from \"Studio\"", "Medium", [studio, ["Teammate", "Text", "Bo"]]]
    ]), JSON.stringify(permissions.requests.map(t => [t.action, t.subject, t.title, t.risk, t.details.map(u => [u.label, u.kind, u.value])])));
  }

  @TestMethod
  public async keepsAMovedUnitOrTeammatesParentAndPlaceWhenTheCallNamesNoneAndPutsANewOneLastAtTheTopWithTheOrganizationsFirstType(): Promise<void> {
    const services = MethodToolTests.organized();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_move_unit", { organization_id: "o1", unit_id: "d2" }),
      new ToolCase("teamrun_place_teammate", { organization_id: "o1", teammate_id: "t1" }),
      new ToolCase("teamrun_place_teammate", { organization_id: "o2", teammate_id: "t2" }),
      new ToolCase("teamrun_create_unit", { organization_id: "o2", name: "Ops" }),
      new ToolCase("teamrun_create_unit", { organization_id: "o2", name: "QA", type_id: "y1" }),
      new ToolCase("teamrun_update_unit", { organization_id: "o1", unit_id: "d1", lead_id: "t2" })
    ];

    const handler = new RecordingMethod(() => Promise.resolve(null));
    for (const item of cases)
      await MethodToolTests.toolOf(item.tool, services, handler).handleAsync(MethodToolTests.callOf("c1/t1", item.input, permissions));

    Assert.areEqual(JSON.stringify([
      { organizationId: "o1", departmentId: "d2", parent: { kind: "Department", id: "d1" }, order: 0 },
      { organizationId: "o1", teammateId: "t1", parent: { kind: "Person", id: null }, order: 0 },
      { organizationId: "o2", teammateId: "t2", parent: { kind: "Person", id: null }, order: 1 },
      { leaderId: null, organizationId: "o2", name: "Ops", parent: { kind: "Person", id: null } },
      { leaderId: null, organizationId: "o2", name: "QA", typeId: "y1", parent: { kind: "Person", id: null } },
      { organizationId: "o1", departmentId: "d1", leaderId: "t2" }
    ]), JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify([
      ["Under", "Design"], ["Under", "Top of the organization"], ["Under", "Top of the organization"], ["Under", "Top of the organization"], ["Lead", "None"],
      ["Type", "y1"], ["Under", "Top of the organization"], ["Lead", "None"], ["Lead", "Bo"]
    ]), JSON.stringify(permissions.requests.flatMap(t => t.details.filter(u => ["Under", "Type", "Lead"].includes(u.label)).map(u => [u.label, u.value]))));
    Assert.areEqual("Organization,Unit,Lead", permissions.requests.at(-1)?.details.map(t => t.label).join(","));
  }

  @TestMethod
  public async refusesAnOrganizationChangeOutsideTheCallersOrganizationsOrUnderTwoParentsWithoutAskingOrCallingItsMethod(): Promise<void> {
    const services = MethodToolTests.organized();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const outside = "A teammate can change only an organization it belongs to.";
    const cases: readonly RefusalCase[] = [
      new RefusalCase("teamrun_rename_organization", { organization_id: "o1", name: "X" }, outside),
      new RefusalCase("teamrun_delete_organization", { organization_id: "o3" }, outside),
      new RefusalCase("teamrun_move_unit", { organization_id: "o9", unit_id: "d1" }, outside),
      new RefusalCase("teamrun_place_teammate", { organization_id: "o1", teammate_id: "t2", under_unit_id: "d1", under_teammate_id: "t1" },
        "Name at most one of under_unit_id or under_teammate_id.")
    ];

    for (const [index, item] of cases.entries()) {
      const call = MethodToolTests.callOf(index === 0 ? "c1/default" : "c1/t1", item.input, permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(item.tool, services, handler).handleAsync(call), ToolFailureException);
      Assert.areEqual(`Refused ${item.message}`, `${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
    }

    Assert.areEqual(0, handler.payloads.length);
    Assert.areEqual(0, permissions.requests.length);
  }

  @TestMethod
  public async changesNoOrganizationWhenThePersonDoesntAllowIt(): Promise<void> {
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const call = MethodToolTests.callOf("c1/t1", { organization_id: "o1", unit_id: "d1" }, new ScriptedPermissions(() => PermissionDecision.Denied));

    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_delete_unit", MethodToolTests.organized(), handler).handleAsync(call),
      ToolFailureException);

    Assert.areEqual("Denied The person didn't allow it, so nothing changed.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.isFalse(call.hasMarkedSending);
    Assert.areEqual(0, handler.payloads.length);
  }

  @TestMethod
  public async refusesACallWhoseScopeNamesNoChatAndTeammateWithoutAskingOrCallingItsMethod(): Promise<void> {
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const call = MethodToolTests.callOf("c1", { chat_id: "c2", title: "Known bugs" }, permissions);

    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_rename_chat", new ChangeServices(), handler).handleAsync(call),
      ToolFailureException);

    Assert.areEqual("Refused The call names no chat and teammate, so nothing changed.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual(0, handler.payloads.length);
    Assert.areEqual(0, permissions.requests.length);
  }

  @TestMethod
  public async refusesAnOrganizationChangeWhoseCardCantBeBuiltWithoutAskingOrSendingIt(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_create_unit", { organization_id: "o1", name: "X", under_teammate_id: "t9" }),
      new ToolCase("teamrun_create_unit", { organization_id: "o1", name: "X", under_unit_id: "d9" }),
      new ToolCase("teamrun_create_unit", { organization_id: "o1", name: "X", lead_id: "t9" }),
      new ToolCase("teamrun_update_unit", { organization_id: "o1", unit_id: "d9", name: "X" }),
      new ToolCase("teamrun_update_unit", { organization_id: "o1", unit_id: "d1", lead_id: "t9" }),
      new ToolCase("teamrun_move_unit", { organization_id: "o1", unit_id: "d1", under_teammate_id: "t9" }),
      new ToolCase("teamrun_place_teammate", { organization_id: "o1", teammate_id: "t2", under_teammate_id: "t9" }),
      new ToolCase("teamrun_place_teammate", { organization_id: "o1", teammate_id: "t9" }),
      new ToolCase("teamrun_rename_unit_type", { organization_id: "o1", type_id: "y9", name: "X" }),
      new ToolCase("teamrun_delete_unit_type", { organization_id: "o1", type_id: "y9" })
    ];

    const refused: string[] = [];
    for (const item of [...cases, new ToolCase("teamrun_rename_organization", { organization_id: "o1", name: "X" })]) {
      const services = item.tool === "teamrun_rename_organization" ? new FirstFindServices(MethodToolTests.organized()) : MethodToolTests.organized();
      const call = MethodToolTests.callOf("c1/t1", item.input, permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(item.tool, services, handler).handleAsync(call), ToolFailureException);
      refused.push(`${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
    }

    const missing = "Refused The organization, unit, unit type or teammate this change names doesn't exist, so nothing changed.";
    Assert.areEqual(JSON.stringify(refused.map(() => missing)), JSON.stringify(refused));
    Assert.areEqual(cases.length + 1, refused.length);
    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual(0, handler.payloads.length);
  }

  @TestMethod
  public async asksForEachUnitTypeChangeWithWhatItChangesAndSendsItsMethodThePayload(): Promise<void> {
    const services = MethodToolTests.organized();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_create_unit_type", { organization_id: "o2", name: "Squad" }),
      new ToolCase("teamrun_rename_unit_type", { organization_id: "o1", type_id: "y1", name: "Crew" }),
      new ToolCase("teamrun_delete_unit_type", { organization_id: "o1", type_id: "y1" })
    ];

    const handler = new RecordingMethod(() => Promise.resolve(null));
    for (const item of cases)
      await MethodToolTests.toolOf(item.tool, services, handler).handleAsync(MethodToolTests.callOf("c1/t1", item.input, permissions));

    Assert.areEqual(JSON.stringify([
      { organizationId: "o2", name: "Squad" },
      { organizationId: "o1", typeId: "y1", name: "Crew" },
      { organizationId: "o1", typeId: "y1" }
    ]), JSON.stringify(handler.payloads));
    const studio = ["Organization", "Text", "Studio"];
    Assert.areEqual(JSON.stringify([
      ["teamrun.createUnitType", "o2.Squad", "Add the unit type \"Squad\" to \"Lab\"", "Medium", [["Organization", "Text", "Lab"], ["Name", "AgentText", "Squad"]]],
      ["teamrun.renameUnitType", "o1.y1", "Rename the unit type \"Team\"", "Medium", [studio, ["Unit type", "Text", "Team"], ["Name", "AgentText", "Crew"]]],
      ["teamrun.deleteUnitType", "o1.y1", "Delete the unit type \"Team\"", "High", [studio, ["Unit type", "Text", "Team"]]]
    ]), JSON.stringify(permissions.requests.map(t => [t.action, t.subject, t.title, t.risk, t.details.map(u => [u.label, u.kind, u.value])])));
  }

  @TestMethod
  public async refusesAUnitTypeChangeOutsideTheCallersOrganizationsWithoutAskingOrCallingItsMethod(): Promise<void> {
    const services = MethodToolTests.organized();
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_create_unit_type", { organization_id: "o3", name: "Squad" }),
      new ToolCase("teamrun_rename_unit_type", { organization_id: "o3", type_id: "y1", name: "Crew" }),
      new ToolCase("teamrun_delete_unit_type", { organization_id: "o1", type_id: "y1" })
    ];

    for (const [index, item] of cases.entries()) {
      const call = MethodToolTests.callOf(index === 2 ? "c1/default" : "c1/t1", item.input, permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(item.tool, services, handler).handleAsync(call), ToolFailureException);
      Assert.areEqual("Refused A teammate can change only an organization it belongs to.", `${failure.failure.code} ${failure.failure.message}`);
    }

    Assert.areEqual(0, handler.payloads.length);
    Assert.areEqual(0, permissions.requests.length);
  }

  @TestMethod
  public async placesATeammateAtTheTopOfTheOrganizationItCreatesAndPlacesNoneForTheDefaultTeammate(): Promise<void> {
    const at = MethodToolTests.at;
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const shop = new Organization("o4", "Shop", null, 3, at, at, [], [], []).toJson();
    const handler = new RecordingMethod(() => Promise.resolve(shop));
    const placer = new RecordingMethod(() => Promise.resolve(null));
    const services = new ChangeServices();
    const change = TeamRunChanges.all.find(t => t.descriptor.name === "teamrun_create_organization");
    Assert.isDefined(change);
    const tool = new MethodTool("teamrun", change, handler, services.createSubjects(), services.chatsService, placer);

    const created = await tool.handleAsync(MethodToolTests.callOf("c1/t1", { name: "Shop" }, permissions));
    await tool.handleAsync(MethodToolTests.callOf("c1/default", { name: "Shop" }, permissions));

    Assert.areEqual(JSON.stringify([JSON.stringify(shop)]), JSON.stringify(created.content.map(t => t.value)));
    Assert.areEqual(2, handler.payloads.length);
    Assert.areEqual(JSON.stringify([{ organizationId: "o4", teammateId: "t1", parent: { kind: "Person", id: null }, order: 0 }]), JSON.stringify(placer.payloads));
    Assert.areEqual(JSON.stringify([
      ["Create the organization \"Shop\"", [["Name", "AgentText", "Shop"], ["At its top", "AgentText", "Ada"]]],
      ["Create the organization \"Shop\"", [["Name", "AgentText", "Shop"]]]
    ]), JSON.stringify(permissions.requests.map(t => [t.title, t.details.map(u => [u.label, u.kind, u.value])])));
  }

  @TestMethod
  public async givesTheCreatedOrganizationAndWhyWhenPlacingItsCreatorFailsWithoutCreatingItAgain(): Promise<void> {
    const at = MethodToolTests.at;
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const shop = new Organization("o4", "Shop", null, 3, at, at, [], [], []).toJson();
    const handler = new RecordingMethod(() => Promise.resolve(shop));
    const placer = new RecordingMethod(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.NotFound, "No such teammate."))));
    const services = new ChangeServices();
    const change = TeamRunChanges.all.find(t => t.descriptor.name === "teamrun_create_organization");
    Assert.isDefined(change);
    const tool = new MethodTool("teamrun", change, handler, services.createSubjects(), services.chatsService, placer);

    const created = await tool.handleAsync(MethodToolTests.callOf("c1/t1", { name: "Shop" }, permissions));

    Assert.areEqual(JSON.stringify([JSON.stringify(shop), "The organization o4 was created, but placing you at its top failed: No such teammate. The organization tools "
      + "refuse you there until the person places you in it; don't create it again."]), JSON.stringify(created.content.map(t => t.value)));
    Assert.areEqual(1, handler.payloads.length);
    Assert.areEqual(1, placer.payloads.length);
  }

  @TestMethod
  public async refusesToCreateAnOrganizationForAMissingTeammateWithoutAskingOrCreatingIt(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const placer = new RecordingMethod(() => Promise.resolve(null));
    const services = new ChangeServices();
    const change = TeamRunChanges.all.find(t => t.descriptor.name === "teamrun_create_organization");
    Assert.isDefined(change);
    const tool = new MethodTool("teamrun", change, handler, services.createSubjects(), services.chatsService, placer);

    const failure = await Assert.throwsAsync(() => tool.handleAsync(MethodToolTests.callOf("c1/t9", { name: "Shop" }, permissions)), ToolFailureException);

    Assert.areEqual("Refused The organization, unit, unit type or teammate this change names doesn't exist, so nothing changed.",
      `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual(JSON.stringify([0, 0, 0]), JSON.stringify([permissions.requests.length, handler.payloads.length, placer.payloads.length]));
  }

  @TestMethod
  public async asksForEachChatFolderChangeWithTheChatAndTheFolderAlsoInTheCallersOwnChatBeforeCallingItsMethod(): Promise<void> {
    using directory = new TemporaryDirectory();
    const plans = await MethodToolTests.folderIn(directory, "plans");
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const cases: readonly ToolCase[] = [
      new ToolCase("teamrun_attach_chat_folder", { chat_id: "c4", folder: plans }),
      new ToolCase("teamrun_attach_chat_folder", { chat_id: "c5", folder: plans }),
      new ToolCase("teamrun_add_chat_folder", { chat_id: "c2", folder: plans }),
      new ToolCase("teamrun_remove_chat_folder", { chat_id: "c4", folder: "/work/site/" })
    ];

    for (const item of cases)
      await MethodToolTests.toolOf(item.tool, services, handler).handleAsync(MethodToolTests.callOf("c4/t1", item.input, permissions));

    Assert.areEqual(JSON.stringify([
      { chatId: "c4", folder: plans }, { chatId: "c5", folder: plans }, { chatId: "c2", folder: plans }, { chatId: "c4", folder: "/work/site" }
    ]), JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify([
      ["teamrun.attachChatFolder", "c4", "Attach a main folder to the chat \"Notes\"", "Medium", ["AllowOnce", "Deny"],
        [["Chat", "Text", "Notes"], ["Folder", "Code", plans], ["Replaces", "Code", "/work/notes"]]],
      ["teamrun.attachChatFolder", "c5", "Attach a main folder to the chat \"Scratch\"", "Medium", ["AllowOnce", "Deny"],
        [["Chat", "Text", "Scratch"], ["Folder", "Code", plans]]],
      ["teamrun.addChatFolder", "c2", "Add an extra folder to the chat \"Bugs\"", "Medium", ["AllowOnce", "Deny"],
        [["Chat", "Text", "Bugs"], ["Folder", "Code", plans]]],
      ["teamrun.removeChatFolder", "c4", "Remove an extra folder from the chat \"Notes\"", "Medium", ["AllowOnce", "Deny"],
        [["Chat", "Text", "Notes"], ["Folder", "Code", "/work/site"], ["As given", "Code", "/work/site/"]]]
    ]), JSON.stringify(permissions.requests.map(t => [t.action, t.subject, t.title, t.risk, t.options, t.details.map(u => [u.label, u.kind, u.value])])));
    Assert.areEqual(JSON.stringify([...Array<string>(4).fill(`attached ${plans}`), ...Array<string>(2).fill(`folder of null ${plans}`)]),
      JSON.stringify(services.checkedFolders));
  }

  @TestMethod
  public async refusesAChatFolderChangeWithTheReasonBeforeAskingOrCallingItsMethod(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const incomplete = "Name exactly one of chat_id or teammate_id, with organization_id only beside teammate_id.";
    const cases: readonly RefusalCase[] = [
      new RefusalCase("teamrun_attach_chat_folder", { chat_id: "c5", folder: "work/plans" }, "The folder \"work/plans\" is not a full path, so nothing changed."),
      new RefusalCase("teamrun_attach_chat_folder", { chat_id: "c5", folder: "/work/gone" }, `The folder "${resolve("/work/gone")}" doesn't exist, so nothing changed.`),
      new RefusalCase("teamrun_add_chat_folder", { chat_id: "c5", folder: "/work/gone" }, `The folder "${resolve("/work/gone")}" doesn't exist, so nothing changed.`),
      new RefusalCase("teamrun_add_chat_folder", { chat_id: "c5", folder: "/work/far" },
        `The folder "${resolve("/work/far")}" can't be read or didn't answer in time, so nothing changed.`),
      new RefusalCase("teamrun_add_chat_folder", { chat_id: "c5", folder: "/work/plans" }, `The folder "${resolve("/work/plans")}" doesn't exist, so nothing changed.`),
      new RefusalCase("teamrun_attach_chat_folder", { chat_id: "c1", folder: "/work/plans" },
        "The chat \"Release\" is in a project, whose folder is its main folder, so nothing changed."),
      new RefusalCase("teamrun_remove_chat_folder", { chat_id: "c4", folder: "/work/notes" },
        "The folder \"/work/notes\" isn't one of the chat \"Notes\"'s extra folders, so nothing changed."),
      new RefusalCase("teamrun_add_chat_folder", { folder: "/work/plans" }, incomplete),
      new RefusalCase("teamrun_add_chat_folder", { chat_id: "c5", teammate_id: "t2", folder: "/work/plans" }, incomplete),
      new RefusalCase("teamrun_add_chat_folder", { chat_id: "c5", organization_id: "o1", folder: "/work/plans" }, incomplete),
      new RefusalCase("teamrun_add_chat_folder", { teammate_id: "t2", folder: "/work/plans" }, incomplete)
    ];

    for (const item of cases) {
      const call = MethodToolTests.callOf("c4/t1", item.input, permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(item.tool, services, handler).handleAsync(call), ToolFailureException);
      Assert.areEqual(`Refused ${item.message}`, `${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
    }

    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([permissions.requests.length, handler.payloads.length]));
  }

  @TestMethod
  public async refusesAnAttachCoreWouldRefuseForARunningReplyOrTurnBeforeAskingAndSaysWhy(): Promise<void> {
    using directory = new TemporaryDirectory();
    const plans = await MethodToolTests.folderIn(directory, "plans");
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    services.attachRefusal = new ServiceException(ErrorCode.Conflict, "The chat \"c5\" already has a reply in progress.", ["c5"]);
    const call = MethodToolTests.callOf("c5/t1", { chat_id: "c5", folder: plans }, permissions);

    const tool = MethodToolTests.toolOf("teamrun_attach_chat_folder", services, handler);
    const failure = await Assert.throwsAsync(() => tool.handleAsync(call), ToolFailureException);
    services.attachRefusal = new Error("The database is gone.");
    const other = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_attach_chat_folder", services, handler)
      .handleAsync(MethodToolTests.callOf("c5/t1", { chat_id: "c5", folder: plans }, permissions)), Error);

    Assert.areEqual(`Refused ${RuntimeResources.formatAttachRefused("The chat \"c5\" already has a reply in progress.")}`,
      `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual("The database is gone.", other.message);
    Assert.isFalse(call.hasMarkedSending);
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([permissions.requests.length, handler.payloads.length]));
  }

  @TestMethod
  public async letsCoreRefuseAFolderChangeToAChatThatDoesntExistWithoutAsking(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.NotFound, "No such chat."))));

    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_attach_chat_folder", new ChangeServices(), handler)
      .handleAsync(MethodToolTests.callOf("c4/t1", { chat_id: "c9", folder: "/work/plans" }, permissions)), ToolFailureException);

    Assert.areEqual("OutcomeUncertain No such chat.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify([permissions.requests.length, handler.payloads.length]));
  }

  @TestMethod
  public async changesTheFoldersOfADirectReportsOrganizationChatOpeningItFirst(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const opener = new RecordingMethod(() => Promise.resolve({ organizationId: "o1", chatId: "c5", made: true }));
    using directory = new TemporaryDirectory();
    const plans = await MethodToolTests.folderIn(directory, "plans");

    for (const input of [{ teammate_id: "t2", folder: plans }, { teammate_id: "t2", organization_id: "o1", folder: plans }])
      await MethodToolTests.folderToolOf("teamrun_attach_chat_folder", services, handler, opener).handleAsync(MethodToolTests.callOf("c1/t1", input, permissions));

    Assert.areEqual(JSON.stringify([{ teammateId: "t1", reportId: "t2", organizationId: null }, { teammateId: "t1", reportId: "t2", organizationId: "o1" }]),
      JSON.stringify(opener.payloads));
    Assert.areEqual(JSON.stringify([{ chatId: "c5", folder: plans }, { chatId: "c5", folder: plans }]), JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify(["c5", "c5"]), JSON.stringify(permissions.requests.map(t => t.subject)));
  }

  @TestMethod
  public async refusesAnOrganizationChatFolderChangeForTheDefaultTeammateOrAnotherThanADirectReport(): Promise<void> {
    const services = new ChangeServices();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const refusing = new RecordingMethod(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.InvalidParams, "Bo doesn't report to you."))));
    const failing = new RecordingMethod(() => Promise.reject(new Error("The database is closed.")));
    const cases: readonly [string, RecordingMethod, string][] = [
      ["c1/default", refusing, "Refused Only a teammate can use this."],
      ["c1/t1", refusing, "Refused Bo doesn't report to you."],
      ["c1/t1", failing, "OutcomeUncertain The database is closed."]
    ];

    for (const [scope, opener, expected] of cases) {
      const call = MethodToolTests.callOf(scope, { teammate_id: "t2", folder: "/work/plans" }, permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.folderToolOf("teamrun_add_chat_folder", services, handler, opener).handleAsync(call),
        ToolFailureException);
      Assert.areEqual(expected, `${failure.failure.code} ${failure.failure.message}`);
    }

    Assert.areEqual(JSON.stringify([1, 1, 0, 0]), JSON.stringify([refusing.payloads.length, failing.payloads.length, permissions.requests.length, handler.payloads.length]));
  }

  @TestMethod
  public async showsAndSendsTheFolderADotDotPathOrALinkNamesBesideThePathAsGiven(): Promise<void> {
    using directory = new TemporaryDirectory();
    const plans = await MethodToolTests.folderIn(directory, "plans");
    const root = await realpath(directory.path);
    mkdirSync(join(root, "a"));
    symlinkSync(plans, join(root, "link"), "junction");
    const dotted = `${root}${sep}a${sep}..${sep}plans`;
    const linked = join(root, "link");
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const services = new ChangeServices();

    await MethodToolTests.toolOf("teamrun_add_chat_folder", services, handler).handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c5", folder: dotted }, permissions));
    await MethodToolTests.toolOf("teamrun_attach_chat_folder", services, handler).handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c5", folder: linked }, permissions));
    await MethodToolTests.toolOf("teamrun_open_project", services, handler).handleAsync(MethodToolTests.callOf("c1/t1", { folder: linked }, permissions));

    Assert.areEqual(JSON.stringify([{ chatId: "c5", folder: plans }, { chatId: "c5", folder: plans }, { rootPath: plans }]), JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify([
      [["Chat", "Text", "Scratch"], ["Folder", "Code", plans], ["As given", "Code", dotted]],
      [["Chat", "Text", "Scratch"], ["Folder", "Code", plans], ["As given", "Code", linked]],
      [["Folder", "Code", plans], ["As given", "Code", linked]]
    ]), JSON.stringify(permissions.requests.map(t => t.details.map(u => [u.label, u.kind, u.value]))));
    Assert.areEqual(JSON.stringify([`folder of null ${plans}`, `folder of null ${plans}`, `attached ${linked}`, `attached ${linked}`,
      `folder of null ${linked}`, `folder of null ${linked}`]), JSON.stringify(services.checkedFolders));
  }

  @TestMethod
  public async removesAnExtraFolderAddedByALinkOrADotDotPathByThatSamePathSendingTheFolderAsTheChatKeepsIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    const plans = await MethodToolTests.folderIn(directory, "plans");
    const root = await realpath(directory.path);
    mkdirSync(join(root, "a"));
    symlinkSync(plans, join(root, "link"), "junction");
    const dotted = `${root}${sep}a${sep}..${sep}plans`;
    const linked = join(root, "link");
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const services = new ChangeServices();
    services.chats.push(ChangeServices.chatOf("c6", null, "Plans", null, [plans]));

    for (const folder of [linked, dotted, plans])
      await MethodToolTests.toolOf("teamrun_remove_chat_folder", services, handler).handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c6", folder }, permissions));

    Assert.areEqual(JSON.stringify(Array<object>(3).fill({ chatId: "c6", folder: plans })), JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify([
      [["Chat", "Text", "Plans"], ["Folder", "Code", plans], ["As given", "Code", linked]],
      [["Chat", "Text", "Plans"], ["Folder", "Code", plans], ["As given", "Code", dotted]],
      [["Chat", "Text", "Plans"], ["Folder", "Code", plans]]
    ]), JSON.stringify(permissions.requests.map(t => t.details.map(u => [u.label, u.kind, u.value]))));
    Assert.areEqual(JSON.stringify([`folder of null ${linked}`, `folder of null ${linked}`]), JSON.stringify(services.checkedFolders));
  }

  @TestMethod
  public async removesAnUnreachableExtraFolderByItsPathWithoutCheckingItAndRefusesAnUnreachableFolderThatIsntOne(): Promise<void> {
    const far = resolve("/work/far");
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const services = new ChangeServices();
    services.chats.push(ChangeServices.chatOf("c6", null, "Far", null, [far]));

    await MethodToolTests.toolOf("teamrun_remove_chat_folder", services, handler).handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c6", folder: far }, permissions));
    const removed = JSON.stringify([handler.payloads, services.checkedFolders]);
    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_remove_chat_folder", services, handler)
      .handleAsync(MethodToolTests.callOf("c1/t1", { chat_id: "c4", folder: far }, permissions)), ToolFailureException);

    Assert.areEqual(JSON.stringify([[{ chatId: "c6", folder: far }], []]), removed);
    Assert.areEqual(`Refused The folder "${far}" isn't one of the chat "Notes"'s extra folders, so nothing changed.`, `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual(JSON.stringify([1, [`folder of null ${far}`]]), JSON.stringify([permissions.requests.length, services.checkedFolders]));
  }

  @TestMethod
  @TestData("teamrun_add_chat_folder", 1)
  @TestData("teamrun_open_project", 0)
  public async failsAsStaleWithoutCallingItsMethodWhenTheGivenLinkLeadsElsewhereOnceAllowed(tool: string, folderRow: number): Promise<void> {
    using directory = new TemporaryDirectory();
    const one = await MethodToolTests.folderIn(directory, "one");
    const two = await MethodToolTests.folderIn(directory, "two");
    const link = join(await realpath(directory.path), "current");
    symlinkSync(one, link, "junction");
    const permissions = new ScriptedPermissions(() => {
      renameSync(link, `${link}-before`);
      symlinkSync(two, link, "junction");
      return PermissionDecision.AllowedOnce;
    });
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const call = MethodToolTests.callOf("c1/t1", tool === "teamrun_open_project" ? { folder: link } : { chat_id: "c5", folder: link }, permissions);

    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(tool, new ChangeServices(), handler).handleAsync(call), ToolFailureException);

    Assert.areEqual("Stale What the person allowed changed before TeamRun acted, so nothing changed.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual(JSON.stringify([one, 0]), JSON.stringify([permissions.requests[0]?.details[folderRow]?.value, handler.payloads.length]));
  }

  @TestMethod
  @TestData("teamrun_attach_chat_folder", "attached")
  @TestData("teamrun_add_chat_folder", "folder of null")
  @TestData("teamrun_open_project", "folder of null")
  public async asksWithTheGivenPathBeforeItLooksAtAFolderOnAnotherShareOnWindows(tool: string, check: string): Promise<void> {
    const services = MethodToolTests.onWindows();
    const looked: string[] = [];
    services.realPathOfAsync = t => {
      looked.push(t);
      return Promise.resolve("\\\\Far\\Share\\Plans");
    };
    const before: string[] = [];
    const permissions = new ScriptedPermissions(() => {
      before.push(JSON.stringify([services.checkedFolders, looked]));
      return PermissionDecision.AllowedOnce;
    });
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf(tool, services, handler).handleAsync(MethodToolTests.callOf("c1/t1", MethodToolTests.inputOf(tool, "\\\\far\\share\\old\\..\\plans"), permissions));

    Assert.areEqual("[[],[]]", before.join("|"));
    Assert.areEqual(JSON.stringify([[["Folder", "\\\\far\\share\\plans"], ["As given", "\\\\far\\share\\old\\..\\plans"]]]),
      JSON.stringify(permissions.requests.map(t => t.details.filter(u => u.label !== "Chat").map(u => [u.label, u.value]))));
    Assert.areEqual(JSON.stringify([[`${check} \\\\far\\share\\plans`], ["\\\\far\\share\\plans"]]), JSON.stringify([services.checkedFolders, looked]));
    Assert.areEqual(JSON.stringify([tool === "teamrun_open_project" ? { rootPath: "\\\\Far\\Share\\Plans" } : { chatId: "c5", folder: "\\\\Far\\Share\\Plans" }]),
      JSON.stringify(handler.payloads));
  }

  @TestMethod
  @TestData("teamrun_attach_chat_folder")
  @TestData("teamrun_add_chat_folder")
  @TestData("teamrun_open_project")
  public async refusesAFolderOnAnotherShareOnceAllowedWhenItIsMissingUnreadableOrReallyElsewhere(tool: string): Promise<void> {
    const services = MethodToolTests.onWindows();
    services.folderStates.set("\\\\far\\share\\gone", FolderState.Missing);
    services.folderStates.set("\\\\far\\share\\mute", FolderState.Unreachable);
    services.realPathOfAsync = t => t.endsWith("lost") ? Promise.reject(new Error("ENOENT")) : Promise.resolve("\\\\other\\share\\plans");
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const messages: string[] = [];

    for (const name of ["gone", "mute", "lost", "link"]) {
      const call = MethodToolTests.callOf("c1/t1", MethodToolTests.inputOf(tool, `\\\\far\\share\\${name}`), permissions);
      const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf(tool, services, handler).handleAsync(call), ToolFailureException);
      messages.push(`${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
    }

    Assert.areEqual(JSON.stringify([
      "Refused The folder \"\\\\far\\share\\gone\" doesn't exist, so nothing changed.",
      "Refused The folder \"\\\\far\\share\\mute\" can't be read or didn't answer in time, so nothing changed.",
      "Refused The folder \"\\\\far\\share\\lost\" doesn't exist, so nothing changed.",
      "Refused The folder \"\\\\far\\share\\link\" is really \"\\\\other\\share\\plans\", so nothing changed. Ask again with \"\\\\other\\share\\plans\" if that is the folder you mean."
    ]), JSON.stringify(messages));
    Assert.areEqual(JSON.stringify([4, 0]), JSON.stringify([permissions.requests.length, handler.payloads.length]));
  }

  @TestMethod
  public async neverLooksAtAFolderOnAnotherShareThePersonDenied(): Promise<void> {
    const services = MethodToolTests.onWindows();
    const call = MethodToolTests.callOf("c1/t1", MethodToolTests.inputOf("teamrun_add_chat_folder", "\\\\far\\share\\plans"),
      new ScriptedPermissions(() => PermissionDecision.Denied));

    await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_add_chat_folder", services, new RecordingMethod(() => Promise.resolve(null))).handleAsync(call),
      ToolFailureException);

    Assert.areEqual(0, services.checkedFolders.length);
  }

  @TestMethod
  @TestData("c1", "C:\\plans", "win32")
  @TestData("c6", "\\\\files\\project\\plans", "win32")
  @TestData("c7", "\\\\files\\attached\\plans", "win32")
  @TestData("c7", "\\\\files\\extra\\plans", "win32")
  @TestData("c8", "\\\\files\\studio\\plans", "win32")
  @TestData("c9", "\\\\files\\studio\\plans", "win32")
  @TestData("c1", "//far/share/plans", "linux")
  @TestData("c1", "//far/share/plans", "darwin")
  public async looksBeforeItAsksAtALocalFolderOneOnAShareOfTheCallersChatAndAnyOffWindows(chatId: string, folder: string, platform: string): Promise<void> {
    const services = MethodToolTests.onWindows();
    services.platform = platform;
    let before = 0;
    const permissions = new ScriptedPermissions(() => {
      before = services.checkedFolders.length;
      return PermissionDecision.AllowedOnce;
    });
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf("teamrun_add_chat_folder", services, handler)
      .handleAsync(MethodToolTests.callOf(`${chatId}/t1`, MethodToolTests.inputOf("teamrun_add_chat_folder", folder), permissions));

    Assert.areEqual(JSON.stringify([1, 1]), JSON.stringify([before, handler.payloads.length]));
  }

  @TestMethod
  @TestData("teamrun_attach_chat_folder", "C:\\near\\far")
  @TestData("teamrun_add_chat_folder", "C:\\near\\far")
  @TestData("teamrun_open_project", "C:\\near\\far")
  @TestData("teamrun_add_chat_folder", "\\\\files\\attached\\notes\\far")
  @TestData("teamrun_add_chat_folder", "Z:\\")
  public async asksBeforeItLooksWhenALinkOrAMappedDriveLeadsToAnotherShareAndShowsItsTarget(tool: string, folder: string): Promise<void> {
    const services = MethodToolTests.onWindows();
    services.links.set("C:\\near\\far", "\\\\far\\share").set("\\\\files\\attached\\notes\\far", "\\\\far\\share");
    services.drives.set("Z", "\\\\far\\share");
    let before = -1;
    const permissions = new ScriptedPermissions(() => {
      before = services.checkedFolders.length;
      return PermissionDecision.AllowedOnce;
    });
    const handler = new RecordingMethod(() => Promise.resolve(null));
    const plans = `${folder.replace(/\\$/u, "")}\\plans`;

    await MethodToolTests.toolOf(tool, services, handler).handleAsync(MethodToolTests.callOf("c7/t1", MethodToolTests.inputOf(tool, plans), permissions));

    Assert.areEqual(JSON.stringify([0, 1, 1]), JSON.stringify([before, services.checkedFolders.length, handler.payloads.length]));
    Assert.areEqual(JSON.stringify([["Folder", "\\\\far\\share\\plans"], ["As given", plans]]),
      JSON.stringify(permissions.requests[0]?.details.filter(t => t.label !== "Chat").map(t => [t.label, t.value])));
    Assert.isTrue(JSON.stringify(handler.payloads).includes(JSON.stringify("\\\\far\\share\\plans")));
    Assert.isFalse(services.readLinks.some(t => t.startsWith("\\\\far")));
  }

  @TestMethod
  public async refusesAFolderWhoseWayDoesNotAnswerInTimeBeforeItAsks(): Promise<void> {
    const services = MethodToolTests.onWindows();
    services.silentFolders.push("\\\\files\\attached\\plans");
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const handler = new RecordingMethod(() => Promise.resolve(null));

    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_add_chat_folder", services, handler)
      .handleAsync(MethodToolTests.callOf("c7/t1", MethodToolTests.inputOf("teamrun_add_chat_folder", "\\\\files\\attached\\plans"), permissions)), ToolFailureException);

    Assert.areEqual("The folder \"\\\\files\\attached\\plans\" can't be read or didn't answer in time, so nothing changed.", failure.failure.message);
    Assert.areEqual(JSON.stringify([0, 0, 0]), JSON.stringify([permissions.requests.length, handler.payloads.length, services.checkedFolders.length]));
  }

  @TestMethod
  @TestData("\\\\far\\share\\plans")
  @TestData("C:\\near\\far\\plans")
  @TestData("Z:\\plans")
  @TestData("\\\\files\\attached\\silent")
  public async refusesToRemoveAFolderThatIsNoExtraOneWithoutALookAtAnotherShare(folder: string): Promise<void> {
    const services = MethodToolTests.onWindows();
    services.links.set("C:\\near\\far", "\\\\far\\share");
    services.drives.set("Z", "\\\\far\\share");
    services.silentFolders.push("\\\\files\\attached\\silent");
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    const failure = await Assert.throwsAsync(() => MethodToolTests.toolOf("teamrun_remove_chat_folder", services, new RecordingMethod(() => Promise.resolve(null)))
      .handleAsync(MethodToolTests.callOf("c7/t1", { chat_id: "c7", folder }, permissions)), ToolFailureException);

    Assert.areEqual(`The folder "${folder}" isn't one of the chat "Files"'s extra folders, so nothing changed.`, failure.failure.message);
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([permissions.requests.length, services.checkedFolders.length]));
    Assert.isFalse(services.readLinks.some(t => t.startsWith("\\\\far")));
  }

  @TestMethod
  @TestData("C:\\near\\far\\plans")
  @TestData("Z:\\plans")
  public async removesAnExtraFolderOnAnotherShareByALinkOrADriveThatLeadsToItWithoutALook(folder: string): Promise<void> {
    const services = MethodToolTests.onWindows();
    services.links.set("C:\\near\\far", "\\\\far\\share");
    services.drives.set("Z", "\\\\far\\share");
    services.chats.push(ChangeServices.chatOf("c10", null, "Far", null, ["\\\\Far\\share\\plans"]));
    const handler = new RecordingMethod(() => Promise.resolve(null));

    await MethodToolTests.toolOf("teamrun_remove_chat_folder", services, handler)
      .handleAsync(MethodToolTests.callOf("c7/t1", { chat_id: "c10", folder }, new ScriptedPermissions(() => PermissionDecision.AllowedOnce)));

    Assert.areEqual(JSON.stringify([{ chatId: "c10", folder: "\\\\Far\\share\\plans" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, services.checkedFolders.length);
  }

  private static onWindows(): ChangeServices {
    const at = MethodToolTests.at;
    const services = new ChangeServices();
    services.platform = "win32";
    services.realPathOfAsync = t => Promise.resolve(t);
    services.projects.push(new Project("p3", "Share", "\\\\files\\project\\site", at));
    services.organizations.push(new Organization("o1", "Studio", "\\\\files\\studio\\work", 0, at, at, [], [], [new TeammatePlacement("t1", OrganizationParent.person, 0)]));
    services.chats.push(ChangeServices.chatOf("c6", "p3", "Site"),
      ChangeServices.chatOf("c7", null, "Files", "\\\\files\\attached\\notes", ["\\\\files\\extra\\notes"]),
      new Chat("c8", null, "Report", at, at, false, null, null, false, null, false, [], false, false, null, new OrganizationChat("o1", "t1")),
      new Chat("c9", null, "Studio plans", at, at, false, null, null, false, null, false, [], false, false, null, null, new ChatPlace("o1", OrganizationParent.teammate("t1"))));
    return services;
  }

  private static inputOf(tool: string, folder: string): JsonObject {
    return tool === "teamrun_open_project" ? { folder } : { chat_id: "c5", folder };
  }

  private static organized(): ChangeServices {
    const at = MethodToolTests.at;
    const services = new ChangeServices();
    services.organizations.push(new Organization("o1", "Studio", null, 0, at, at, [new NodeType("y1", "Team", null, null, at, at)], [
      new Department("d1", "Design", "y1", OrganizationParent.person, null, 0, at, at),
      new Department("d2", "Web", "y1", OrganizationParent.department("d1"), null, 0, at, at)
    ], [new TeammatePlacement("t1", OrganizationParent.person, 0), new TeammatePlacement("t2", OrganizationParent.department("d1"), 0)]),
    new Organization("o2", "Lab", null, 1, at, at, [], [], [new TeammatePlacement("t1", OrganizationParent.person, 0)]),
    new Organization("o3", "Shop", null, 2, at, at, [], [], [new TeammatePlacement("t2", OrganizationParent.person, 0)]));
    return services;
  }

  private static studio(): Organization {
    const at = "2026-11-28T10:00:00.000Z";
    const units = [new Department("d1", "Design", "y1", OrganizationParent.person, "t2", 0, at, at),
      new Department("d2", "Web", "y1", OrganizationParent.person, null, 1, at, at)];
    return new Organization("o1", "Studio", null, 0, at, at, [new NodeType("y1", "Team", null, null, at, at)], units,
      [new TeammatePlacement("t1", OrganizationParent.person, 0)]);
  }

  private static toolOf(name: string, services: ChangeServices, handler: IMethodHandler): MethodTool {
    const change = TeamRunChanges.all.find(t => t.descriptor.name === name);
    Assert.isDefined(change);
    return new MethodTool("teamrun", change, handler, services.createSubjects(), services.chatsService);
  }

  private static folderToolOf(name: string, services: ChangeServices, handler: IMethodHandler, opener: IMethodHandler): MethodTool {
    const change = TeamRunChanges.all.find(t => t.descriptor.name === name);
    Assert.isDefined(change);
    return new MethodTool("teamrun", change, handler, services.createSubjects(), services.chatsService, null, opener);
  }

  private static async folderIn(directory: TemporaryDirectory, name: string): Promise<string> {
    mkdirSync(directory.resolve(name));
    return await realpath(directory.resolve(name));
  }

  private static callOf(scope: string, input: JsonObject, permissions: IToolCallPermissions): ToolCall {
    return new ToolCall("s1", scope, {}, input, 30_000, new AbortController().signal, permissions);
  }
}

class FirstFindServices extends ChangeServices {
  public constructor(source: ChangeServices) {
    super();
    this.organizations.push(...source.organizations);
  }

  public override get organizationService(): IOrganizationService {
    return new FirstFindOrganizationService(this.organizations);
  }
}

class FirstFindOrganizationService extends FakeOrganizationService {
  private found: boolean = false;

  public override async findAsync(organizationId: string): Promise<Organization | null> {
    const organization = this.found ? null : await super.findAsync(organizationId);
    this.found = true;
    return organization;
  }
}

class MethodCase {
  public readonly scope: string;
  public readonly input: JsonObject;
  public readonly expected: string;

  public constructor(scope: string, input: JsonObject, expected: string) {
    this.scope = scope;
    this.input = input;
    this.expected = expected;
  }
}

class ToolCase {
  public readonly tool: string;
  public readonly input: JsonObject;

  public constructor(tool: string, input: JsonObject) {
    this.tool = tool;
    this.input = input;
  }
}

class RefusalCase {
  public readonly tool: string;
  public readonly input: JsonObject;
  public readonly message: string;

  public constructor(tool: string, input: JsonObject, message: string) {
    this.tool = tool;
    this.input = input;
    this.message = message;
  }
}

class DecisionCase {
  public readonly decision: PermissionDecision;
  public readonly expected: string;

  public constructor(decision: PermissionDecision, expected: string) {
    this.decision = decision;
    this.expected = expected;
  }
}

class ErrorCase {
  public readonly error: unknown;
  public readonly expected: string;

  public constructor(error: unknown, expected: string) {
    this.error = error;
    this.expected = expected;
  }
}
