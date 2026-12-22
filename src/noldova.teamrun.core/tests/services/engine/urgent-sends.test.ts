/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SteerOutcome, type TurnSteer } from "@noldova/teamrun.core";
import { ApprovalDecideParams, ChatSearchParams, MessageAuthor, MessageDelivery, MessageIdParams, MessageListParams, MessageSendParams, type MessageSendResult, MessageStatus,
  RequestedSettings, Resources as ProtocolResources, SenderEnvironment, SteerHold, UrgentDelivery } from "@noldova/teamrun.protocol";

import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class UrgentSendsTests {
  @TestMethod
  public async handsAnUrgentMessageToTheRunningReplyOnceAndWakesItsSenderOnceWithThatReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const steers: TurnSteer[] = [];
    chat.steer = t => {
      steers.push(t);
      return Promise.resolve(true);
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");

    const sent = await chat.sendUrgentAsync("u", [chat.ada], true);
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    const reader = await chat.replyToAsync("a");
    const unread = await chat.replyToAsync("u");
    const message = (await chat.messagesAsync()).find(t => t.id === sent.sent.id);
    release();
    await chat.endsAsync(1);

    Assert.areEqual(UrgentDelivery.Handing, sent.urgentDelivery);
    Assert.areEqual(1, steers.length);
    Assert.isTrue(steers[0]?.text.startsWith("From @") === true || steers[0]?.text.startsWith("From the default teammate") === true, String(steers[0]?.text));
    Assert.isTrue(steers[0]?.text.endsWith("@Ada #u") === true, String(steers[0]?.text));
    Assert.isFalse(steers[0]?.isPersonsOwn ?? true);
    Assert.areEqual(JSON.stringify({ urgent: true, [Resources.steeredIntoField]: reader.id }), JSON.stringify(message?.details[0]?.payload ?? null));
    Assert.areEqual(JSON.stringify([[Resources.urgentReadNote, { [ProtocolResources.readByField]: reader.id }]]),
      JSON.stringify(unread.details.map(t => [t.text, t.payload])));
    Assert.isNull(unread.startedAt);
    Assert.areEqual("a", chat.order().filter(t => t !== BusyChat.wake).join());
    const told = await chat.toldAsync();
    Assert.areEqual(1, told.length, told.join("|"));
    Assert.isTrue(told[0]?.includes(reader.id) === true && !told[0].includes(unread.id), told.join("|"));
  }

  @TestMethod
  public async putsUrgentMessagesTheReplyRefusesBeforeTheOtherTeammatesInTheirOrderAndBehindThePersons(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const steers: string[] = [];
    chat.steer = t => {
      steers.push(t.text);
      return Promise.resolve(false);
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");

    await chat.sendFromOtherAsync("b");
    await chat.sendUrgentAsync("u");
    await chat.sendUrgentAsync("v");
    await chat.sendFromOtherAsync("c");
    await chat.writeAsync("p");
    await host.until("both tries", () => steers.length === 2);
    release();

    Assert.areEqual("a,p,u,v,b,c", await chat.endsAsync(6));
    Assert.areEqual(2, steers.length);
  }

  @TestMethod
  public async saysWhyAnUrgentMessageWaitsAndPutsItFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();

    const idle = await chat.sendUrgentAsync("a");
    await chat.startedAsync("a");
    await chat.sendFromOtherAsync("b");
    const waiting = await chat.sendUrgentAsync("u");
    const other = await chat.sendUrgentAsync("o", [chat.bob]);
    const both = await chat.sendUrgentAsync("w", [chat.ada, chat.bob]);
    const ordinary = await chat.sendFromOtherAsync("c");
    release();

    Assert.areEqual("a,u,o,w,w,b,c", await chat.endsAsync(7));
    Assert.areEqual(JSON.stringify([UrgentDelivery.NoRunningReply, UrgentDelivery.Waiting, UrgentDelivery.NoRunningReply, UrgentDelivery.SeveralTeammates, null]),
      JSON.stringify([idle, waiting, other, both, ordinary].map(t => t.urgentDelivery)));
  }

  @TestMethod
  public async handsAHeldUrgentMessageOverOnceTheReplyTakesOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    const listener = host.adapter.lastListener;
    const steers: string[] = [];
    const steer = (t: TurnSteer): Promise<boolean | SteerOutcome.Held> => {
      steers.push(t.text.slice(-1));
      return ChangeSignal.after(Promise.resolve(steers.length === 1 ? SteerOutcome.Held : true));
    };

    listener?.onSteerable?.(null, SteerHold.Tool);
    const sent = await chat.sendUrgentAsync("u");
    await chat.sendUrgentAsync("v");
    await chat.goOnAsync();
    const before = steers.join();
    listener?.onSteerable?.(steer);
    await host.until("the held try", () => steers.length === 1);
    await chat.goOnAsync();
    const held = steers.join();
    listener?.onSteerable?.(null, SteerHold.Tool);
    listener?.onSteerable?.(steer);
    await host.until("both", async () => (await chat.replyToAsync("v")).status === MessageStatus.Completed);
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(UrgentDelivery.Handing, sent.urgentDelivery);
    Assert.areEqual(JSON.stringify(["", "u", "u,u,v"]), JSON.stringify([before, held, steers.join()]));
  }

  @TestMethod
  public async waitsForAnUrgentMessageBeingReadWhenTheReplyEndsAndNeverSendsItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const taken = Promise.withResolvers<boolean>();
    let isAsked = false;
    chat.steer = () => {
      isAsked = true;
      return taken.promise;
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");

    await chat.sendUrgentAsync("u");
    await host.until("the hand-over", () => isAsked);
    release();
    await host.until("the reply's end", async () => (await chat.replyToAsync("a")).status === MessageStatus.Completed);
    await chat.goOnAsync();
    const started = chat.order().join();
    taken.resolve(true);

    Assert.areEqual("a", started);
    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(MessageStatus.Completed, (await chat.replyToAsync("u")).status);
  }

  @TestMethod
  public async neverSendsAnUrgentMessageAgainWhoseReadingIsUnknownAndTellsItsSender(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.steer = () => Promise.reject(new Error("gone"));
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");

    await chat.sendUrgentAsync("u");
    await host.until("the failure", async () => (await chat.replyToAsync("u")).status === MessageStatus.Failed);
    release();
    await chat.endsAsync(1);

    Assert.areEqual("a", chat.order().filter(t => t !== BusyChat.wake).join());
    Assert.areEqual(Resources.urgentUncertain, (await chat.replyToAsync("u")).details.at(-1)?.text);
    const told = await chat.toldAsync();
    Assert.areEqual(1, told.length, told.join("|"));
    Assert.isTrue(told[0]?.includes("couldn't tell whether the running reply got this message") === true, told.join("|"));
  }

  @TestMethod
  public async failsAnUrgentMessageTheReplyReadWhenThatCantBeStored(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.steer = () => Promise.resolve(true);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await host.context.database.connection.executeAsync(new SqlQuery(
      "CREATE TEMP TRIGGER refused BEFORE UPDATE ON main.messages WHEN instr(new.json, 'steeredInto') > 0 BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"));

    await chat.sendUrgentAsync("u");
    await host.until("the failure", async () => (await chat.replyToAsync("u")).status === MessageStatus.Failed);
    release();
    await chat.endsAsync(1);

    Assert.areEqual("a", chat.order().filter(t => t !== BusyChat.wake).join());
    Assert.isTrue(host.log.lines.includes(Resources.formatSteeredMessageNotKept(chat.home.id, "Error ERR_SQLITE_ERROR")), host.log.lines.join("|"));
  }

  @TestMethod
  public async keepsAStoppedWaitingReplyStoppedWhenTheReplyReadItsMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const taken = Promise.withResolvers<boolean>();
    let isAsked = false;
    chat.steer = () => {
      isAsked = true;
      return taken.promise;
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    const sent = await chat.sendUrgentAsync("u");
    await host.until("the hand-over", () => isAsked);

    await host.engine.cancelAsync(new MessageIdParams((await chat.replyToAsync("u")).id));
    taken.resolve(true);
    await host.until("the read message", async () => JSON.stringify((await chat.messagesAsync()).find(t => t.id === sent.sent.id)?.details).includes("steeredInto"));
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(MessageStatus.Cancelled, (await chat.replyToAsync("u")).status);
  }

  @TestMethod
  public async asksThePersonInsteadOfHandingAnUrgentMessageToAReplyThatMayDoMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.modeIds = ["bypass", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const steers: string[] = [];
    chat.steer = t => {
      steers.push(t.text);
      return Promise.resolve(true);
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync(new RequestedSettings("fake", null, null, null, "plan"));
    await chat.startAsync("a");
    const params = new MessageSendParams(chat.home.id, "@Ada #u", null, null, [], [chat.ada.id], null,
      SenderEnvironment.read(chat.requestOf("outsider").environment), false, [], true);

    const sent = await host.engine.sendAllowedAsync(params, (await host.engine.describeSendAsync(params))?.binding ?? null);
    release();
    await host.until("the card", async () => (await host.approvals.listPendingAsync((await chat.replyToAsync("u")).id)).length === 1);
    const [card] = await host.approvals.listPendingAsync((await chat.replyToAsync("u")).id);
    Assert.isDefined(card);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));

    Assert.areEqual("a,u", await chat.endsAsync(2));
    Assert.areEqual(UrgentDelivery.NeedsPermission, sent.urgentDelivery);
    Assert.areEqual(0, steers.length);
  }

  @TestMethod
  public async leavesTheReplyThatWaitedOutOfSearchAndTheTeammatesLastTexts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.steer = () => Promise.resolve(true);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendUrgentAsync("u");
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    release();
    await chat.endsAsync(1);

    const reader = await chat.replyToAsync("a");
    const unread = await chat.replyToAsync("u");
    const found = await host.chats.searchMessagesAsync(new ChatSearchParams(Resources.urgentReadNote, 5));
    const last = await host.messages.findLastReplyAsync(chat.home.id, chat.ada.id, unread.sequence + 1);
    const texts = (await host.messages.listTeammateLastRepliesAsync()).filter(t => t.teammateId === chat.ada.id);

    Assert.isTrue(unread.isReadElsewhere);
    Assert.areEqual(0, found.total);
    Assert.areEqual(reader.id, last?.id);
    Assert.isFalse(texts.some(t => t.messageId === unread.id));
  }

  @TestMethod
  public async countsAnUrgentMessageTowardTheHandOffLimitOfTheReplyThatReadIt(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 1);
    const chat = await BusyChat.createAsync(host);
    chat.steer = () => Promise.resolve(true);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    const sendAsync = (label: string, isUrgent: boolean = false): Promise<MessageSendResult> => host.engine.sendAsync(new MessageSendParams(chat.other.id, `@Bob #${label}`, null, null, [],
      [chat.bob.id], null, SenderEnvironment.read(chat.requestOf("a").environment), false, [], isUrgent));

    const before = await sendAsync("x");
    await chat.sendUrgentAsync("u");
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    const after = await sendAsync("y");
    const urgent = await sendAsync("z", true);
    release();
    await chat.endsAsync(1);

    Assert.areEqual("1,0,0", [before, after, urgent].map(t => t.replies.length).join());
    Assert.isNull(urgent.urgentDelivery);
  }

  @TestMethod
  public async handsAnUrgentMessageOverAfterThePersonsThatIsGoingIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const first = Promise.withResolvers<boolean>();
    const steers: string[] = [];
    chat.steer = t => {
      steers.push(t.text.slice(-1));
      return steers.length === 1 ? first.promise : Promise.resolve(true);
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");

    const written = chat.writeAsync("p", MessageDelivery.Steer);
    await host.until("the person's message", () => {
      ChangeSignal.notify();
      return steers.length === 1;
    });
    await chat.sendUrgentAsync("u");
    await chat.goOnAsync();
    const during = steers.join();
    first.resolve(true);
    await written;
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual("p", during);
    Assert.areEqual("p,u", steers.join());
  }

  @TestMethod
  public async asksThePersonWhenTheReplyMayDoMoreByTheTimeItCouldTakeTheUrgentMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.modeIds = ["bypass", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const steers: string[] = [];
    const release = chat.hold("a");
    await chat.startOutsiderAsync(new RequestedSettings("fake", null, null, null, "plan"));
    await chat.startAsync("a");
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Tool);
    host.adapter.unrestrictedModes = [];
    host.adapter.readOnlyModes = ["bypass", "plan"];

    const sent = await chat.sendUrgentAsync("u");
    host.adapter.unrestrictedModes = ["bypass"];
    host.adapter.readOnlyModes = ["plan"];
    listener?.onSteerable?.(t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await chat.goOnAsync();
    release();
    await host.until("the card", async () => (await host.approvals.listPendingAsync((await chat.replyToAsync("u")).id)).length === 1);
    const [card] = await host.approvals.listPendingAsync((await chat.replyToAsync("u")).id);
    Assert.isDefined(card);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));

    Assert.areEqual("a,u", await chat.endsAsync(2));
    Assert.areEqual(UrgentDelivery.Handing, sent.urgentDelivery);
    Assert.areEqual(0, steers.length);
  }

  @TestMethod
  public async keepsAStoppedWaitingReplyStoppedWhenNobodyKnowsWhetherItsMessageWasRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    const taken = Promise.withResolvers<boolean>();
    let isAsked = false;
    chat.steer = () => {
      isAsked = true;
      return taken.promise;
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendUrgentAsync("u");
    await host.until("the hand-over", () => isAsked);

    await host.engine.cancelAsync(new MessageIdParams((await chat.replyToAsync("u")).id));
    taken.reject(new Error("gone"));
    release();

    Assert.areEqual("a", (await chat.endsAsync(1)).split(",").filter(t => t !== BusyChat.wake).join());
    const unread = await chat.replyToAsync("u");
    Assert.areEqual(MessageStatus.Cancelled, unread.status);
    Assert.isFalse(unread.details.some(t => t.text === Resources.urgentUncertain));
  }

  @TestMethod
  public async neverSendsAnUrgentMessageAgainWhenNothingAboutItCanBeStored(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    let isAsked = false;
    chat.steer = () => {
      isAsked = true;
      return Promise.resolve(true);
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TEMP TRIGGER refused BEFORE UPDATE ON main.messages "
      + "WHEN instr(new.json, 'steeredInto') > 0 OR instr(new.json, 'so it isn''t sent again') > 0 BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"));

    await chat.sendUrgentAsync("u");
    await host.until("the hand-over", () => isAsked);
    await chat.goOnAsync();
    release();
    await chat.endsAsync(1);

    Assert.areEqual("a", chat.order().filter(t => t !== BusyChat.wake).join());
    Assert.isTrue(host.log.lines.includes(Resources.formatWaitingMessageNotSent(chat.home.id, "Error ERR_SQLITE_ERROR")), host.log.lines.join("|"));
  }

  @TestMethod
  public async tellsTheSenderWhichMessageItAskedWithWhenTheReplyThatReadItIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    chat.steer = () => Promise.resolve(true);
    chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendUrgentAsync("u", [chat.ada], true);
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);

    await host.engine.cancelAsync(new MessageIdParams((await chat.replyToAsync("a")).id));
    await chat.endsAsync(1);

    const told = (await host.messages.listAsync(new MessageListParams(chat.other.id, null))).filter(t => t.author === MessageAuthor.User)
      .map(t => JSON.stringify(t.toJson())).filter(t => t.includes("@Ada #u"));
    Assert.areEqual(1, told.length, told.join("|"));
  }

  @TestMethod
  public async handsNothingBackToTheTeammateWhoseUrgentMessageTheReplyAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await BusyChat.createAsync(host);
    host.adapter.turnTexts = [["Working"], ["@Bob understood"]];
    chat.steer = () => Promise.resolve(true);
    const [releaseBob, release] = [chat.hold("s"), chat.hold("a")];
    await host.engine.sendAsync(new MessageSendParams(chat.other.id, "@Bob #s", null, null, [], [chat.bob.id]));
    await chat.startedAsync("s");
    await chat.startAsync("a");

    await chat.sendUrgentAsync("u", [chat.ada], false, "s");
    await host.until("the urgent message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    release();
    await host.until("the reply's end", async () => (await chat.replyToAsync("a")).status === MessageStatus.Completed);
    releaseBob();

    Assert.areEqual("s,a", await chat.endsAsync(2));
    Assert.areEqual(4, (await chat.messagesAsync()).length);
  }
}
