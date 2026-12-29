/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatsService, Resources } from "@noldova/teamrun.core";
import { ServiceException } from "@noldova/teamrun.services";
import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, Chat, ChatCreateParams, ChatIdParams,
  ChatListArchivedParams, ChatListPart, ChatListPartParams, ErrorCode, Harness, Message, MessageAuthor, MessageListParams, MessageSender,
  MessageSendParams, MessageStatus, MethodName, ObservedSettings, OrganizationChat, Provenance, Request, RequestedSettings, TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ArchivedChatsTests {
  @TestMethod
  public async leavesTheListAndComesBackUnchangedAlsoAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [kept, chat] = [await host.createChatAsync(), await host.createChatAsync()];
    await ArchivedChatsTests.askAsync(host, chat);
    const before = await host.chats.findAsync(chat.id);
    const messages = await ArchivedChatsTests.countAsync(host, chat);

    const archived = Chat.fromJson(await ArchivedChatsTests.answerAsync(host, MethodName.ChatArchive, chat.id));
    const again = Chat.fromJson(await ArchivedChatsTests.answerAsync(host, MethodName.ChatArchive, chat.id));
    const reopened = new ChatsService(host.context, host.drafts, host.log);
    const listed = ChatListPart.fromJson(await reopened.listPartAsync(new ChatListPartParams(chat.projectId)));
    const away = ChatListPart.fromJson(await reopened.listArchivedAsync(new ChatListArchivedParams()));
    const back = Chat.fromJson(await ArchivedChatsTests.answerAsync(host, MethodName.ChatUnarchive, chat.id));

    Assert.isNotNull(archived.archive?.at);
    Assert.areEqual(archived.archive?.at, again.archive?.at);
    Assert.areEqual([kept.id].join(), listed.chats.map(t => t.id).join());
    Assert.areEqual([chat.id].join(), away.chats.map(t => t.id).join());
    Assert.areEqual(JSON.stringify(before?.toJson()), JSON.stringify(back.toJson()));
    Assert.areEqual(messages, await ArchivedChatsTests.countAsync(host, chat));
    Assert.areEqual(0, (await ArchivedChatsTests.awayAsync(host)).length);
  }

  @TestMethod
  public async listsTheChatArchivedLastFirstAcrossProjectsAndGoesOnFromAPlace(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chats = [await host.createChatAsync(), await host.chats.createAsync(new ChatCreateParams(null, null)), await host.createChatAsync()];
    for (const [index, chat] of chats.entries()) {
      await host.chats.archiveAsync(chat.id);
      const at = `2026-12-0${index + 1}T00:00:00.000Z`;
      await host.context.database.connection.executeAsync(
        new SqlQuery("UPDATE chats SET archivedAt = ?, json = json_set(json, '$.archive.at', ?) WHERE id = ?", [at, at, chat.id]));
    }

    const all = await ArchivedChatsTests.awayAsync(host);
    const [last] = all;
    const after = ChatListArchivedParams.fromJson({ after: { updatedAt: last?.archive?.at, id: last?.id } });
    const rest = ChatListPart.fromJson(await host.chats.listArchivedAsync(after));

    Assert.areEqual(chats.toReversed().map(t => t.id).join(), all.map(t => t.id).join());
    Assert.areEqual(chats.toReversed().slice(1).map(t => t.id).join(), rest.chats.map(t => t.id).join());
    Assert.isNull(rest.next);
    Assert.isNotNull(all[1]?.folder);
  }

  @TestMethod
  public async givesTheListsInPartsWithoutReadingTheArchivedOnesForTheExplorer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const plan = async (sql: string, parameters: readonly (string | number)[]): Promise<string> =>
      (await host.context.database.connection.queryAsync(new SqlQuery(`EXPLAIN QUERY PLAN ${sql}`, parameters))).map(t => t.readString("detail")).join();
    await host.context.database.connection.executeAsync(new SqlQuery("WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1001) "
      + "INSERT INTO chats (id, projectId, json, createdAt, updatedAt, archivedAt) SELECT 'a' || i, projectId, "
      + "json_set(json, '$.id', 'a' || i, '$.archive', json('{\"at\":\"t\",\"seenAt\":\"t\",\"hasNews\":false}')), "
      + "createdAt, updatedAt, 't' FROM chats, n WHERE id = ?", [chat.id]));

    const first = ChatListPart.fromJson(await host.chats.listArchivedAsync(new ChatListArchivedParams()));
    const second = ChatListPart.fromJson(await host.chats.listArchivedAsync(new ChatListArchivedParams(first.next)));

    Assert.areEqual("1000,1", [first.chats.length, second.chats.length].join());
    Assert.isNull(second.next);
    Assert.isTrue((await plan(Resources.selectFirstChats, [String(chat.projectId), 1])).includes("IX_chats_projectId_updatedAt_id_listed"));
    Assert.isTrue((await plan(Resources.selectFirstArchivedChats, [1])).includes("IX_chats_archivedAt_id"));
  }

  @TestMethod
  public async comesBackWhenAMessageIsSentToIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.chats.archiveAsync(chat.id);

    await ArchivedChatsTests.askAsync(host, chat);

    Assert.isNull((await host.chats.findAsync(chat.id))?.archive ?? null);
    Assert.areEqual(0, (await ArchivedChatsTests.awayAsync(host)).length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async namesTheMessageOfAnotherChatThatTookItBackAndNotThePersons(isFromAnotherChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.chats.archiveAsync(chat.id);
    const sender = isFromAnotherChat ? new MessageSender("other", "reviewer", "Reviewer") : null;

    await host.messages.insertAsync(new Message("m1", chat.id, 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t", [], null, null,
      [], sender));
    const back = await host.chats.findAsync(chat.id);

    Assert.isFalse(back?.isArchived ?? true);
    Assert.areEqual(isFromAnotherChat ? "m1,Reviewer" : ",", [back?.returnedBy?.messageId, back?.returnedBy?.senderName].join());
  }

  @TestMethod
  public async staysArchivedWhenAReplyEndsAndComesBackWhenItAsksSomething(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.chats.archiveAsync(chat.id);
    const reply = ArchivedChatsTests.replyOf(chat, "reply", 1, "t1");

    await host.messages.insertAsync(reply);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));
    const ended = await host.chats.findAsync(chat.id);
    await host.approvals.insertAsync(new Approval("a1", "reply", ApprovalKind.Tool, "Bash", "Run", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null));

    Assert.isTrue(ended?.archive?.hasNews ?? false);
    Assert.isNull((await host.chats.findAsync(chat.id))?.archive ?? null);
  }

  @TestMethod
  public async hasNewsOnceAReplyEndsUntilThePersonLooksAtIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = ArchivedChatsTests.replyOf(chat, "reply", 1, "2026");
    const later = ArchivedChatsTests.replyOf(chat, "later", 2, "2026");
    await host.messages.insertAsync(reply);
    await host.messages.insertAsync(later);
    const hasNews = async (): Promise<boolean | undefined> =>
      Chat.fromJson(await ArchivedChatsTests.answerAsync(host, MethodName.ChatRead, chat.id)).archive?.hasNews;
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "2026-01-01"));
    await host.chats.archiveAsync(chat.id);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "2026-01-01"));
    const early = await hasNews();
    await host.messages.updateAsync(later.withStatus(MessageStatus.Completed, "2026-01-02"));
    const past = await hasNews();
    await host.messages.updateAsync(later.withStatus(MessageStatus.Completed, "2999-01-01"));
    const told = await hasNews();
    await ArchivedChatsTests.answerAsync(host, MethodName.ChatArchiveSeen, chat.id);

    Assert.areEqual("false,false,true,false", [early, past, told, await hasNews()].join());
    Assert.isNull(Chat.fromJson(await ArchivedChatsTests.answerAsync(host, MethodName.ChatUnarchive, chat.id)).archive);
    Assert.isNull(Chat.fromJson(await ArchivedChatsTests.answerAsync(host, MethodName.ChatArchiveSeen, chat.id)).archive);
  }

  @TestMethod
  public async refusesTheChatOfATeammateInAnOrganization(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null, null, null));
    const chat = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, bob.id));

    const refused = await Assert.throwsAsync(() => host.chats.archiveAsync(chat.id), ServiceException);

    Assert.areEqual([ErrorCode.InvalidParams, Resources.organizationChatNotArchived].join(), [refused.info.name, refused.message].join());
    Assert.isNull((await host.chats.findAsync(chat.id))?.archive ?? null);
  }

  @TestMethod
  @TestData(MethodName.ChatArchive)
  @TestData(MethodName.ChatUnarchive)
  @TestData(MethodName.ChatWorkRead)
  @TestData(MethodName.ChatArchiveSeen)
  @TestData(MethodName.ChatRead)
  public async refusesAChatThatDoesNotExist(method: MethodName): Promise<void> {
    await using host = await CoreHost.createAsync();

    const response = await host.dispatcher.dispatch(new Request("r1", method, new ChatIdParams("gone").toJson()));

    Assert.areEqual(ErrorCode.NotFound, response.info?.name);
  }

  private static replyOf(chat: Chat, id: string, sequence: number, at: string): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(id, chat.id, sequence, MessageAuthor.Provider, null, MessageStatus.Running, [], provenance, at, at, null);
  }

  private static async askAsync(host: CoreHost, chat: Chat): Promise<void> {
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Go on", null, null, []), new RequestedSettings("fake", null, null), null));
    await host.engine.waitForIdle();
  }

  private static async countAsync(host: CoreHost, chat: Chat): Promise<number> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).length;
  }

  private static async awayAsync(host: CoreHost): Promise<readonly Chat[]> {
    const response = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatListArchived, new ChatListArchivedParams().toJson()));
    Assert.isFalse(response.hasErrors);
    return ChatListPart.fromJson(response.payload).chats;
  }

  private static async answerAsync(host: CoreHost, method: MethodName, chatId: string): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r1", method, new ChatIdParams(chatId).toJson()));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
