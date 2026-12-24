/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, ChatEngine, Resources, type TurnSteer } from "@noldova/teamrun.core";
import { AbilityCell, AbilitySource, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ChatIdParams, ErrorCode, EventName, type Message,
  MessageDelivery, MessageIdParams, MessageSendParams, MessageStatus, MethodName, ProviderAbilities, ProviderAbility, ProviderKind, Request, RequestedSettings, Resources as ProtocolResources, type Response, SenderEnvironment, SteerHold,
  WaitingMessageIdParams, WaitingMessagesPayload } from "@noldova/teamrun.protocol";

import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { SaveGap } from "../../fixtures/save-gap.fixture.js";

@TestClass
export class SteeredWaitingTests {
  @TestMethod
  public async givesAWaitingMessageToTheRunningReplyOnceAndKeepsTheOthersInTheirOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const steers: TurnSteer[] = [];
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Tool);
    await chat.sendFromOtherAsync("b");
    const sent = await chat.sendFromOtherAsync("s", chat.ada, true);
    await chat.sendFromOtherAsync("c");

    const [first, second] = await Promise.all([SteeredWaitingTests.steerAsync(host, chat, "s"), SteeredWaitingTests.steerAsync(host, chat, "s")]);
    const third = await SteeredWaitingTests.steerAsync(host, chat, "s");
    const stored = await host.messages.findAsync(sent.sent.id);
    const waiting = await chat.replyToAsync("s");
    listener?.onSteerable?.(t => {
      steers.push(t);
      return Promise.resolve(true);
    });
    await host.until("the steered message", async () => (await chat.replyToAsync("s")).status === MessageStatus.Completed);
    const [reader, unread, read] = [await chat.replyToAsync("a"), await chat.replyToAsync("s"), await host.messages.findAsync(sent.sent.id)];
    const late = await SteeredWaitingTests.steerAsync(host, chat, "s");
    release();

    Assert.areEqual("a,b,c", (await chat.endsAsync(3)).split(",").filter(t => t !== BusyChat.wake).join());
    Assert.areEqual(JSON.stringify([sent.sent.id, sent.sent.id, sent.sent.id]), JSON.stringify([first, second, third].map(t => SteeredWaitingTests.idOf(t))));
    Assert.areEqual(JSON.stringify([{ steered: true }]), JSON.stringify(stored?.details.map(t => t.payload)));
    Assert.areEqual(MessageStatus.Pending, waiting.status);
    Assert.areEqual(1, steers.length);
    Assert.isTrue(steers[0]?.text.endsWith("@Ada #s") === true, String(steers[0]?.text));
    Assert.isFalse(steers[0]?.isPersonsOwn ?? true);
    Assert.areEqual(JSON.stringify([{ steered: true, [Resources.steeredIntoField]: reader.id }]), JSON.stringify(read?.details.map(t => t.payload)));
    Assert.areEqual(JSON.stringify([[Resources.urgentReadNote, { [ProtocolResources.readByField]: reader.id }]]),
      JSON.stringify(unread.details.map(t => [t.text, t.payload])));
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatReplyNotWaiting(unread.id)}`, SteeredWaitingTests.failureOf(late));
    const told = await chat.toldAsync();
    Assert.areEqual(1, told.length, told.join("|"));
    Assert.isTrue(told[0]?.includes(reader.id) === true, told.join("|"));
  }

  @TestMethod
  public async givesAnEarlierMessageSteeredLaterFirstAndBothAfterThePersons(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const steers: string[] = [];
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    for (const label of ["b", "c", "d"])
      await chat.sendFromOtherAsync(label);
    await SteeredWaitingTests.steerAsync(host, chat, "d");
    await SteeredWaitingTests.steerAsync(host, chat, "b");
    const mine = await chat.writeAsync("p");
    listener?.onSteerable?.(t => {
      steers.push(t.text.slice(-1));
      return Promise.resolve(true);
    });
    await chat.goOnAsync();
    const behind = steers.length;

    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(mine.id));
    await host.until("both", async () => (await chat.replyToAsync("d")).status === MessageStatus.Completed);
    release();

    Assert.areEqual("a,c", await chat.endsAsync(2));
    Assert.areEqual(0, behind);
    Assert.areEqual("b,d", steers.join());
  }

  @TestMethod
  public async givesAMessageThatStillWaitsAtTheReplysEndToTheNextReplyOrItsOwnTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const steers: string[] = [];
    const [release, releaseNext] = [chat.hold("a"), chat.hold("b")];
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    for (const label of ["b", "c", "d"])
      await chat.sendFromOtherAsync(label);
    await SteeredWaitingTests.steerAsync(host, chat, "c");
    chat.steer = t => {
      steers.push(t.text.slice(-1));
      return Promise.resolve(true);
    };
    release();
    await host.until("the next reply", async () => (await chat.replyToAsync("c")).status === MessageStatus.Completed);
    host.adapter.lastListener?.onSteerable?.(null);
    chat.steer = null;
    await SteeredWaitingTests.steerAsync(host, chat, "d");
    releaseNext();

    Assert.areEqual("a,b,d", await chat.endsAsync(3));
    Assert.areEqual("c", steers.join());
    Assert.areEqual(MessageStatus.Completed, (await chat.replyToAsync("d")).status);
  }

  @TestMethod
  public async letsAMessageTheReplyRefusesWaitInItsPlaceWithoutTheMark(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    chat.steer = () => Promise.resolve(false);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendFromOtherAsync("b");
    const sent = await chat.sendFromOtherAsync("s");
    const marks = (): string => host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => JSON.stringify(t.payload))
      .filter(t => t.includes(sent.sent.id) && t.includes("\"steered\":")).map(t => String(t.includes("\"steered\":true"))).join();

    const steered = await SteeredWaitingTests.steerAsync(host, chat, "s");
    await host.until("the refusal", () => marks() === "true,false");
    const status = (await chat.replyToAsync("s")).status;
    chat.steer = null;
    release();

    Assert.areEqual("a,b,s", await chat.endsAsync(3));
    Assert.isFalse(steered.hasErrors);
    Assert.areEqual(MessageStatus.Pending, status);
  }

  @TestMethod
  public async neverSendsASteeredMessageAgainWhoseReadingIsUnknown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    chat.steer = () => Promise.reject(new Error("gone"));
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendFromOtherAsync("s");

    await SteeredWaitingTests.steerAsync(host, chat, "s");
    await host.until("the failure", async () => (await chat.replyToAsync("s")).status === MessageStatus.Failed);
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(Resources.urgentUncertain, (await chat.replyToAsync("s")).details.at(-1)?.text);
  }

  @TestMethod
  @TestData("person")
  @TestData("several")
  @TestData("idle")
  @TestData("ending")
  @TestData("provider")
  public async refusesAMessageThatCantGoIntoARunningReply(reason: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = reason === "provider" ? await BusyChat.createAsync(host) : await SteeredWaitingTests.createAsync(host);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    const asked = reason === "person" ? [chat.ada, chat.bob] : [chat.ada];
    const own = await host.engine.sendAsync(new MessageSendParams(chat.home.id, `${asked.map(t => `@${t.name}`).join(" ")} #a`, null, null, [], asked.map(t => t.id)));
    await chat.startedAsync("a");
    host.adapter.lastListener?.onSteerable?.(null, reason === "ending" ? SteerHold.ReplyEnd : SteerHold.Tool);
    if (reason === "several")
      await host.engine.sendAsync(new MessageSendParams(chat.home.id, "@Ada @Bob #s", null, null, [], [chat.ada.id, chat.bob.id], null,
        SenderEnvironment.read(chat.requestOf("outsider").environment)));
    else
      await chat.sendFromOtherAsync("s", reason === "idle" ? chat.bob : chat.ada);

    const refused = await SteeredWaitingTests.dispatchAsync(host, reason === "person" ? Listed.at(own.replies, 1).id : (await chat.replyToAsync("s")).id);
    const unknown = await SteeredWaitingTests.dispatchAsync(host, "gone");
    const marked = (await chat.messagesAsync()).filter(t => SteeredWaitingTests.isMarked(t)).length;
    const offered = await SteeredWaitingTests.offeredAsync(host, chat);
    const expected = reason === "person" ? (await chat.replyToAsync("s")).id : String.empty;
    release();
    await chat.endsAsync(2);

    Assert.areEqual(`${ErrorCode.Conflict} ${reason === "ending" ? Resources.steerOnlyAtReplyEnd : Resources.messageNotSteerable}`,
      SteeredWaitingTests.failureOf(refused));
    Assert.areEqual(`${ErrorCode.NotFound} ${Resources.formatMessageNotFound("gone")}`, SteeredWaitingTests.failureOf(unknown));
    Assert.areEqual(0, marked);
    Assert.areEqual(expected, offered);
  }

  @TestMethod
  public async refusesAMessageWhoseSenderMayDoLessThanTheRunningReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    host.adapter.modeIds = ["bypass", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const release = chat.hold("a");
    await chat.startOutsiderAsync(new RequestedSettings("fake", null, null, null, "plan"));
    await chat.startAsync("a");
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Tool);
    const params = new MessageSendParams(chat.home.id, "@Ada #s", null, null, [], [chat.ada.id], null,
      SenderEnvironment.read(chat.requestOf("outsider").environment));
    await host.engine.sendAllowedAsync(params, (await host.engine.describeSendAsync(params))?.binding ?? null);

    const refused = await SteeredWaitingTests.steerAsync(host, chat, "s");
    const offered = await SteeredWaitingTests.offeredAsync(host, chat);
    await host.engine.cancelAsync(new MessageIdParams((await chat.replyToAsync("s")).id));
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.steerNeedsPermission}`, SteeredWaitingTests.failureOf(refused));
    Assert.areEqual(String.empty, offered);
  }

  @TestMethod
  public async refusesAMessageAHandOffHasJoinedSoThatItsReplyAnswersBoth(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    host.adapter.turnTexts = [[], ["@Ada please check it."]];
    const [releaseBob, release] = [chat.hold("b"), chat.hold("p")];
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("b", chat.bob);
    await chat.startedAsync("b");
    await chat.sendFromOtherAsync("s");
    await chat.writeAsync("p");
    releaseBob();
    await chat.startedAsync("p");
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Tool);

    const refused = await SteeredWaitingTests.steerAsync(host, chat, "s");
    release();
    const order = await chat.endsAsync(3);

    Assert.areEqual("b,p,s", order);
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.steerJoinedByHandOff}`, SteeredWaitingTests.failureOf(refused));
    Assert.isTrue(chat.requestOf("s").prompt.includes("please check it."), chat.requestOf("s").prompt);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async givesAMessageOnItsWayIntoTheReplyBeforeAHandOffThatComesLaterAndGetsItsOwnReply(isUrgent: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const steers: string[] = [];
    const releaseBob = chat.hold("b");
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    await chat.startOutsiderAsync();
    const reply = await SteeredWaitingTests.startAskingAsync(host, chat);
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    if (isUrgent)
      await chat.sendUrgentAsync("s");
    else {
      await chat.sendFromOtherAsync("s");
      await SteeredWaitingTests.steerAsync(host, chat, "s");
    }
    await chat.sendUrgentAsync("t");
    const offered = await SteeredWaitingTests.offeredAsync(host, chat);
    const steered = (await chat.replyToAsync("s")).id;
    releaseBob();
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("b")).status === MessageStatus.Completed);

    listener?.onSteerable?.(t => {
      steers.push(t.text.slice(-1));
      return Promise.resolve(true);
    });
    await host.until("both", async () => (await chat.replyToAsync("t")).status === MessageStatus.Completed);
    await SteeredWaitingTests.allowAsync(host, reply);
    await chat.endsAsync(3);

    Assert.areEqual("s,t", steers.join());
    Assert.areEqual(isUrgent ? String.empty : steered, offered);
    Assert.areEqual(Resources.urgentReadNote, (await chat.replyToAsync("s")).details.at(-1)?.text);
    Assert.areEqual(3, chat.order().length);
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes("please check it.") === true, host.adapter.requests.at(-1)?.prompt);
  }

  @TestMethod
  public async saysWhichMessagesCanGoInEachTimeThatChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const releaseBob = chat.hold("b");
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    await chat.startOutsiderAsync();
    const reply = await SteeredWaitingTests.startAskingAsync(host, chat);
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    const [first, second] = [await chat.sendFromOtherAsync("s"), await chat.sendFromOtherAsync("t")].map(t => Listed.at(t.replies, 0).id);
    const toldAsync = (what: string, expected: string): Promise<void> => host.until(what, () => SteeredWaitingTests.told(host, chat) === expected);

    await toldAsync("both messages", `${first},${second}`);
    listener?.onSteerable?.(null, SteerHold.ReplyEnd);
    await toldAsync("the reply that takes none", String.empty);
    listener?.onSteerable?.(null, SteerHold.Tool);
    await toldAsync("both messages again", `${first},${second}`);
    releaseBob();
    await toldAsync("the message no hand-off joined", String(second));
    await SteeredWaitingTests.allowAsync(host, reply);
    await chat.endsAsync(4);
    await toldAsync("the end", String.empty);

    Assert.areEqual(String.empty, await SteeredWaitingTests.offeredAsync(host, chat));
  }

  @TestMethod
  public async refusesAMessageAHandOffIsAboutToJoin(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const refusals: string[] = [];
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredWaitingTests.startAskingAsync(host, chat);
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    await chat.sendFromOtherAsync("s");
    using gap = new SaveGap(host.context.database.connection, ["please check it.", "\"mentions\":["], async () => {
      refusals.push(SteeredWaitingTests.failureOf(await SteeredWaitingTests.steerAsync(host, chat, "s")));
    });
    releaseBob();
    await host.until("the press", () => refusals.length > 0);
    await SteeredWaitingTests.allowAsync(host, reply);
    const order = await chat.endsAsync(3);

    Assert.isTrue(gap.isHeld);
    Assert.areEqual("a,b,s", order);
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.steerJoinedByHandOff}`, refusals.join());
    Assert.isTrue(chat.requestOf("s").prompt.includes("please check it."), chat.requestOf("s").prompt);
  }

  @TestMethod
  public async givesAHandOffItsOwnReplyWhileTheMessageIsBeingSteered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const steers: string[] = [];
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredWaitingTests.startAskingAsync(host, chat);
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    const sent = await chat.sendFromOtherAsync("s");
    using gap = new SaveGap(host.context.database.connection, [sent.sent.id, "\"steered\":true"], async () => {
      releaseBob();
      await host.until("Bob's hand-off", async () => (await chat.replyToAsync("b")).mentions.length > 0);
    });
    await SteeredWaitingTests.steerAsync(host, chat, "s");
    const waiting = (await chat.messagesAsync()).filter(t => t.teammateId === chat.ada.id && t.status === MessageStatus.Pending).length;
    listener?.onSteerable?.(t => {
      steers.push(t.text.slice(-1));
      return Promise.resolve(true);
    });
    await SteeredWaitingTests.allowAsync(host, reply);
    await chat.endsAsync(3);

    Assert.isTrue(gap.isHeld);
    Assert.areEqual(2, waiting);
    Assert.areEqual("s", steers.join());
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes("please check it.") === true, host.adapter.requests.at(-1)?.prompt);
  }

  @TestMethod
  public async givesASteeredMessageToTheReplyThatRunsAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredWaitingTests.createAsync(host);
    const steers: string[] = [];
    const releases = [chat.hold("a"), chat.hold("b")];
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    for (const label of ["b", "s", "c"])
      await chat.sendFromOtherAsync(label);
    await SteeredWaitingTests.steerAsync(host, chat, "s");
    host.engine.prepareUpdate();
    await host.engine.shutdown();
    const before = (await chat.replyToAsync("s")).status;
    chat.steer = t => {
      steers.push(t.text.slice(-1));
      return Promise.resolve(true);
    };

    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, host.log);
    await engine.reconcileAsync();
    await host.until("the steered message", async () => (await chat.replyToAsync("s")).status === MessageStatus.Completed);
    for (const release of releases)
      release();
    await chat.endsAsync(3);
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual(MessageStatus.Pending, before);
    Assert.areEqual("s", steers.join());
    Assert.isFalse(chat.order().includes("s"));
    Assert.isTrue(chat.order().includes("c"));
  }

  private static async createAsync(host: CoreHost): Promise<BusyChat> {
    const { id, displayName, abilities } = host.adapter.descriptor;
    Assert.isNotNull(abilities);
    host.adapter.descriptor = new ProviderKind(id, displayName, true, false, null, null, false, null, false, null, false, null,
      new ProviderAbilities({ ...abilities.cells, [ProviderAbility.SteerTurn]: AbilityCell.works(AbilitySource.Outside) }));
    return await BusyChat.createAsync(host);
  }

  private static async startAskingAsync(host: CoreHost, chat: BusyChat): Promise<Message> {
    const ask = new ApprovalAsk("run", ApprovalKind.Command, "command", "Run tests", null,
      [new ApprovalOption("accept", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    chat.duringTurn = async label => {
      if (label === "a")
        await host.adapter.lastListener?.onApprovalRequested(ask);
    };
    const reply = Listed.at((await chat.startAsync("a")).replies, 0);
    await host.until("Ada's ask", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1);
    return reply;
  }

  private static async allowAsync(host: CoreHost, reply: Message): Promise<void> {
    const [ask] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(ask);
    await host.engine.decideAsync(new ApprovalDecideParams(ask.id, "accept"));
  }

  private static async steerAsync(host: CoreHost, chat: BusyChat, label: string): Promise<Response> {
    return await SteeredWaitingTests.dispatchAsync(host, (await chat.replyToAsync(label)).id);
  }

  private static async dispatchAsync(host: CoreHost, replyId: string): Promise<Response> {
    return await host.dispatcher.dispatch(new Request("steer", MethodName.MessageSteer, new MessageIdParams(replyId).toJson()));
  }

  private static async offeredAsync(host: CoreHost, chat: BusyChat): Promise<string> {
    return (await host.engine.listWaitingAsync(new ChatIdParams(chat.home.id))).steerableReplyIds.join();
  }

  private static told(host: CoreHost, chat: BusyChat): string | null {
    return host.listener.events.filter(t => t.name === EventName.WaitingMessagesChanged).map(t => WaitingMessagesPayload.fromJson(t.payload))
      .findLast(t => t.chatId === chat.home.id)?.steerableReplyIds.join() ?? null;
  }

  private static idOf(response: Response): string {
    return JSON.stringify(response.payload).match(/"id":"([^"]+)"/)?.[1] ?? "";
  }

  private static failureOf(response: Response): string {
    return `${response.info?.name} ${response.info?.message}`;
  }

  private static isMarked(message: Message): boolean {
    return JSON.stringify(message.toJson()).includes("\"steered\":");
  }
}
