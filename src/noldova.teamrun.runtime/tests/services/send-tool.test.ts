/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PermissionDecision, ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import { type ISenderSends, type ISenderTokens, Resources as CoreResources, SendAsk } from "@noldova/teamrun.core";
import { ErrorCode, Message, MessageAuthor, type MessageSendParams, MessageSendResult, MessageStatus, UrgentDelivery } from "@noldova/teamrun.protocol";
import { Resources, SendTool, TeamRunChanges } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class SendToolTests {
  private static readonly refused: RegExp = /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u;

  @TestMethod
  public async asksThePersonWhatCoreDescribesThenSendsInProcessWithTheStartsItAllowedAsTheTurnThatOpenedTheSession(): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    const permissions = SendToolTests.allowing();
    const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "@Bo please check this, @Nobody" }, permissions);

    const result = await SendToolTests.toolOf(sends).handleAsync(call);

    Assert.areEqual(JSON.stringify([["teamrun.sendMessage", "c2", "Send a message to the chat \"Bugs\"", "Medium", ["AllowOnce", "Deny"],
      [["Chat", "Text", "Bugs"], ["Starts", "Text", "Bo"], ["Folder", "Code", "/work/bugs"], ["Message", "AgentText", "@Bo please check this, @Nobody"]]]]),
    JSON.stringify(permissions.requests.map(t => [t.action, t.subject, t.title, t.risk, t.options, t.details.map(u => [u.label, u.kind, u.value])])));
    Assert.areEqual(JSON.stringify([["c2", "@Bo please check this, @Nobody", ["t2"], "token-1", null, null, false, "bound to Bo"]]),
      JSON.stringify(sends.sent.map(t => [t.params.chatId, t.params.text, t.params.mentionedTeammateIds, t.params.senderToken, t.params.requested,
        t.params.responderTeammateId, t.params.wakeWhenDone, t.binding])));
    Assert.areEqual(2, sends.described.length);
    Assert.areEqual("c2 token-1", sends.announced.map(t => `${t.chatId} ${t.senderToken}`).join(","));
    Assert.areEqual(0, sends.abandoned.length);
    Assert.isTrue(call.hasMarkedSending);
    const content = result.content.at(0);
    Assert.isDefined(content);
    Assert.areEqual(JSON.stringify(sends.result.toJson()), content.value);
    Assert.areEqual("teamrun:teamrun_send_message", content.origin);
  }

  @TestMethod
  public async namesEachResponderWithItsProviderAndModeOnTheCardBelowStarts(): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo", "bound to Bo", "Bo: Personal · Claude Code, Bypass permissions"));
    const permissions = SendToolTests.allowing();

    await SendToolTests.toolOf(sends).handleAsync(SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions));

    Assert.areEqual(JSON.stringify([["Chat", "Bugs"], ["Starts", "Bo"], ["Runs on", "Bo: Personal · Claude Code, Bypass permissions"], ["Folder", "/work/bugs"], ["Message", "Check this"]]),
      JSON.stringify(permissions.requests.flatMap(t => t.details.map(u => [u.label, u.value]))));
  }

  @TestMethod
  public async asksWithTheChatTitleCleanedOfControlAndBidirectionalControlCharactersAndShowsTheChatAsItIs(): Promise<void> {
    const sends = new ScriptedSends(new SendAsk("c2", "Bu\tgs\u202E", "Send a message to the chat \"Bu\tgs\u202E\"", "Bo", "/work/bugs", String.empty, "bound to Bo"));
    const permissions = SendToolTests.allowing();

    await SendToolTests.toolOf(sends).handleAsync(SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions));

    Assert.areEqual(JSON.stringify([["Send a message to the chat \"Bu gs\"", false, "Bu\tgs\u202E"]]),
      JSON.stringify(permissions.requests.map(t => [t.title, SendToolTests.refused.test(t.title), t.details[0]?.value])));
    Assert.areEqual(1, sends.sent.length);
  }

  @TestMethod
  public async keepsAJoinedEmojiInTheTitleWhileRemovingAnOverride(): Promise<void> {
    const sends = new ScriptedSends(new SendAsk("c2", "\u{1F469}\u200D\u{1F4BB} Bugs\u202E",
      "Send a message to the chat \"\u{1F469}\u200D\u{1F4BB} Bugs\u202E\"", "Bo", "/work/bugs", String.empty, "bound to Bo"));
    const permissions = SendToolTests.allowing();

    await SendToolTests.toolOf(sends).handleAsync(SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions));

    Assert.areEqual(JSON.stringify([["Send a message to the chat \"\u{1F469}\u200D\u{1F4BB} Bugs\"", false]]),
      JSON.stringify(permissions.requests.map(t => [t.title, SendToolTests.refused.test(t.title)])));
  }

  @TestMethod
  @TestData("\u061C")
  @TestData("\u200E")
  @TestData("\u200F")
  public async asksWithTheChatTitleCleanedOfAMarkDesktopRefusesAndSendsIt(mark: string): Promise<void> {
    const sends = new ScriptedSends(new SendAsk("c2", `Bu${mark}gs`, `Send a message to the chat "Bu${mark}gs"`, "Bo", "/work/bugs", String.empty, "bound to Bo"));
    const permissions = SendToolTests.allowing();

    await SendToolTests.toolOf(sends).handleAsync(SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions));

    Assert.areEqual(JSON.stringify([["Send a message to the chat \"Bugs\"", false, `Bu${mark}gs`]]),
      JSON.stringify(permissions.requests.map(t => [t.title, SendToolTests.refused.test(t.title), t.details[0]?.value])));
    Assert.areEqual(1, sends.sent.length);
  }

  @TestMethod
  @TestData(PermissionDecision.Denied, "Denied The person didn't allow it, so nothing changed.")
  @TestData(PermissionDecision.Expired, "Expired Nobody answered in time, so nothing changed.")
  @TestData(PermissionDecision.Withdrawn, "Withdrawn The call ended before the person answered, so nothing changed.")
  public async sendsNothingWhenThePersonDoesntAllowIt(decision: PermissionDecision, expected: string): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, new ScriptedPermissions(() => decision));

    const failure = await Assert.throwsAsync(() => SendToolTests.toolOf(sends).handleAsync(call), ToolFailureException);

    Assert.areEqual(expected, `${failure.failure.code} ${failure.failure.message}`);
    Assert.isFalse(call.hasMarkedSending);
    Assert.areEqual(0, sends.sent.length);
    Assert.areEqual("send-1", sends.abandoned.join(","));
  }

  @TestMethod
  public async abandonsNothingForASendCoreAnnouncedNothingFor(): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    sends.isAnnouncing = false;
    const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, new ScriptedPermissions(() => PermissionDecision.Denied));

    await Assert.throwsAsync(() => SendToolTests.toolOf(sends).handleAsync(call), ToolFailureException);

    Assert.areEqual("1 0", `${sends.announced.length} ${sends.abandoned.length}`);
  }

  @TestMethod
  public async asksAgainForASendWhoseBindingChangedOnceThePersonAllowedItAndSendsWhatTheLastAllowShowed(): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"), SendToolTests.askOf("Ada"));
    const permissions = SendToolTests.allowing();
    const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions);

    await SendToolTests.toolOf(sends).handleAsync(call);

    Assert.areEqual(JSON.stringify(["Bo", "Ada"]), JSON.stringify(permissions.requests.map(t => t.details[1]?.value)));
    Assert.areEqual(JSON.stringify(["bound to Ada"]), JSON.stringify(sends.sent.map(t => t.binding)));
    Assert.isTrue(call.hasMarkedSending);
  }

  @TestMethod
  public async refusesAsStaleASendWhoseBindingKeepsChangingOnceThePersonAllowsItSendingNothing(): Promise<void> {
    const cases: readonly ScriptedSends[] = [
      new ScriptedSends(...["Bo", "Ada", "Ada", "Cy", "Cy", "Di"].map(t => SendToolTests.askOf(t))),
      new ScriptedSends(...["Bo", "Bo", "Bo", "Bo", "Bo", "Bo"].map((t, i) => SendToolTests.askOf(t, `bound to ${t} on account ${Math.ceil(i / 2)}`)))];

    for (const sends of cases) {
      const permissions = SendToolTests.allowing();
      const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions);
      const failure = await Assert.throwsAsync(() => SendToolTests.toolOf(sends).handleAsync(call), ToolFailureException);
      Assert.areEqual("Stale What the person allowed changed before TeamRun acted, so nothing changed.", `${failure.failure.code} ${failure.failure.message}`);
      Assert.isFalse(call.hasMarkedSending);
      Assert.areEqual(`${CoreResources.sendAskRounds} 0`, `${permissions.requests.length} ${sends.sent.length}`);
    }
  }

  @TestMethod
  public async asksAgainWhenCoreFindsTheBindingChangedAsItSendsAndRefusesAsStaleOnceTheAsksRunOutMarkingNothingSent(): Promise<void> {
    const changed = (): ServiceException => new ServiceException(ErrorCode.Conflict, CoreResources.sendChangedBeforeAllowed, ["c2"]);
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    sends.failures.push(changed());
    const permissions = SendToolTests.allowing();
    const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions);
    const runOut = new ScriptedSends(SendToolTests.askOf("Bo"));
    runOut.failures.push(changed(), changed(), changed());
    const outPermissions = SendToolTests.allowing();
    const outCall = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, outPermissions);

    await SendToolTests.toolOf(sends).handleAsync(call);
    const failure = await Assert.throwsAsync(() => SendToolTests.toolOf(runOut).handleAsync(outCall), ToolFailureException);

    Assert.areEqual("2 2 true false", `${permissions.requests.length} ${sends.sent.length} ${call.hasMarkedSending} ${call.hasMarkedNothingSent}`);
    Assert.areEqual("Stale What the person allowed changed before TeamRun acted, so nothing changed.", `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual(`${CoreResources.sendAskRounds} ${CoreResources.sendAskRounds} true`, `${outPermissions.requests.length} ${runOut.sent.length} ${outCall.hasMarkedNothingSent}`);
  }

  @TestMethod
  public async passesOnAnotherConflictAsItSendsAsAnUncertainOutcomeAskingOnce(): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    sends.failure = new ServiceException(ErrorCode.Conflict, "The chat already has a reply in progress.", ["c2"]);
    const permissions = SendToolTests.allowing();
    const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this" }, permissions);

    const failure = await Assert.throwsAsync(() => SendToolTests.toolOf(sends).handleAsync(call), ToolFailureException);

    Assert.areEqual("OutcomeUncertain teamrun.conflict", `${failure.failure.code} ${failure.failure.moduleCode}`);
    Assert.areEqual("1 1 false", `${permissions.requests.length} ${sends.sent.length} ${call.hasMarkedNothingSent}`);
  }

  @TestMethod
  public async asksToBeWokenOnlyWhenWakeWhenDoneIsTrue(): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    const tool = SendToolTests.toolOf(sends);

    for (const wake of [true, false, "yes"])
      await tool.handleAsync(SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this", wake_when_done: wake }, SendToolTests.allowing()));

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify(sends.sent.map(t => t.params.wakeWhenDone)));
    const schema = JSON.stringify(TeamRunChanges.send.inputSchema);
    Assert.isTrue(schema.includes("\"wake_when_done\":{\"type\":\"boolean\""), schema);
    Assert.isTrue(schema.includes("\"required\":[\"chat_id\",\"text\"]"), schema);
  }

  @TestMethod
  public async sendsAnUrgentMessageOnlyWhenUrgentIsTrueAndSaysWhatItIsFor(): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    const tool = SendToolTests.toolOf(sends);

    for (const urgent of [true, false, "yes"])
      await tool.handleAsync(SendToolTests.callOf("s1", { chat_id: "c2", text: "Stop, use the other branch", urgent }, SendToolTests.allowing()));

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify(sends.sent.map(t => t.params.urgent)));
    for (const schema of [TeamRunChanges.send, TeamRunChanges.messageReport].map(t => JSON.stringify(t.inputSchema)))
      for (const words of ["\"urgent\":{\"type\":\"boolean\"", "only to stop or correct work that is running", "an ordinary message is right"])
        Assert.isTrue(schema.includes(words), schema);
  }

  @TestMethod
  public async tellsTheSenderInWordsWhereAnUrgentMessageWent(): Promise<void> {
    for (const delivery of Object.values(UrgentDelivery)) {
      const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
      sends.result = new MessageSendResult(sends.result.sent, [], null, null, delivery);

      const result = await SendToolTests.toolOf(sends).handleAsync(SendToolTests.callOf("s1", { chat_id: "c2", text: "Stop", urgent: true }, SendToolTests.allowing()));

      Assert.areEqual(JSON.stringify({ urgentNote: Resources.urgentNotes[delivery], ...sends.result.toJson() }), result.content.at(0)?.value);
    }
  }

  @TestMethod
  public async refusesASessionWhoseTurnHasEndedAndPassesOnCoresFailureAskingNothingForASendCoreWouldRefuse(): Promise<void> {
    const sends = new ScriptedSends(null);
    sends.failure = new ServiceException(ErrorCode.NotFound, "No such chat.", ["c99"]);
    const permissions = SendToolTests.allowing();
    const tool = SendToolTests.toolOf(sends);
    const ended = SendToolTests.callOf("s2", { chat_id: "c2", text: "Done" }, permissions);

    const gone = await Assert.throwsAsync(() => tool.handleAsync(ended), ToolFailureException);
    const missing = await Assert.throwsAsync(() => tool.handleAsync(SendToolTests.callOf("s1", { chat_id: "c99", text: "Done" }, permissions)), ToolFailureException);

    Assert.areEqual("Refused This call's turn has ended, so it can't send as its teammate.", `${gone.failure.code} ${gone.failure.message}`);
    Assert.isFalse(ended.hasMarkedSending);
    Assert.areEqual("OutcomeUncertain teamrun.notFound No such chat.", `${missing.failure.code} ${missing.failure.moduleCode} ${missing.failure.message}`);
    Assert.areEqual(JSON.stringify([["c99", null]]), JSON.stringify(sends.sent.map(t => [t.params.chatId, t.binding])));
    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual("c99:send-1", `${sends.announced.map(t => t.chatId).join(",")}:${sends.abandoned.join(",")}`);
  }

  @TestMethod
  @TestData("chat_id", " ")
  @TestData("text", "")
  public async refusesABlankArgumentSendingNothingAndAskingNothing(name: string, value: string): Promise<void> {
    const sends = new ScriptedSends(SendToolTests.askOf("Bo"));
    const permissions = SendToolTests.allowing();
    const call = SendToolTests.callOf("s1", { chat_id: "c2", text: "Check this", [name]: value }, permissions);

    const failure = await Assert.throwsAsync(() => SendToolTests.toolOf(sends).handleAsync(call), ToolFailureException);

    Assert.areEqual(`Refused The argument ${name} needs text that isn't blank, so nothing changed.`, `${failure.failure.code} ${failure.failure.message}`);
    Assert.areEqual("0 0 0", `${sends.announced.length} ${sends.sent.length} ${permissions.requests.length}`);
    Assert.isFalse(call.hasMarkedSending);
  }

  private static askOf(starts: string, binding: string = `bound to ${starts}`, responders: string = String.empty): SendAsk {
    return new SendAsk("c2", "Bugs", "Send a message to the chat \"Bugs\"", starts, "/work/bugs", responders, binding);
  }

  private static allowing(): ScriptedPermissions {
    return new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
  }

  private static toolOf(sends: ISenderSends): SendTool {
    return new SendTool("teamrun", new SessionTokens(), sends, new ChangeServices().teammatesService);
  }

  private static callOf(session: string, input: JsonObject, permissions: ScriptedPermissions): ToolCall {
    return new ToolCall(session, "c1/t1", {}, input, 30_000, new AbortController().signal, permissions);
  }
}

