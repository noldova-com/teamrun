/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, Resources, SteerOutcome, TurnDetail, type TurnSteer } from "@noldova/teamrun.core";
import { ChatIdParams, DetailKind, ErrorCode, MessageDelivery, MessageIdParams, MessageSendParams, MessageStatus, MethodName, Request, RequestedSettings,
  Resources as ProtocolResources, SenderEnvironment, SteerHold, UrgentDelivery, WaitingMessageAddParams, WaitingMessagesTaken,
  WaitingMessagesTakeParams } from "@noldova/teamrun.protocol";

import { BusyChat } from "../../fixtures/busy-chat.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { SteeredChat } from "../../fixtures/steered-chat.fixture.js";

interface IMarkedMessages {
  readonly ids: readonly string[];
  restore(): void;
}

@TestClass
export class WaitingNotesTests {
  private static readonly minute: number = 60_000;

  @TestMethod
  public async tellsOfSeveralMessagesInOneNoteOnceOneWaitedForFiveMinutesAndNeverOfANewOne(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, new FakeTurnToolSessions("http://127.0.0.1:1/mcp"));
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendFromOtherAsync("b");
    await chat.writeAsync("p");
    await chat.sendFromOtherAsync("c");
    host.timer.jump(Date.now());

    await WaitingNotesTests.useToolAsync(host, chat, "t1");
    const early = steers.length;
    host.timer.jump(5 * WaitingNotesTests.minute);
    await WaitingNotesTests.useToolAsync(host, chat, "t2");
    await WaitingNotesTests.useToolAsync(host, chat, "t3");
    const waiting = await chat.waitingAsync();
    release();

