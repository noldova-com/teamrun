/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { type IMethodHandler, MethodFailureException, PermissionDecision, type RequestContext, ToolCall, ToolFailureCode,
  ToolFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type ISenderSends, type ISenderTokens, SendAsk } from "@noldova/teamrun.core";
import { Department, Message, MessageAuthor, type MessageSendParams, MessageSendResult, MessageStatus, NodeType, Organization, OrganizationParent,
  TeammatePlacement } from "@noldova/teamrun.protocol";
import { OrganizationPlaceTool, OrganizationReadTool, ReportTool, SendTool, TeamRunChanges, TeamRunTools } from "@noldova/teamrun.runtime";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class OrganizationToolsTests {
  @TestMethod
  public async readsTheCallingTeammatesPlaceAsAReadOnlyToolWithNoArguments(): Promise<void> {
    const places = [{ organizationId: "o1", name: "Noldova", manager: null, units: [], reports: [], chats: [] }];
    const handler = new RecordingMethod(() => Promise.resolve(places));
    const call = OrganizationToolsTests.callOf("c1/t1", {});

    const result = await new OrganizationPlaceTool("teamrun", handler).handleAsync(call);

    Assert.areEqual(JSON.stringify([{ teammateId: "t1" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify(places), result.content[0]?.value);
    Assert.areEqual("teamrun:teamrun_organization_place", result.content[0]?.origin);
    Assert.areEqual(true, TeamRunTools.organizationPlace.hints?.isReadOnly);
    Assert.areEqual(JSON.stringify({ type: "object", properties: {}, required: [], additionalProperties: false }),
      JSON.stringify(TeamRunTools.organizationPlace.inputSchema));
  }

  @TestMethod
  public async readsTheWholeOfEachOrganizationTheCallerIsPlacedInDepthFirstInPlacementOrderAsAReadOnlyTool(): Promise<void> {
    const tool = OrganizationToolsTests.readTool();

    const all = await tool.handleAsync(OrganizationToolsTests.callOf("c1/t1", {}));
    const one = await tool.handleAsync(OrganizationToolsTests.callOf("c1/t1", { organization_id: "o2" }));

    const lab = { id: "o2", name: "Lab", unitTypes: [], units: [], teammates: [{ id: "t1", name: "Ada", unitId: null, reportsToId: null }] };
    Assert.areEqual(JSON.stringify([{
      id: "o1", name: "Studio", unitTypes: [{ id: "y1", name: "Team" }],
      units: [
        { id: "d1", name: "Design", typeId: "y1", underUnitId: null, underTeammateId: null, leadId: "t1" },
        { id: "d2", name: "Web", typeId: "y1", underUnitId: "d1", underTeammateId: null, leadId: null },
        { id: "d3", name: "Ops", typeId: "y1", underUnitId: null, underTeammateId: "t1", leadId: null }
      ],
      teammates: [
        { id: "t2", name: "Bo", unitId: "d1", reportsToId: "t1" },
        { id: "t1", name: "Ada", unitId: null, reportsToId: null },
        { id: "t9", name: null, unitId: null, reportsToId: "t1" }
      ]
    }, lab]), all.content[0]?.value);
    Assert.areEqual(JSON.stringify([lab]), one.content[0]?.value);
    Assert.areEqual("teamrun:teamrun_read_organization", all.content[0]?.origin);
    Assert.areEqual(true, TeamRunTools.readOrganization.hints?.isReadOnly);
    Assert.areEqual("[]", JSON.stringify(TeamRunTools.readOrganization.inputSchema["required"]));
  }

  @TestMethod
  public async refusesToReadForTheDefaultTeammateOrAnOrganizationTheCallerIsntPlacedIn(): Promise<void> {
    const tool = OrganizationToolsTests.readTool();

    const fallback = await Assert.throwsAsync(() => tool.handleAsync(OrganizationToolsTests.callOf("c1/default", {})), ToolFailureException);
    const outside = await Assert.throwsAsync(() => tool.handleAsync(OrganizationToolsTests.callOf("c1/t1", { organization_id: "o3" })), ToolFailureException);
    const missing = await Assert.throwsAsync(() => tool.handleAsync(OrganizationToolsTests.callOf("c1/t1", { organization_id: "o9" })), ToolFailureException);
    const none = await tool.handleAsync(OrganizationToolsTests.callOf("c1/t8", {}));

    Assert.areEqual("Refused Only a teammate can use this; the default teammate has no place in an organization.",
      `${fallback.failure.code} ${fallback.failure.message}`);
    Assert.areEqual(JSON.stringify(["Refused A teammate can read only an organization it belongs to.", "Refused A teammate can read only an organization it belongs to."]),
      JSON.stringify([outside, missing].map(t => `${t.failure.code} ${t.failure.message}`)));
    Assert.areEqual("[]", none.content[0]?.value);
  }

  @TestMethod
  public async refusesTheDefaultTeammateAndCoresRefusalAndReportsAnyOtherFailureAsUncertain(): Promise<void> {
    const handler = new RecordingMethod(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.NotFound, "No such teammate."))));
    const tool = new OrganizationPlaceTool("teamrun", handler);

    const refused = await Assert.throwsAsync(() => tool.handleAsync(OrganizationToolsTests.callOf("c1/default", {})), ToolFailureException);
    const bare = await Assert.throwsAsync(() => tool.handleAsync(OrganizationToolsTests.callOf("c1", {})), ToolFailureException);
    const missing = await Assert.throwsAsync(() => tool.handleAsync(OrganizationToolsTests.callOf("c1/t9", {})), ToolFailureException);

    Assert.areEqual("Refused Only a teammate can use this; the default teammate has no place in an organization.",
      `${refused.failure.code} ${refused.failure.message}`);
    Assert.areEqual(String(refused.failure.message), String(bare.failure.message));
    Assert.areEqual("Refused teamrun.notFound No such teammate.", `${missing.failure.code} ${missing.failure.moduleCode} ${missing.failure.message}`);
    Assert.areEqual(JSON.stringify([{ teammateId: "t9" }]), JSON.stringify(handler.payloads));
    const broken = await Assert.throwsAsync(() => new OrganizationPlaceTool("teamrun", new RecordingMethod(() => Promise.reject(
      new MethodFailureException(new Failure(FailureCode.Unavailable, "Closing."))))).handleAsync(OrganizationToolsTests.callOf("c1/t1", {})), ToolFailureException);
    Assert.areEqual("OutcomeUncertain teamrun.unavailable Closing.", `${broken.failure.code} ${broken.failure.moduleCode} ${broken.failure.message}`);
    const thrown = await Assert.throwsAsync(() => new OrganizationPlaceTool("teamrun", new RecordingMethod(() => Promise.reject(new Error("Broken."))))
      .handleAsync(OrganizationToolsTests.callOf("c1/t1", {})), ToolFailureException);
    Assert.areEqual("OutcomeUncertain null Broken.", `${thrown.failure.code} ${String(thrown.failure.moduleCode ?? null)} ${thrown.failure.message}`);
  }

  @TestMethod
  public async opensTheReportsChatAndSendsThereAsTheCallersTurnAskingWithItsOwnNameAndAlwaysWakingIt(): Promise<void> {
    const handler = new RecordingMethod(() => Promise.resolve({ organizationId: "o1", chatId: "c7", made: true }));
    const sends = new ScriptedSends();
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const call = OrganizationToolsTests.callOf("c1/t1", { teammate_id: "t2", text: "Please review @Bo" }, permissions);

    const result = await OrganizationToolsTests.toolOf(handler, sends).handleAsync(call);
    await OrganizationToolsTests.toolOf(handler, sends).handleAsync(OrganizationToolsTests.callOf("c1/t1",
      { teammate_id: "t2", text: "Next", organization_id: "o1" }, permissions));

    Assert.areEqual(JSON.stringify([{ teammateId: "t1", reportId: "t2", organizationId: null }, { teammateId: "t1", reportId: "t2", organizationId: "o1" }]),
      JSON.stringify(handler.payloads));
    Assert.areEqual(JSON.stringify([["c7", "Please review @Bo", ["t2"], "token-1", true], ["c7", "Next", [], "token-1", true]]),
      JSON.stringify(sends.sent.map(t => [t.chatId, t.text, t.mentionedTeammateIds, t.senderToken, t.wakeWhenDone])));
    Assert.areEqual("teamrun.messageReport,teamrun.messageReport", permissions.requests.map(t => t.action).join(","));
    Assert.areEqual(JSON.stringify({ organizationId: "o1", chatId: "c7", made: true, sent: sends.result.toJson() }), result.content[0]?.value);
    Assert.areEqual("teamrun:teamrun_message_report", result.content[0]?.origin);
    Assert.isTrue(call.hasMarkedSending);
    const schema = JSON.stringify(TeamRunChanges.messageReport.inputSchema);
    Assert.isTrue(schema.includes("\"required\":[\"teammate_id\",\"text\"]"), schema);
    Assert.isFalse(schema.includes("wake_when_done"), schema);
    Assert.isTrue(TeamRunChanges.messageReport.description.includes("a new turn always brings the replies' last text"), TeamRunChanges.messageReport.description);
    Assert.areEqual("Medium", TeamRunChanges.messageReport.risk?.default);
  }

  @TestMethod
  public async sendsNothingWhenTheReportIsRefusedTheCallerIsTheDefaultTeammateOrThePersonDenies(): Promise<void> {
    const refusing = new RecordingMethod(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.InvalidParams,
      "Nova doesn't report to you directly; message Bo, who manages the way down to Nova."))));
    const opening = new RecordingMethod(() => Promise.resolve({ organizationId: "o1", chatId: "c7", made: false }));
    const sends = new ScriptedSends();
    const input = { teammate_id: "t4", text: "Check this" };

    const deeper = await Assert.throwsAsync(() => OrganizationToolsTests.toolOf(refusing, sends).handleAsync(OrganizationToolsTests.callOf("c1/t1", input)),
      ToolFailureException);
    const own = await Assert.throwsAsync(() => OrganizationToolsTests.toolOf(opening, sends).handleAsync(OrganizationToolsTests.callOf("c1/default", input)),
      ToolFailureException);
    const denied = await Assert.throwsAsync(() => OrganizationToolsTests.toolOf(opening, sends).handleAsync(OrganizationToolsTests.callOf("c1/t1", input,
      new ScriptedPermissions(() => PermissionDecision.Denied))), ToolFailureException);

    Assert.areEqual("Refused teamrun.invalidParams Nova doesn't report to you directly; message Bo, who manages the way down to Nova.",
      `${deeper.failure.code} ${deeper.failure.moduleCode} ${deeper.failure.message}`);
    Assert.areEqual("Refused", own.failure.code);
    Assert.areEqual("Denied", denied.failure.code);
    Assert.areEqual("1 1 1", `${opening.payloads.length} ${refusing.payloads.length} ${sends.abandoned.length}`);
    Assert.areEqual(0, sends.sent.length);
  }

  @TestMethod
  @TestData("teammate_id", " ")
  @TestData("text", "")
  @TestData("organization_id", "")
  public async refusesABlankArgumentOpeningAndSendingNothing(name: string, value: string): Promise<void> {
    const handler = new RecordingMethod(() => Promise.resolve({ organizationId: "o1", chatId: "c7", made: false }));
    const sends = new ScriptedSends();
    const call = OrganizationToolsTests.callOf("c1/t1", { teammate_id: "t2", text: "Check this", [name]: value });

    const failure = await Assert.throwsAsync(() => OrganizationToolsTests.toolOf(handler, sends).handleAsync(call), ToolFailureException);

    Assert.areEqual(ToolFailureCode.Refused, failure.failure.code);
    Assert.isTrue(failure.failure.message.includes(name), failure.failure.message);
    Assert.areEqual("0 0", `${handler.payloads.length} ${sends.sent.length}`);
  }

  private static toolOf(handler: IMethodHandler, sends: ISenderSends): ReportTool {
    return new ReportTool("teamrun", handler, new SendTool("teamrun", new SessionTokens(), sends, new ChangeServices().teammatesService));
  }

  private static readTool(): OrganizationReadTool {
    const at = "2026-12-05T10:00:00.000Z";
    const services = new ChangeServices();
    services.organizations.push(new Organization("o1", "Studio", null, 0, at, at, [new NodeType("y1", "Team", null, null, at, at)], [
      new Department("d1", "Design", "y1", OrganizationParent.person, "t1", 0, at, at),
      new Department("d2", "Web", "y1", OrganizationParent.department("d1"), null, 0, at, at),
      new Department("d3", "Ops", "y1", OrganizationParent.teammate("t1"), null, 0, at, at)
    ], [new TeammatePlacement("t1", OrganizationParent.person, 0), new TeammatePlacement("t2", OrganizationParent.department("d1"), 0),
      new TeammatePlacement("t9", OrganizationParent.teammate("t1"), 0)]),
    new Organization("o2", "Lab", null, 1, at, at, [], [], [new TeammatePlacement("t1", OrganizationParent.person, 0)]),
    new Organization("o3", "Shop", null, 2, at, at, [], [], [new TeammatePlacement("t2", OrganizationParent.person, 0)]));

    return new OrganizationReadTool(services.organizationService, services.teammatesService);
  }

  private static callOf(scope: string, input: JsonObject,
    permissions: ScriptedPermissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce)): ToolCall {
    return new ToolCall("s1", scope, {}, input, 30_000, new AbortController().signal, permissions);
  }
}

