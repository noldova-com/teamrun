/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, SaveUnfinishedException } from "@noldova/teamrun.core";
import { AttachmentInput, type Chat, ChatCancelParams, ChatIdParams, ChatMemberModeParams, ChatMemberParams, ChatResponder, ChatResponderParams, ErrorCode, EventName,
  Harness, Message, MessageAuthor, MessageDelivery, MessageIdParams, MessageIdsParams, MessageListParams, MessageSendParams, MessageStatus, MethodName,
  type PersonFlag, Request, RequestedSettings,
  TeammateCreateParams, WaitingMessage, WaitingMessageAddParams, WaitingMessageEditParams, WaitingMessageIdParams } from "@noldova/teamrun.protocol";

import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailedCommit } from "../../fixtures/failed-commit.fixture.js";
import { HeldSave } from "../../fixtures/held-save.fixture.js";
import { HeldTeammates } from "../../fixtures/held-teammates.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class SavingSendsTests {
  private static readonly TEXT: string = "Fix the build";

  @TestMethod
  public async takesBackAMessageThatWaitsForTheDiskWithItsFileAndTheChatsTitleWhenTheChatIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const saved = await SavingSendsTests.listAsync(host, chat);
    const path = Listed.at(Listed.at(saved, 0).attachments, 0).path;
    const wasThere = existsSync(path);
    const undone = host.listener.next(EventName.StateResyncRequested);

    const stopped = await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    const refusal = await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    held.release();
    await host.engine.waitForIdle();

    Assert.areEqual(2, saved.length);
    Assert.isTrue(wasThere);
    Assert.areEqual(0, stopped.length);
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.messageTakenBack}`, `${refusal.info.name} ${refusal.message}`);
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.isFalse(existsSync(path));
    Assert.areEqual(Resources.defaultChatTitle, (await host.chats.findAsync(chat.id))?.title);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(0, host.listener.count(EventName.MessageCreated));
    const sent = await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.engine.waitForIdle();
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(Listed.at(sent.replies, 0).id))?.status);
  }

  @TestMethod
  @TestData("reply")
  @TestData("running replies")
  @TestData("request")
  public async takesBackAMessageThatWaitsForTheDiskWhenTheStopComesFromIts(way: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const request = new AbortController();
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat), request.signal), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const reply = Listed.at(await SavingSendsTests.listAsync(host, chat), 1);
    const undone = host.listener.next(EventName.StateResyncRequested);

    const stopped: Message[] = [];
    if (way === "reply")
      stopped.push(await BoundedWait.endAsync(host.engine.cancelAsync(new MessageIdParams(reply.id))));
    else if (way === "running replies")
      stopped.push(...await BoundedWait.endAsync(host.engine.stopRunningAsync(new MessageIdsParams([reply.id]))));
    else
      request.abort();
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);

    Assert.areEqual(way === "request" ? "" : `${reply.id} ${MessageStatus.Cancelled}`, stopped.map(t => `${t.id} ${t.status}`).join());
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async takesAMessageBackOnceWhenItsRequestEndsAsItsChatIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const request = new AbortController();
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat), request.signal), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const undone = host.listener.next(EventName.StateResyncRequested);

    const stopping = host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    request.abort();
    await BoundedWait.endAsync(stopping);
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    held.release();
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.listener.count(EventName.StateResyncRequested));
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
  }

  @TestMethod
  public async takesAMessageBackWhoseFileCantBeRemovedAndSaysSo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const failure = new RangeError("The folder is busy.");
    host.attachments.remove = () => {
      throw failure;
    };
    const undone = host.listener.next(EventName.StateResyncRequested);

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);

    const line = Resources.formatSentFilesNotRemoved(chat.id, Resources.formatFailureReason(failure));
    Assert.areEqual(1, host.log.lines.filter(t => t === line).length);
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
  }

  @TestMethod
  public async asksTheFlagAgainThatAMessageItTookBackAnswered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.engine.waitForIdle();
    const flag = await host.personFlags.addAsync(await SavingSendsTests.messageAsync(host, Listed.at(first.replies, 0).id), "Which branch?");
    const other = await host.personFlags.addAsync(await SavingSendsTests.messageAsync(host, Listed.at(first.replies, 0).id), "Which version?");
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat, flag)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const during = (await host.personFlags.listAsync()).map(t => t.id).join();
    const undone = host.listener.next(EventName.StateResyncRequested);

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);

    Assert.areEqual(other.id, during);
    Assert.areEqual([flag.id, other.id].toSorted().join(), (await host.personFlags.listAsync()).map(t => t.id).toSorted().join());
    Assert.areEqual(2, (await SavingSendsTests.listAsync(host, chat)).length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async asksAFlagAgainOnceWhenTheNextSendTakesTheMessageBackFirst(isAnsweredAgain: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.engine.waitForIdle();
    const flag = await host.personFlags.addAsync(await SavingSendsTests.messageAsync(host, Listed.at(first.replies, 0).id), "Which branch?");
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat, flag)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const sent = Listed.at(await SavingSendsTests.listAsync(host, chat), 2);
    await host.messages.insertAsync(new Message("later", chat.id, 4, MessageAuthor.User, null, MessageStatus.Completed, [], null, sent.createdAt, null, sent.createdAt));
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = 1;
    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    held.release();
    await host.until("the first try", () => held.refusals === 0);

    const next = await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat, isAnsweredAgain ? flag : null));
    await host.engine.waitForIdle();
    await SavingSendsTests.undoAsync(host);
    const flags = (await host.personFlags.listAsync()).map(t => t.id).join();
    const last = await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.engine.waitForIdle();

    Assert.areEqual(isAnsweredAgain ? "" : flag.id, flags);
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Completed].join(), (await Promise.all([next, last]
      .map(t => SavingSendsTests.messageAsync(host, Listed.at(t.replies, 0).id)))).map(t => t.status).join());
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(SavingSendsTests.notTakenBackLine(chat))).length, host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsAMessageItTakesBackAsStoppedWhenAnotherCameAfterItSoThatOneStays(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const sent = Listed.at(await SavingSendsTests.listAsync(host, chat), 0);
    await host.messages.insertAsync(new Message("later", chat.id, 2, MessageAuthor.User, null, MessageStatus.Completed, [], null, sent.createdAt, null, sent.createdAt));
    const undone = host.listener.next(EventName.StateResyncRequested);

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    const left = await SavingSendsTests.listAsync(host, chat);

    Assert.areEqual(`${sent.id},${left[1]?.id ?? ""},later`, left.map(t => t.id).join());
    Assert.areEqual(MessageStatus.Cancelled, left[1]?.status);
    Assert.areEqual(Resources.messageTakenBack, left[1]?.details.at(-1)?.text);
    Assert.isTrue(existsSync(Listed.at(sent.attachments, 0).path));
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async takesBackAMessageAddedToAReplyingChatWithItsFileWhenItsRequestEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    const waitingAsync = async (): Promise<number> => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length;
    using held = new HeldSave(host.context.database.connection, "INSERT INTO waitingMessages");
    const request = new AbortController();
    const refused = Assert.throwsAsync(async () => host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat),
      MessageDelivery.Queue), false, request.signal), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const folder = join(host.directory.path, "attachments", "waiting-files", chat.id);
    const kept = readdirSync(folder).length;
    const undone = host.listener.next(EventName.StateResyncRequested);

    request.abort();
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    const left = existsSync(folder) ? readdirSync(folder).length : 0;
    const waiting = await waitingAsync();
    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await host.engine.waitForIdle();

    Assert.areEqual("1,0,0", [kept, left, waiting].join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async takesAMessageBackHoweverOftenTheDiskRefusesAndItsChatIsFreeAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const reply = Listed.at(await SavingSendsTests.listAsync(host, chat), 1);
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = 4;

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    held.release();
    await host.until("the first try", () => held.refusals === 3);
    const again = await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    const single = await BoundedWait.endAsync(host.engine.cancelAsync(new MessageIdParams(reply.id)));
    const refusedByDisk = await Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), RangeError);
    await SavingSendsTests.undoAsync(host);
    const left = (await SavingSendsTests.listAsync(host, chat)).length;
    const next = await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.engine.waitForIdle();

    const line = SavingSendsTests.notTakenBackLine(chat);
    Assert.areEqual(1, host.log.lines.filter(t => t === line).length);
    Assert.areEqual(`0 ${reply.id} ${MessageStatus.Cancelled} The disk is full. 0`, [again.length, single.id, single.status, refusedByDisk.message, left].join(" "));
    Assert.areEqual([next.sent.id, Listed.at(next.replies, 0).id].join(), (await SavingSendsTests.listAsync(host, chat)).map(t => t.id).join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async takesAMessageBackTogetherWithTheNextOneSoThatNeitherReadsNorAnswersIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = 1;
    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    held.release();
    await host.until("the first try", () => held.refusals === 0);

    const params = await SavingSendsTests.paramsAsync(host, chat);
    const next = await BoundedWait.endAsync(host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Only this", null, null),
      params.requested, params.providerId)));
    await host.engine.waitForIdle();
    await SavingSendsTests.undoAsync(host);

    Assert.areEqual([next.sent.id, Listed.at(next.replies, 0).id].join(), (await SavingSendsTests.listAsync(host, chat)).map(t => t.id).join());
    Assert.isFalse(host.adapter.requests.some(t => t.prompt.includes(SavingSendsTests.TEXT)));
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(0, SavingSendsTests.sentFiles(host).length);
  }

  @TestMethod
  @TestData("at the first try", 0)
  @TestData("at the second try", 0)
  @TestData("after the first try", 2)
  public async keepsTheFilesOfAMessageItTakesBackWhenTeamRunClosesBeforeThatIsOnTheDisk(closes: string, rows: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    await host.context.messageShortening.whenEndedAsync();
    if (closes === "at the first try")
      held.cut = new SaveUnfinishedException("the disk is full");
    else
      held.refusals = 1;

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    held.release();
    await host.until("the first try", () => host.log.lines.some(t => t.startsWith("A stopped message of the chat")));
    const waits = host.timer.begun;
    if (closes === "at the second try") {
      held.cut = new SaveUnfinishedException("the disk is full");
      host.timer.advance(Resources.sendUndoPause);
      await new Promise(resolve => setImmediate(resolve));
      await Assert.throwsAsync(() => host.context.database.connection.runInTransactionAsync(() => Promise.resolve()), SaveUnfinishedException);
    }
    const laterWaits = host.timer.begun - waits;
    held.cut = null;
    await BoundedWait.endAsync(host.engine.shutdown());

    Assert.areEqual(1, SavingSendsTests.sentFiles(host).length);
    Assert.areEqual(rows, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(0, laterWaits);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async takesOnlyTheUnsentMessageBackWhileAReplyRunsAndTheReplyGoesOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => gate.promise;
    const first = await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO waitingMessages");
    const refused = Assert.throwsAsync(async () => host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.namedAsync(host, chat, "s1"),
      MessageDelivery.Queue)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const undone = host.listener.next(EventName.StateResyncRequested);

    const answer = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatCancel, new ChatCancelParams(chat.id, true, "s1").toJson()));
    const refusal = await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    held.release();
    const during = await SavingSendsTests.messageAsync(host, Listed.at(first.replies, 0).id);
    gate.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual("[]", JSON.stringify(answer.payload));
    Assert.areEqual(Resources.messageTakenBack, refusal.message);
    Assert.areEqual(MessageStatus.Running, during.status);
    Assert.areEqual(MessageStatus.Completed, (await SavingSendsTests.messageAsync(host, during.id)).status);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async takesBackOnlyTheMessageAStopNamesAndLeavesTheOneOfAnotherWindow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => gate.promise;
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO waitingMessages");
    const [own, others] = [await SavingSendsTests.namedAsync(host, chat, "own"), await SavingSendsTests.namedAsync(host, chat, "others")];
    const refused = Assert.throwsAsync(() => host.engine.addWaitingAsync(new WaitingMessageAddParams(own, MessageDelivery.Queue)), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const undone = host.listener.next(EventName.StateResyncRequested);

    const adding = host.engine.addWaitingAsync(new WaitingMessageAddParams(others, MessageDelivery.Queue));
    host.engine.takeUnsentBack(new ChatIdParams(chat.id));
    host.engine.takeUnsentBack(new ChatIdParams(chat.id), "own");
    const refusal = await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    held.release();
    const added = await BoundedWait.endAsync(adding);
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    gate.resolve();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.messageTakenBack, refusal.message);
    Assert.areEqual(`${added.id} null`, waiting.map(t => `${t.id} ${String(t.message.sendId)}`).join());
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async takesBackASendOnlyByItsOwnId(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.namedAsync(host, chat, "own")), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const undone = host.listener.next(EventName.StateResyncRequested);

    host.engine.takeUnsentBack(new ChatIdParams(chat.id));
    host.engine.takeUnsentBack(new ChatIdParams(chat.id), "others");
    await new Promise(resolve => setImmediate(resolve));
    const before = (await SavingSendsTests.listAsync(host, chat)).length;
    host.engine.takeUnsentBack(new ChatIdParams(chat.id), "own");
    const refusal = await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    held.release();
    await host.engine.waitForIdle();

    Assert.areEqual(2, before);
    Assert.areEqual(Resources.messageTakenBack, refusal.message);
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(0)
  @TestData(3)
  public async returnsAQueuedMessageToTheQueueWhenItIsStoppedAsItGoesOutAndSendsTheNextOne(refusals: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    const params = await SavingSendsTests.paramsAsync(host, chat);
    const taken = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(chat.id, "Taken back", null, null, params.attachments),
      params.requested, params.providerId), MessageDelivery.Queue));
    using held = SavingSendsTests.holdSend(host);
    gate.resolve();
    await BoundedWait.endAsync(held.reached.promise);
    const during = await host.engine.listWaitingAsync(new ChatIdParams(chat.id));
    host.timer.advance(Resources.slowSendDelay);
    await host.until("the queue to say that it sends", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).isSending);
    const slow = await host.engine.listWaitingAsync(new ChatIdParams(chat.id));
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = refusals;

    const stopped = await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    const whileOwed = await host.engine.listWaitingAsync(new ChatIdParams(chat.id));
    held.release();
    await SavingSendsTests.undoAsync(host);
    await BoundedWait.endAsync(Promise.all(host.followedReturns));
    await host.engine.waitForIdle();
    const after = await host.engine.listWaitingAsync(new ChatIdParams(chat.id));
    const requestsAfterStop = host.adapter.requests.length;
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(await host.askAsync(new MessageSendParams(chat.id, "The next one", null, null),
      params.requested, params.providerId),
      MessageDelivery.Queue));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const folder = join(host.directory.path, "attachments", "waiting-files", chat.id, taken.id);

    Assert.areEqual("false 0 false 1", [during.isSending, stopped.length, after.isSending, requestsAfterStop].join(" "));
    Assert.areEqual("false", slow.messages.map(t => t.isGoing).join());
    Assert.areEqual([null, Resources.messageTakenBack, Resources.messageTakenBack].map(t => `${taken.id} Taken back ${t}`).join("|"),
      [during, whileOwed, after].map(t => t.messages.map(u => `${u.id} ${u.message.text} ${u.failure}`).join()).join("|"));
    Assert.areEqual(1, readdirSync(folder).length);
    Assert.areEqual(1, host.followedReturns.length);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isFalse(host.adapter.requests.some(t => t.prompt.includes("Taken back")));
  }

  @TestMethod
  @TestData("edit", "Changed")
  @TestData("send", "Queued")
  @TestData("remove", "")
  public async takesBackAQueuedMessageThatWaitsForTheDiskBeforeItIsEditedSentNowOrRemoved(way: string, sent: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const params = await SavingSendsTests.paramsAsync(host, chat);
    const paramsOf = (text: string): Promise<MessageSendParams> => host.askAsync(new MessageSendParams(chat.id, text, null, null),
      params.requested, params.providerId);
    using held = SavingSendsTests.holdSend(host);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await paramsOf("Queued"), MessageDelivery.Queue));
    await BoundedWait.endAsync(held.reached.promise);

    if (way === "edit")
      await BoundedWait.endAsync(host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await paramsOf("Changed"))));
    if (way === "send")
      await BoundedWait.endAsync(host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(added.id)));
    if (way === "remove")
      await BoundedWait.endAsync(host.engine.removeWaitingAsync(new WaitingMessageIdParams(added.id)));
    held.release();
    await host.adapter.requested(way === "remove" ? 0 : 1);
    await host.engine.waitForIdle();
    const texts = (await SavingSendsTests.listAsync(host, chat)).filter(t => t.author === MessageAuthor.User).map(t => t.details.at(0)?.text);

    Assert.areEqual(sent, texts.join());
    Assert.areEqual(texts.length, host.adapter.requests.length);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
  }

  @TestMethod
  @TestData("send", "chat", "Queued")
  @TestData("send", "agents", "Queued")
  @TestData("edit", "chat", "Changed")
  @TestData("edit", "agents", "Changed")
  public async keepsAQueuedMessageStoppedWhenTheStopComesWhileItsSendNowOrEditWaitsForTheDisk(way: string, stopped: string, text: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const params = await SavingSendsTests.paramsAsync(host, chat);
    const paramsOf = (text: string): Promise<MessageSendParams> => host.askAsync(new MessageSendParams(chat.id, text, null, null),
      params.requested, params.providerId);
    using held = SavingSendsTests.holdSend(host);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await paramsOf("Queued"), MessageDelivery.Queue));
    await BoundedWait.endAsync(held.reached.promise);
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = 1;
    const again = host.timer.delayed;
    const changing = way === "send" ? host.engine.sendWaitingNowAsync(new WaitingMessageIdParams(added.id))
      : host.engine.editWaitingAsync(new WaitingMessageEditParams(added.id, await paramsOf("Changed")));
    await BoundedWait.endAsync(again);

    if (stopped === "chat")
      await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    else
      await BoundedWait.endAsync(host.engine.stopAgentsAsync());
    held.release();
    host.timer.advance(Resources.sendUndoPause);
    const changed = await BoundedWait.endAsync(changing);
    await host.engine.resumeAgentsAsync();
    await host.engine.waitForIdle();
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;

    Assert.areEqual(`${text} ${Resources.messageTakenBack}`, waiting.map(t => `${t.message.text} ${t.failure}`).join());
    Assert.areEqual(Resources.messageTakenBack, changed.failure);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
  }

  @TestMethod
  public async returnsNoQueuedMessageToAChatThatWasDeletedBeforeTheDiskTookItsReturn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const { connection } = host.context.database;
    const queued = new WaitingMessage("queued", MessageDelivery.Queue, await SavingSendsTests.paramsAsync(host, chat), "2026-12-01T00:00:00.000Z");
    await connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES (?, ?, ?, 't')",
      [queued.id, chat.id, JSON.stringify(queued.toJson())]));
    using held = new HeldTeammates(host.teammates);
    await host.engine.reconcileAsync();
    await BoundedWait.endAsync(held.reached.promise);
    const { runInTransactionAsync } = connection;
    connection.runInTransactionAsync = () => {
      connection.runInTransactionAsync = runInTransactionAsync;
      return Promise.reject(new RangeError("The disk is full."));
    };

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(host.chats.deleteAsync(new ChatIdParams(chat.id)));
    held.release();
    await SavingSendsTests.undoAsync(host);
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await connection.queryAsync(new SqlQuery("SELECT id FROM waitingMessages"))).length);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async returnsAMessageForARunningReplyToTheQueueWhenItIsStoppedBeforeTheReplyGetsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = () => gate.promise;
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat), MessageDelivery.Steer));
    using held = new HeldSave(host.context.database.connection, "UPDATE waitingMessages");
    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await BoundedWait.endAsync(held.reached.promise);

    host.engine.takeUnsentBack(new ChatIdParams(chat.id));
    held.release();
    await SavingSendsTests.undoAsync(host);
    gate.resolve();
    await host.engine.waitForIdle();
    const left = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;

    Assert.areEqual(`${added.id} ${Resources.messageTakenBack}`, left.map(t => `${t.id} ${t.failure}`).join());
    Assert.areEqual("1,0", [host.adapter.requests.length, steers.length].join());
  }

  @TestMethod
  public async givesARunningReplyNoMessageTakenBackWhenTheDiskRefusesItsHandOverAndItsReturn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = () => gate.promise;
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat), MessageDelivery.Steer));
    const { connection } = host.context.database;
    const { runInTransactionAsync } = connection;
    const reached = Promise.withResolvers<void>();
    const handOver = Promise.withResolvers<never>();
    connection.runInTransactionAsync = () => {
      connection.runInTransactionAsync = () => {
        connection.runInTransactionAsync = runInTransactionAsync;
        return Promise.reject(new RangeError("The disk is full."));
      };
      reached.resolve();
      return handOver.promise;
    };
    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    await BoundedWait.endAsync(reached.promise);

    host.engine.takeUnsentBack(new ChatIdParams(chat.id));
    const whileReturning = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;
    handOver.reject(new RangeError("The disk is full."));
    await SavingSendsTests.undoAsync(host);
    gate.resolve();
    await host.engine.waitForIdle();
    const left = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;

    Assert.areEqual(`${added.id} ${Resources.messageTakenBack}`, left.map(t => `${t.id} ${t.failure}`).join());
    Assert.areEqual(`${added.id} ${Resources.messageTakenBack}`, whileReturning.map(t => `${t.id} ${t.failure}`).join());
    Assert.areEqual("1,0", [host.adapter.requests.length, steers.length].join());
  }

  @TestMethod
  public async startsNoReplyToAMessageFromOutsideWhoseChatIsStoppedWhileItWaitsForTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    using held = SavingSendsTests.holdSend(host);
    const sending = host.engine.sendOutsideAsync(teammate.id, "Look at this", "Codex");
    await BoundedWait.endAsync(held.reached.promise);
    const chat = await host.chats.findAsync(Listed.at(await host.messages.listOpenAsync(), 0).chatId);
    Assert.isNotNull(chat);
    const [sent, reply] = await SavingSendsTests.listAsync(host, chat);

    const stopped = await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    held.release();
    await BoundedWait.endAsync(sending);
    await host.engine.waitForIdle();

    Assert.areEqual(0, stopped.length);
    Assert.areEqual(`${sent?.id} ${MessageStatus.Completed},${reply?.id} ${MessageStatus.Cancelled}`,
      (await SavingSendsTests.listAsync(host, chat)).map(t => `${t.id} ${t.status}`).join());
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsNoReplyWhenAMessageReachesTheDiskAsTeamRunCloses(isUpdate: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const sending = host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await BoundedWait.endAsync(held.reached.promise);
    if (isUpdate)
      host.engine.prepareUpdate();

    const closing = host.engine.shutdown();
    held.release();
    const sent = await BoundedWait.endAsync(sending);
    await BoundedWait.endAsync(closing);
    const reply = await SavingSendsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    const kept = await host.context.database.connection.queryAsync(new SqlQuery(Resources.selectKeptReplies));

    Assert.areEqual(isUpdate ? `${MessageStatus.Pending}  1` : `${MessageStatus.Interrupted} ${Resources.replyNotSent} 0`,
      `${reply.status} ${reply.details.at(-1)?.text ?? ""} ${kept.length}`);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async storesNothingOfAMessageTakenBackBeforeItsChangeIsMade(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const request = new AbortController();
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = async (message, transaction) => {
      await insertAsync(message, transaction);
      request.abort();
    };
    const undone = host.listener.next(EventName.StateResyncRequested);

    const refusal = await Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat), request.signal), ServiceException);
    await BoundedWait.endAsync(undone);

    Assert.areEqual(Resources.messageTakenBack, refusal.message);
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(0, SavingSendsTests.sentFiles(host).length);
  }

  @TestMethod
  public async hasNothingToTakeBackOfAMessageWhoseChangeWasUndoneAsItWasStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const request = new AbortController();
    const params = await SavingSendsTests.paramsAsync(host, chat);
    const undone = host.listener.next(EventName.StateResyncRequested);
    using failed = new FailedCommit("INSERT INTO messages", () => request.abort());

    const refusal = await Assert.throwsAsync(() => host.engine.sendAsync(params, request.signal), ServiceException);
    await BoundedWait.endAsync(undone);

    Assert.isTrue(failed.isHit);
    Assert.areEqual(Resources.messageTakenBack, refusal.message);
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(0, SavingSendsTests.sentFiles(host).length);
  }

  @TestMethod
  public async keepsTheFileOfAMessageTeamRunClosedOnAndRemovesThatOfOneTheDatabaseRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const failure = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), SaveUnfinishedException);
    await BoundedWait.endAsync(held.reached.promise);
    held.fail(new SaveUnfinishedException("the disk is full"));
    const unfinished = await BoundedWait.endAsync(failure);
    const kept = SavingSendsTests.sentFiles(host).length;
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    await host.context.database.connection.executeAsync(new SqlQuery(
      "CREATE TEMP TRIGGER refused BEFORE INSERT ON main.messages BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"));
    await Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, other)), Error);

    Assert.areEqual("TeamRun closed while a change waited for the disk: the disk is full.", unfinished.message);
    Assert.areEqual("1,1", [kept, SavingSendsTests.sentFiles(host).length].join());
    Assert.areEqual(2, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async removesTheFileOfAnAddedMessageTheDatabaseRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    const before = SavingSendsTests.sentFiles(host).length;
    await host.context.database.connection.executeAsync(new SqlQuery(
      "CREATE TEMP TRIGGER refused BEFORE INSERT ON main.waitingMessages BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"));

    await Assert.throwsAsync(async () => host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat),
      MessageDelivery.Queue)), Error);

    Assert.areEqual(before, SavingSendsTests.sentFiles(host).length);
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await host.engine.waitForIdle();
  }

  @TestMethod
  @TestData("sent", "chat")
  @TestData("sent", "request")
  @TestData("added", "chat")
  @TestData("added", "request")
  public async takesBackAMessageThatIsStoppedWhileTeamRunStillReadsForIt(kind: string, way: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = new HeldTeammates(host.teammates);
    const request = new AbortController();
    const params = await SavingSendsTests.paramsAsync(host, chat);
    const refused = Assert.throwsAsync(async () => {
      await (kind === "sent" ? host.engine.sendAsync(params, request.signal)
        : host.engine.addWaitingAsync(new WaitingMessageAddParams(params, MessageDelivery.Queue), false, request.signal));
    }, ServiceException);
    await BoundedWait.endAsync(held.reached.promise);

    if (way === "chat")
      await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    else
      request.abort();
    const refusal = await BoundedWait.endAsync(refused);
    held.release();
    await host.until("the read message's file to go", () => SavingSendsTests.sentFiles(host).length === 0);
    await host.engine.waitForIdle();
    const next = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Next", null, null), params.requested, params.providerId));
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.messageTakenBack, refusal.message);
    Assert.areEqual([next.sent.id, Listed.at(next.replies, 0).id].join(), (await SavingSendsTests.listAsync(host, chat)).map(t => t.id).join());
    Assert.areEqual(0, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(0, SavingSendsTests.sentFiles(host).length);
  }

  @TestMethod
  public async readsNothingForAMessageWhoseRequestHadAlreadyEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    let isRead = false;
    using held = new HeldTeammates(host.teammates);
    void held.reached.promise.then(() => {
      isRead = true;
    });

    const refusal = await BoundedWait.endAsync(Assert.throwsAsync(async () =>
      host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat), AbortSignal.abort()), ServiceException));

    Assert.areEqual(Resources.messageTakenBack, refusal.message);
    Assert.isFalse(isRead);
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
  }

  @TestMethod
  @TestData(MessageDelivery.Queue)
  @TestData(MessageDelivery.Steer)
  @TestData(MessageDelivery.StopAndSend)
  public async sendsNoAddedMessageBeforeItIsOnTheDiskSoThatAStopStillTakesItBack(delivery: MessageDelivery): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO waitingMessages");
    const request = new AbortController();
    const refused = Assert.throwsAsync(async () => host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat),
      delivery), false, request.signal), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const [stored] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM waitingMessages"));
    host.adapter.lastListener?.onSteerable?.(t => {
      steers.push(t.text);
      return Promise.resolve(true);
    });
    gate.resolve();
    await BoundedWait.endAsync(host.engine.waitForIdle());
    const during = [host.adapter.requests.length, steers.length, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length];
    const undone = host.listener.next(EventName.StateResyncRequested);

    request.abort();
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);
    held.release();
    await host.engine.waitForIdle();
    await using restarted = await CoreHost.createAsync();
    const again = await restarted.createChatAsync();
    await restarted.context.database.connection.executeAsync(new SqlQuery("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES ('added', ?, ?, 't')",
      [again.id, (stored?.readString("json") ?? "").replaceAll(chat.id, again.id)]));
    await restarted.engine.reconcileAsync();
    await restarted.engine.waitForIdle();
    const kept = (await restarted.engine.listWaitingAsync(new ChatIdParams(again.id))).messages.map(t => t.failure).join();

    Assert.isTrue(stored?.readString("json").includes(Resources.waitingMessageNotSent) === true, stored?.readString("json"));
    Assert.areEqual(Resources.waitingMessageNotSent, kept);
    Assert.areEqual(0, restarted.adapter.requests.length);
    Assert.areEqual("1,0,0", during.join());
    Assert.areEqual("1,0", [host.adapter.requests.length, steers.length].join());
    Assert.areEqual(2, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(1, SavingSendsTests.sentFiles(host).length);
  }

  @TestMethod
  public async sendsNoAddedMessageItStillTakesBackWhenTheRunningReplyEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    using held = new HeldSave(host.context.database.connection, "INSERT INTO waitingMessages");
    const request = new AbortController();
    const refused = Assert.throwsAsync(async () => host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat),
      MessageDelivery.Queue), false, request.signal), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    await host.context.messageShortening.whenEndedAsync();
    held.refusals = 1;

    request.abort();
    await BoundedWait.endAsync(refused);
    held.release();
    await host.until("the first try", () => held.refusals === 0);
    gate.resolve();
    await host.engine.waitForIdle();
    const during = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length;
    await SavingSendsTests.undoAsync(host);
    await host.engine.waitForIdle();

    Assert.areEqual("0,0", [during, (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.length].join());
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(1, SavingSendsTests.sentFiles(host).length);
  }

  @TestMethod
  @TestData(MessageDelivery.Queue)
  @TestData(MessageDelivery.Steer)
  @TestData(MessageDelivery.StopAndSend)
  public async showsAnAddedMessageAsNotSentAndLetsTheReplyWorkOnWhenTheDatabaseRefusesToFreeItForSending(delivery: MessageDelivery): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    using failed = new FailedCommit("UPDATE waitingMessages", () => undefined);

    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat), delivery));
    const during = (await SavingSendsTests.listAsync(host, chat)).at(-1)?.status;
    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await host.engine.waitForIdle();
    const left = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages;

    Assert.isTrue(failed.isHit);
    Assert.areEqual(`${MessageStatus.Running} 1`, `${during} ${stopped.length}`);
    Assert.areEqual(Resources.waitingMessageNotSent, added.failure);
    Assert.areEqual(`${added.id} ${Resources.waitingMessageNotSent}`, left.map(t => `${t.id} ${t.failure}`).join());
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(2, SavingSendsTests.sentFiles(host).length);
  }

  @TestMethod
  public async keepsAQueuedMessagesFileWhenTeamRunClosesBeforeItsSendIsOnTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat));
    await host.adapter.requested(1);
    const added = await host.engine.addWaitingAsync(new WaitingMessageAddParams(await SavingSendsTests.paramsAsync(host, chat), MessageDelivery.Queue));
    using held = SavingSendsTests.holdSend(host);

    gate.resolve();
    await BoundedWait.endAsync(held.reached.promise);
    held.fail(new SaveUnfinishedException("the disk is full"));
    await BoundedWait.endAsync(host.engine.waitForIdle());
    const folder = join(host.directory.path, "attachments", "waiting-files", chat.id, added.id);
    const owed = await host.context.database.connection.queryAsync(new SqlQuery("SELECT name FROM owedRemovals"));

    Assert.areEqual(1, readdirSync(folder).length);
    Assert.areEqual(1, owed.filter(t => t.readString("name").includes(added.id)).length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData("new", false)
  @TestData("member", true)
  @TestData("mode", true)
  @TestData("responder", true)
  public async leavesTheChatsTeammatesAsTheyWereWhenItTakesBackTheirFirstMention(state: string, stays: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const member = new ChatMemberParams(chat.id, teammate.id);
    if (state === "member")
      await host.chats.addMemberAsync(member);
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana look", null, null, [], [teammate.id])), ServiceException);
    await BoundedWait.endAsync(held.reached.promise);
    const during = Object.isNull(await host.chats.findMemberAsync(member));
    if (state === "mode")
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, "plan"));
    if (state === "responder")
      await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(teammate.id)));
    const undone = host.listener.next(EventName.StateResyncRequested);

    await BoundedWait.endAsync(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
    await BoundedWait.endAsync(refused);
    await BoundedWait.endAsync(undone);

    Assert.isFalse(during);
    Assert.areEqual(stays, !Object.isNull(await host.chats.findMemberAsync(member)));
    Assert.areEqual(0, (await SavingSendsTests.listAsync(host, chat)).length);
  }

  private static async undoAsync(host: CoreHost): Promise<void> {
    while (host.listener.count(EventName.StateResyncRequested) === 0) {
      const undone = host.listener.next(EventName.StateResyncRequested);
      const delayed = host.timer.delayed;
      if (host.timer.pendingWithin(Resources.sendUndoPause) > 0)
        host.timer.advance(Resources.sendUndoPause);
      else
        await BoundedWait.endAsync(Promise.race([undone, delayed]));
    }
  }

  private static notTakenBackLine(chat: Chat): string {
    return Resources.formatSendNotTakenBack(chat.id, Resources.formatFailureReason(new RangeError("The disk is full.")));
  }

  private static holdSend(host: CoreHost): HeldSave {
    return new HeldSave(host.context.database.connection, "INSERT INTO messages");
  }

  private static async paramsAsync(host: CoreHost, chat: Chat, flag: PersonFlag | null = null): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chat.id, SavingSendsTests.TEXT, null, null, [new AttachmentInput("a.txt", "text/plain", "YQ==", null)], [], null, null, false, Object.isNull(flag) ? [] : [flag.id]),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async namedAsync(host: CoreHost, chat: Chat, sendId: string): Promise<MessageSendParams> {
    return MessageSendParams.fromJson({ ...(await SavingSendsTests.paramsAsync(host, chat)).toJson(), sendId });
  }

  private static listAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }

  private static async messageAsync(host: CoreHost, id: string): Promise<Message> {
    const message = await host.messages.findAsync(id);
    Assert.isNotNull(message);
    return message;
  }

  private static sentFiles(host: CoreHost): readonly string[] {
    const folder = join(host.directory.path, "attachments");
    return existsSync(folder) ? readdirSync(folder, { withFileTypes: true, recursive: true }).filter(t => t.isFile()).map(t => t.name) : [];
  }
}