    Assert.areEqual(0, early);
    Assert.areEqual(1, steers.length);
    const [note] = steers;
    Assert.isDefined(note);
    Assert.isTrue(/^From TeamRun: 3 messages are waiting for you: 1 from the person, since [^;]+; 2 from [^;]+, since [^;]+\. Take them into this reply/u
      .test(note.text), note.text);
    Assert.isTrue(note.text.includes("`teamrun_take_waiting_messages`"));
    Assert.areEqual("false,true,0", [note.isPersonsOwn, note.isNote, note.attachments.length].join());
    Assert.isFalse(note.text.includes("#"));
    Assert.areEqual(`p:${MessageDelivery.Queue}`, waiting);
    Assert.areEqual("a,p,b,c", await chat.endsAsync(4));
    Assert.isFalse((await chat.messagesAsync()).some(t => t.details.some(u => u.text.includes("From TeamRun: "))));
  }

  @TestMethod
  public async tellsOfTheSameMessagesAgainOnlyAfterHalfAnHourAndOfALaterOneNoSoonerThanAQuarter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.writeAsync("p");
    host.timer.jump(Date.now());
    const counts: number[] = [];

    for (const [index, minutes] of [5, 14, 16, 14, 1].entries()) {
      host.timer.jump(minutes * WaitingNotesTests.minute);
      await WaitingNotesTests.useToolAsync(host, chat, `t${index}`);
      counts.push(steers.length);
      if (index === 0)
        await chat.sendFromOtherAsync("b");
    }
    release();
    await chat.endsAsync(3);

    Assert.areEqual("1,1,2,2,2", counts.join());
    Assert.isTrue(steers[0]?.text.includes("1 message is waiting") === true && steers[0].text.endsWith("They come when this reply ends."), steers[0]?.text);
    Assert.isTrue(steers[1]?.text.includes("2 messages are waiting") === true, steers[1]?.text);
  }

  @TestMethod
  @TestData(SteerOutcome.Held, 0, "2")
  @TestData(SteerOutcome.Refused, 0, "1")
  @TestData(SteerOutcome.Refused, 1, "2")
  public async triesANoteTheReplyDidNotTakeAgainAtALaterTool(first: SteerOutcome, minutes: number, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    let tried = 0;
    chat.steer = () => {
      tried += 1;
      return Promise.resolve(tried > 1 ? true : first === SteerOutcome.Held ? SteerOutcome.Held : false);
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.writeAsync("p");
    host.timer.jump(Date.now() + 5 * WaitingNotesTests.minute);

    await WaitingNotesTests.useToolAsync(host, chat, "t1");
    host.timer.jump(minutes * WaitingNotesTests.minute);
    await WaitingNotesTests.useToolAsync(host, chat, "t2");
    const during = String(tried);
    release();
    await chat.endsAsync(2);

    Assert.areEqual(expected, during);
  }

  @TestMethod
  public async givesNoNoteWithoutARunningToolToAStoppedReplyOrWhenTheProviderTakesNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.writeAsync("p");
    host.timer.jump(Date.now() + 5 * WaitingNotesTests.minute);
    const listener = host.adapter.lastListener;
    const offer = async (): Promise<number> => {
      listener?.onSteerable?.(t => ChangeSignal.after(chat.steer?.(t) ?? Promise.resolve(false)));
      await chat.goOnAsync();
      return steers.length;
    };

    const idle = await offer();
    host.adapter.takesNotes = false;
    await WaitingNotesTests.useToolAsync(host, chat, "t1");
    const untold = steers.length;
    await listener?.onDetailAsync(WaitingNotesTests.tool("t1", "completed"));
    host.adapter.takesNotes = true;
    const ended = await offer();
    await listener?.onDetailAsync(new TurnDetail(DetailKind.Command, "Of a sub-agent", { status: "inProgress", toolUseId: "s1" }, "s1", "agent-1"));
    await listener?.onDetailAsync(new TurnDetail(DetailKind.Note, "A note", null, null));
    const nested = await offer();
    await host.engine.cancelAsync(new MessageIdParams((await chat.replyToAsync("a")).id));
    await listener?.onDetailAsync(WaitingNotesTests.tool("t2", "inProgress"));
    const stopped = await offer();

    Assert.areEqual("0,0,0,0,0", [idle, untold, ended, nested, stopped].join());
    await chat.endsAsync(1);
  }

  @TestMethod
  public async logsANoteItCouldntGiveAndTriesAgainLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.writeAsync("p");
    await chat.goOnAsync();
    host.timer.jump(Date.now() + 5 * WaitingNotesTests.minute);
    const flags = host.context.personFlags;
    const read = flags.answeredAsync.bind(flags);
    flags.answeredAsync = () => {
      flags.answeredAsync = read;
      return Promise.reject(new Error("The disk is full."));
    };

    await WaitingNotesTests.useToolAsync(host, chat, "t1");
    const failed = steers.length;
    host.timer.jump(WaitingNotesTests.minute);
    await WaitingNotesTests.useToolAsync(host, chat, "t2");
    release();
    await chat.endsAsync(2);

    Assert.areEqual("0,1", [failed, steers.length].join());
    Assert.isTrue(host.log.lines.includes(Resources.formatWaitingNoteFailed(chat.home.id, "Error")), host.log.lines.join("|"));
  }

  @TestMethod
  public async takesThePersonsMessagesInFirstThenTheTeammatesAndEachSenderGetsTheAnswerOfThatReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendFromOtherAsync("b", chat.ada, true);
    await chat.writeAsync("p");
    await chat.sendFromOtherAsync("c");
    await chat.writeAsync("q");

    const taken = await WaitingNotesTests.takeAsync(host, chat);
    await host.until("the last message", async () => (await chat.replyToAsync("c")).status === MessageStatus.Completed);
    const none = await WaitingNotesTests.takeAsync(host, chat);
    const reader = await chat.replyToAsync("a");
    release();

    Assert.areEqual("a", (await chat.endsAsync(1)).split(",").filter(t => t !== BusyChat.wake).join());
    Assert.areEqual(JSON.stringify({ fromPerson: 2, fromOthers: 2, left: [] }), JSON.stringify(taken));
    Assert.areEqual(JSON.stringify({ fromPerson: 0, fromOthers: 0, left: [] }), JSON.stringify(none));
    Assert.areEqual("p,q,b,c", steers.map(t => t.text.slice(-1)).join());
    Assert.isTrue(steers.every(t => !t.isNote));
    const told = await chat.toldAsync();
    Assert.areEqual(1, told.length, told.join("|"));
    Assert.isTrue(told[0]?.includes(reader.id) === true, told.join("|"));
  }

  @TestMethod
  public async leavesAMessageForSeveralTeammatesAndThoseBehindItToTheReplysEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.writeAsync("p", MessageDelivery.Queue, [chat.ada, chat.bob]);
    await chat.sendFromOtherAsync("b");

    const taken = WaitingMessagesTaken.fromJson(await WaitingNotesTests.takeAsync(host, chat));
    await chat.goOnAsync();
    const during = steers.length;
    chat.steer = null;
    release();

    Assert.areEqual("a,p,p,b", await chat.endsAsync(4));
    Assert.areEqual(0, during);
    Assert.areEqual("0,0", [taken.fromPerson, taken.fromOthers].join());
    Assert.areEqual(JSON.stringify([Resources.messageNotSteerable, Resources.personGoesFirst]), JSON.stringify(taken.left.map(t => t.reason)));
    Assert.isNull(taken.left[0]?.from);
    Assert.isNotNull(taken.left[1]?.from);
  }

  @TestMethod
  public async leavesAMessageOfASenderThatMayDoLessThanTheReplyAndAsksThePersonForItLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    host.adapter.modeIds = ["bypass", "ask"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync(new RequestedSettings("fake", null, null, null, "ask"));
    await chat.startAsync("a");
    await chat.sendAllowedAsync("b");

    const taken = WaitingMessagesTaken.fromJson(await WaitingNotesTests.takeAsync(host, chat));
    await chat.goOnAsync();
    const unread = await chat.replyToAsync("b");
    await host.engine.cancelAsync(new MessageIdParams(unread.id));
    release();
    await chat.endsAsync(1);

    Assert.areEqual(0, steers.length);
    Assert.areEqual(JSON.stringify([Resources.steerNeedsPermission]), JSON.stringify(taken.left.map(t => t.reason)));
    Assert.areEqual(MessageStatus.Pending, unread.status);
  }

  @TestMethod
  public async countsAMessageAlreadyOnItsWayAsTakenAndHandsItOverOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const handed = Promise.withResolvers<boolean>();
    const steers: string[] = [];
    chat.steer = t => {
      steers.push(t.text.slice(-1));
      return handed.promise;
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    const sent = await chat.sendUrgentAsync("u");
    await host.until("the hand-over", () => steers.length === 1);
    host.timer.jump(Date.now() + 5 * WaitingNotesTests.minute);
    await WaitingNotesTests.useToolAsync(host, chat, "t1");

    const taken = await WaitingNotesTests.takeAsync(host, chat);
    handed.resolve(true);
    await host.until("the message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(UrgentDelivery.Handing, sent.urgentDelivery);
    Assert.areEqual(JSON.stringify({ fromPerson: 0, fromOthers: 1, left: [] }), JSON.stringify(taken));
    Assert.areEqual("u", steers.join());
  }

  @TestMethod
  public async countsAMessageThatArrivesWhileTheToolRunsWithoutAskingForItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const handed = Promise.withResolvers<boolean>();
    let steers = 0;
    chat.steer = () => {
      steers += 1;
      return handed.promise;
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendUrgentAsync("u");
    await host.until("the hand-over", () => steers === 1);
    const waiting = await chat.replyToAsync("u");
    const findAsync = host.messages.findAsync.bind(host.messages);
    const arrivesAsync = async (): Promise<void> => {
      handed.resolve(true);
      await host.until("the message", async () => (await chat.replyToAsync("u")).status === MessageStatus.Completed);
    };
    host.messages.findAsync = async (id, transaction) => {
      if (id === waiting.id && Object.isUndefined(transaction)) {
        host.messages.findAsync = findAsync;
        await arrivesAsync();
      }
      return await findAsync(id, transaction);
    };

    const taken = await WaitingNotesTests.takeAsync(host, chat);
    host.messages.findAsync = findAsync;
    await arrivesAsync();
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(JSON.stringify({ fromPerson: 0, fromOthers: 1, left: [] }), JSON.stringify(taken));
    Assert.areEqual(1, steers);
  }

  @TestMethod
  public async passesOverAMessageThatIsStoppedWhileAnEarlierOneIsTakenIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendFromOtherAsync("b");
    await chat.sendFromOtherAsync("c");
    const first = await chat.replyToAsync("b");
    const second = await chat.replyToAsync("c");
    const marked = WaitingNotesTests.onceMarked(host, first.inReplyTo, async () => {
      await host.engine.cancelAsync(new MessageIdParams(second.id));
    });

    const taken = await WaitingNotesTests.takeAsync(host, chat);
    marked.restore();
    await host.until("the message", async () => (await chat.replyToAsync("b")).status === MessageStatus.Completed);
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(JSON.stringify({ fromPerson: 0, fromOthers: 1, left: [] }), JSON.stringify(taken));
    Assert.areEqual("b", steers.map(t => t.text.slice(-1)).join());
    Assert.areEqual(MessageStatus.Cancelled, (await chat.replyToAsync("c")).status);
  }

  @TestMethod
  public async countsAMessageThePersonSteersWhileAnEarlierOneIsTakenInWithoutMarkingItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const handed = Promise.withResolvers<boolean>();
    const steers: string[] = [];
    chat.steer = t => {
      steers.push(t.text.slice(-1));
      return handed.promise;
    };
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.sendFromOtherAsync("b");
    await chat.sendFromOtherAsync("c");
    const first = await chat.replyToAsync("b");
    const second = await chat.replyToAsync("c");
    const marked = WaitingNotesTests.onceMarked(host, first.inReplyTo, async () => {
      await SteeredChat.dispatchAsync(host, second.id);
    });

    const taken = await WaitingNotesTests.takeAsync(host, chat);
    marked.restore();
    handed.resolve(true);
    await host.until("the messages", async () => (await chat.replyToAsync("c")).status === MessageStatus.Completed);
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(JSON.stringify({ fromPerson: 0, fromOthers: 2, left: [] }), JSON.stringify(taken));
    Assert.areEqual([first.inReplyTo, second.inReplyTo].join(), marked.ids.join());
    Assert.areEqual("b,c", steers.join());
  }

  @TestMethod
  public async takesAMessageToThisTeammateInAlsoWhileAnotherOneAnswersTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startAsync("a");
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(
      new MessageSendParams(chat.home.id, "@Ada #p", null, null, [], [chat.ada.id], chat.bob.id), MessageDelivery.Queue));

    const taken = await WaitingNotesTests.takeAsync(host, chat);
    await host.until("the message", () => steers.length === 1);
    release();

    Assert.areEqual("a", await chat.endsAsync(1));
    Assert.areEqual(JSON.stringify({ fromPerson: 1, fromOthers: 0, left: [] }), JSON.stringify(taken));
  }

  @TestMethod
  public async leavesAMessageThatAnswersAnotherTeammatesFlagTooToTheReplysEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    await host.engine.sendAsync(new MessageSendParams(chat.home.id, "@Bob #early", null, null, [], [chat.bob.id]));
    await host.engine.waitForIdle();
    const bobs = await host.personFlags.addAsync(await chat.replyToAsync("early"), "Which branch?");
    const release = chat.hold("a");
    await chat.startAsync("a");
    const adas = await host.personFlags.addAsync(await chat.replyToAsync("a"), "Release today?");
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(
      new MessageSendParams(chat.home.id, "@Ada #p", null, null, [], [chat.ada.id], null, null, false, [adas.id, bobs.id]), MessageDelivery.Queue));

    const taken = WaitingMessagesTaken.fromJson(await WaitingNotesTests.takeAsync(host, chat));
    await chat.goOnAsync();
    const during = steers.length;
    chat.steer = null;
    release();

    Assert.areEqual("early,a,p,p", await chat.endsAsync(4));
    Assert.areEqual(0, during);
    Assert.areEqual(0, taken.fromPerson);
    Assert.areEqual(JSON.stringify([Resources.messageNotSteerable]), JSON.stringify(taken.left.map(t => t.reason)));
  }

  @TestMethod
  public async refusesToTakeMessagesIntoAReplyThatTakesNoneOrHasEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const release = chat.hold("a");
    await chat.startAsync("a");
    const refusals: (string | undefined)[] = [];
    const tryAsync = async (): Promise<void> => {
      refusals.push((await host.dispatcher.dispatch(WaitingNotesTests.request(chat))).info?.name);
    };

    host.adapter.takesNotes = false;
    await tryAsync();
    host.adapter.takesNotes = true;
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.ReplyEnd);
    await tryAsync();
    release();
    await host.engine.waitForIdle();
    await tryAsync();

    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, ErrorCode.Conflict, ErrorCode.Unauthorized]), JSON.stringify(refusals));
  }

  @TestMethod
  public async keepsAWaitingMessageAfterARestartWithoutTheNoteThatToldOfIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await WaitingNotesTests.chatAsync(host);
    const steers = WaitingNotesTests.collect(chat);
    const release = chat.hold("a");
    await chat.startOutsiderAsync();
    await chat.startAsync("a");
    await chat.writeAsync("p");
    host.timer.jump(Date.now() + 5 * WaitingNotesTests.minute);
    await WaitingNotesTests.useToolAsync(host, chat, "t1");
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates,
      host.registry, host.events);

    const kept = (await engine.listWaitingAsync(new ChatIdParams(chat.home.id))).messages.map(t => `${t.message.text.slice(-1)}:${t.delivery}`).join();
    release();

    Assert.areEqual("a,p", await chat.endsAsync(2));
    Assert.areEqual(1, steers.length);
    Assert.areEqual(`p:${MessageDelivery.Queue}`, kept);
    Assert.isFalse(host.adapter.requests.some(t => t.prompt.includes("From TeamRun: ") || t.freshPrompt?.includes("From TeamRun: ") === true));
  }

  private static async chatAsync(host: CoreHost): Promise<BusyChat> {
    host.adapter.takesNotes = true;
    return await SteeredChat.createAsync(host);
  }

  private static onceMarked(host: CoreHost, messageId: string | null, actAsync: () => Promise<void>): IMarkedMessages {
    const updateAsync = host.messages.updateAsync.bind(host.messages);
    const { connection } = host.context.database;
    const runAsync = connection.runInTransactionAsync.bind(connection);
    const ids: string[] = [];
    let hasActed = false;
    connection.runInTransactionAsync = async action => {
      const outcome = await runAsync(action);
      if (!hasActed && ids.some(t => t === messageId)) {
        hasActed = true;
        await actAsync();
      }
      return outcome;
    };
    host.messages.updateAsync = async (message, transaction) => {
      ids.push(message.id);
      await updateAsync(message, transaction);
    };
    return {
      ids,
      restore: () => {
        connection.runInTransactionAsync = runAsync;
        host.messages.updateAsync = updateAsync;
      }
    };
  }

  private static collect(chat: BusyChat): TurnSteer[] {
    const steers: TurnSteer[] = [];
    chat.steer = t => {
      steers.push(t);
      return Promise.resolve(true);
    };
    return steers;
  }

  private static async useToolAsync(host: CoreHost, chat: BusyChat, id: string): Promise<void> {
    await host.adapter.lastListener?.onDetailAsync(WaitingNotesTests.tool(id, "inProgress"));
    await chat.goOnAsync();
  }

  private static tool(id: string, status: string): TurnDetail {
    return new TurnDetail(DetailKind.Command, "npm test", { [ProtocolResources.statusField]: status, [ProtocolResources.toolUseIdField]: id }, id);
  }

  private static request(chat: BusyChat): Request {
    return new Request("r1", MethodName.WaitingMessagesTake,
      new WaitingMessagesTakeParams(SenderEnvironment.read(chat.requestOf("a").environment) ?? "none").toJson());
  }

  private static async takeAsync(host: CoreHost, chat: BusyChat): Promise<unknown> {
    const response = await host.dispatcher.dispatch(WaitingNotesTests.request(chat));
    Assert.isNull(response.info, response.info?.message);
    return response.payload;
  }
}