class SessionTokens implements ISenderTokens {
  public senderTokenOf(session: string): string | null {
    return session === "s1" ? "token-1" : null;
  }
}

class SentParams {
  public readonly params: MessageSendParams;
  public readonly binding: string | null;

  public constructor(params: MessageSendParams, binding: string | null) {
    this.params = params;
    this.binding = binding;
  }
}

class ScriptedSends implements ISenderSends {
  public readonly described: MessageSendParams[] = [];
  public readonly sent: SentParams[] = [];
  public result: MessageSendResult = new MessageSendResult(new Message("m1", "c2", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null,
    "2026-11-02T10:00:00.000Z", null, "2026-11-02T10:00:00.000Z"), []);
  public readonly announced: MessageSendParams[] = [];
  public readonly abandoned: string[] = [];
  public failure: unknown = null;
  public readonly failures: unknown[] = [];
  public isAnnouncing: boolean = true;
  private readonly asks: readonly (SendAsk | null)[];

  public constructor(...asks: (SendAsk | null)[]) {
    this.asks = asks;
  }

  public describeSendAsync(params: MessageSendParams): Promise<SendAsk | null> {
    this.described.push(params);

    return Promise.resolve(this.asks[Math.min(this.described.length, this.asks.length) - 1] ?? null);
  }

  public sendAllowedAsync(params: MessageSendParams, binding: string | null): Promise<MessageSendResult> {
    this.sent.push(new SentParams(params, binding));
    const failure = this.failures.shift() ?? this.failure;

    return Object.isNull(failure) ? Promise.resolve(this.result) : Promise.reject(failure);
  }

  public announceSend(params: MessageSendParams): string | null {
    this.announced.push(params);

    return this.isAnnouncing ? `send-${this.announced.length}` : null;
  }

  public abandonSend(sendId: string): void {
    this.abandoned.push(sendId);
  }
}
