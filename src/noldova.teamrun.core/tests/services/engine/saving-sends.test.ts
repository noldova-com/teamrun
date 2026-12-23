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
import { AttachmentInput, type Chat, ChatIdParams, ErrorCode, EventName, Message, MessageAuthor, MessageDelivery, MessageIdParams, MessageIdsParams,
  MessageListParams, MessageSendParams, MessageStatus, type PersonFlag, RequestedSettings, WaitingMessageAddParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailedCommit } from "../../fixtures/failed-commit.fixture.js";
import { HeldSave } from "../../fixtures/held-save.fixture.js";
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
    await held.reached.promise;
    const saved = await SavingSendsTests.listAsync(host, chat);
    const path = Listed.at(Listed.at(saved, 0).attachments, 0).path;
    const wasThere = existsSync(path);
    const undone = host.listener.next(EventName.StateResyncRequested);

    const stopped = await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    const refusal = await refused;
    await undone;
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
    await held.reached.promise;
    const reply = Listed.at(await SavingSendsTests.listAsync(host, chat), 1);
    const undone = host.listener.next(EventName.StateResyncRequested);

    const stopped: Message[] = [];
    if (way === "reply")
      stopped.push(await host.engine.cancelAsync(new MessageIdParams(reply.id)));
    else if (way === "running replies")
      stopped.push(...await host.engine.stopRunningAsync(new MessageIdsParams([reply.id])));
    else
      request.abort();
    await refused;
    await undone;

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
    await held.reached.promise;
    const undone = host.listener.next(EventName.StateResyncRequested);

    const stopping = host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    request.abort();
    await stopping;
    await refused;
    await undone;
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
    await held.reached.promise;
    const failure = new RangeError("The folder is busy.");
    host.attachments.remove = () => {
      throw failure;
    };
    const undone = host.listener.next(EventName.StateResyncRequested);

    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await refused;
    await undone;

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
    await held.reached.promise;
    const during = (await host.personFlags.listAsync()).map(t => t.id).join();
    const undone = host.listener.next(EventName.StateResyncRequested);

    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await refused;
    await undone;

    Assert.areEqual(other.id, during);
    Assert.areEqual([flag.id, other.id].toSorted().join(), (await host.personFlags.listAsync()).map(t => t.id).toSorted().join());
    Assert.areEqual(2, (await SavingSendsTests.listAsync(host, chat)).length);
  }

  @TestMethod
  public async keepsAMessageItTakesBackAsStoppedWhenAnotherCameAfterItSoThatOneStays(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await held.reached.promise;
    const sent = Listed.at(await SavingSendsTests.listAsync(host, chat), 0);
    await host.messages.insertAsync(new Message("later", chat.id, 2, MessageAuthor.User, null, MessageStatus.Completed, [], null, sent.createdAt, null, sent.createdAt));
    const undone = host.listener.next(EventName.StateResyncRequested);

    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await refused;
    await undone;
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
    await held.reached.promise;
    const folder = join(host.directory.path, "attachments", "waiting-files", chat.id);
    const kept = readdirSync(folder).length;
    const undone = host.listener.next(EventName.StateResyncRequested);

    request.abort();
    await refused;
    await undone;
    const left = existsSync(folder) ? readdirSync(folder).length : 0;
    const waiting = await waitingAsync();
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await host.engine.waitForIdle();

    Assert.areEqual("1,0,0", [kept, left, waiting].join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  @TestData(1, 0)
  @TestData(2, 2)
  public async triesOnceMoreToTakeAMessageBackAndSaysWhatStaysWhenThatFailsToo(refusals: number, left: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    using held = SavingSendsTests.holdSend(host);
    const refused = Assert.throwsAsync(async () => host.engine.sendAsync(await SavingSendsTests.paramsAsync(host, chat)), ServiceException);
    await held.reached.promise;
    held.refusals = refusals;

    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await refused;
    held.release();
    const line = Resources.formatSendNotTakenBack(chat.id, Resources.formatFailureReason(new RangeError("The disk is full.")));
    await host.until("the message to go or the line", () => host.listener.count(EventName.StateResyncRequested) + host.log.lines.filter(t => t === line).length > 0);

    Assert.areEqual(left, (await SavingSendsTests.listAsync(host, chat)).length);
    Assert.areEqual(refusals - 1, host.log.lines.filter(t => t === line).length);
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
    await undone;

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
    await undone;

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
    await held.reached.promise;
    held.fail(new SaveUnfinishedException("the disk is full"));
    const unfinished = await failure;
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
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await host.engine.waitForIdle();
  }

  private static holdSend(host: CoreHost): HeldSave {
    return new HeldSave(host.context.database.connection, "INSERT INTO messages");
  }

  private static async paramsAsync(host: CoreHost, chat: Chat, flag: PersonFlag | null = null): Promise<MessageSendParams> {
    return new MessageSendParams(chat.id, SavingSendsTests.TEXT, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id,
      [new AttachmentInput("a.txt", "text/plain", "YQ==", null)], [], null, null, false, Object.isNull(flag) ? [] : [flag.id]);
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