class RecordingMethod implements IMethodHandler {
  public readonly contexts: RequestContext[] = [];
  private readonly answer: () => Promise<JsonValue>;

  public constructor(answer: () => Promise<JsonValue>) {
    this.answer = answer;
  }

  public get payloads(): JsonObject[] {
    return this.contexts.map(t => t.payload as JsonObject);
  }

  public handleAsync(context: RequestContext): Promise<JsonValue> {
    this.contexts.push(context);
    return this.answer();
  }
}

class SessionTokens implements ISenderTokens {
  public senderTokenOf(session: string): string | null {
    return session === "s1" ? "token-1" : null;
  }
}

class ScriptedSends implements ISenderSends {
  public readonly sent: MessageSendParams[] = [];
  public readonly abandoned: string[] = [];
  public readonly result: MessageSendResult = new MessageSendResult(new Message("m1", "c7", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null,
    "2026-11-28T10:00:00.000Z", null, "2026-11-28T10:00:00.000Z"), []);
  private announced: number = 0;

  public describeSendAsync(params: MessageSendParams): Promise<SendAsk | null> {
    return Promise.resolve(new SendAsk(params.chatId, "Organization · Bo", "Send a message to the chat \"Organization · Bo\"", "Bo"));
  }

  public sendAllowedAsync(params: MessageSendParams): Promise<MessageSendResult> {
    this.sent.push(params);

    return Promise.resolve(this.result);
  }

  public announceSend(): string | null {
    this.announced += 1;

    return `send-${this.announced}`;
  }

  public abandonSend(sendId: string): void {
    this.abandoned.push(sendId);
  }
}
