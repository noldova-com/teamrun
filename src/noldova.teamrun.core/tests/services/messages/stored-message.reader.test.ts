/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, ChatIdParams, ChatMemberParams, ChatSearchParams, DetailKind,
  Message, MessageAuthor, MessageDetail, MessageListParams, MessagePageParams, MessageStatus } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";

@TestClass
export class StoredMessageReaderTests {
  private static readonly deep: string = "{\"a\":".repeat(69) + "{}" + "}".repeat(69);
  private static readonly note: string = "TeamRun can't read this message. It kept the message's saved data.";
  private static readonly noId: string = "json_remove(json, '$.id')";

  @TestMethod
  public async opensAChatAnEarlierVersionSavedTooDeepAndEndsItsReplyAtTheStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await StoredMessageReaderTests.changeAsync(host, `json_set(json, '$.details[2].payload', json('${StoredMessageReaderTests.deep}'))`);

    const saved = await OpenReply.readStoredAsync(host.context);
    const read = await host.messages.findAsync(reply.id);
    await host.messages.listAsync(new MessageListParams(reply.chatId, null));
    const kept = await OpenReply.readStoredAsync(host.context);
    await host.engine.reconcileAsync();

    Assert.isTrue(saved.includes(StoredMessageReaderTests.deep));
    Assert.areEqual(saved, kept);
    Assert.areEqual("plan,Explore,ls,a.txt,The first needle", read?.details.map(t => t.text).join());
    Assert.isTrue(JSON.stringify(read?.details[2]?.payload).includes("so TeamRun left the rest out."));
    Assert.areEqual(MessageStatus.Interrupted, (await host.messages.findAsync(reply.id))?.status);
    Assert.areEqual(0, host.log.lines.filter(t => t.includes("couldn't be read whole")).length);
  }

  @TestMethod
  public async showsAStepItCannotReadAsANoteThatKeepsItsDataBesideTheReplysOtherSteps(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await StoredMessageReaderTests.changeAsync(host, "json_set(json, '$.details[2].kind', 'Unknown', '$.details[3]', 5)");

    const read = await host.messages.findAsync(reply.id);
    await host.messages.listAsync(new MessageListParams(reply.chatId, null));
    const folders = await host.messages.listWrittenFoldersAsync(reply.chatId, null);
    await host.engine.reconcileAsync();
    const ended = await host.messages.findAsync(reply.id);

    const unread = "TeamRun can't read this step. It kept the step's saved data.";
    Assert.areEqual(`0:plan|1:Explore|2:${unread}|3:${unread}|4:The first needle`, read?.details.map(t => `${t.sequence}:${t.text}`).join("|"));
    Assert.areEqual(DetailKind.Note, read?.details[2]?.kind);
    Assert.areEqual("false,false,true,true,false", read?.details.map(t => t.isUnreadable).join());
    Assert.areEqual("work", folders.folders.map(t => basename(t)).join());
    Assert.areEqual(MessageStatus.Interrupted, ended?.status);
    Assert.areEqual(JSON.stringify(read?.details[2]?.toJson()), JSON.stringify(ended?.details[2]?.toJson()));
    Assert.isTrue(JSON.stringify(ended?.details[2]?.payload).includes("Unknown"));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`The saved message or approval ${reply.id} couldn't be read whole`)).length);
  }

  @TestMethod
  @TestData("json_set(json, '$.author', 'Nobody')")
  @TestData("json_set(json, '$.author', 'Nobody', '$.createdAt', 5)")
  @TestData("json_set(json, '$.details', 5, '$.author', 'Nobody')")
  @TestData("json_set(json, '$.sequence', -1)")
  @TestData("json_remove(json, '$.id')")
  @TestData("json_remove(json, '$.chatId')")
  @TestData("json('[]')")
  @TestData("'{'")
  public async keepsTheOtherMessagesOfAChatReadableWhateverIsWrongWithOne(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));
    const other = StoredMessageReaderTests.other(reply, "other", 2, "Another needle");
    await host.messages.insertAsync(other);
    await StoredMessageReaderTests.changeAsync(host, change);

    const listed = await host.messages.listAsync(new MessageListParams(reply.chatId, null));
    const page = await host.messages.pageAsync(new MessagePageParams(reply.chatId, null, null, 10));
    const found = await host.chats.searchMessagesAsync(new ChatSearchParams("needle", 10));
    const chats = await host.chats.searchAsync(new ChatSearchParams("Another needle", 10));
    const work = await host.messages.readTeammateWorkAsync(reply.teammateId ?? "");
    await host.engine.reconcileAsync();

    Assert.areEqual("reply-1,other", listed.map(t => t.id).join());
    Assert.areEqual("reply-1,other", page.messages.map(t => t.id).join());
    Assert.isTrue(found.hits.some(t => t.messageId === "other"));
    Assert.areEqual(1, chats.hits.length);
    Assert.areEqual(0, work.documents.length);
    Assert.areEqual(StoredMessageReaderTests.note, listed[0]?.details[0]?.text);
    Assert.areEqual(MessageAuthor.TeamRun, listed[0]?.author);
    Assert.areEqual(StoredMessageReaderTests.note, (await host.messages.findAsync(reply.id))?.details[0]?.text);
  }

  @TestMethod
  @TestData("UPDATE messages SET json = json_remove(json, '$.id')", "TeamRun can't read this message. It kept the message's saved data.")
  @TestData("UPDATE messages SET json = '{'", "TeamRun can't read this message. It kept the message's saved data.")
  @TestData("UPDATE openReplySteps SET json = '{'", "plan,Explore,ls,a.txt,The first needle,The runtime stopped before this reply ended.")
  public async endsAnOpenReplyItCannotReadAtTheStartSoItsChatCanGo(change: string, texts: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.updateAsync(OpenReply.withStep(reply, "one"));
    await host.context.database.connection.executeAsync(new SqlQuery(change));

    await host.engine.reconcileAsync();
    const open = await host.messages.listOpenAsync();
    const read = await host.messages.findAsync(reply.id);
    await host.chats.deleteAsync(new ChatIdParams(reply.chatId));

    Assert.areEqual(0, open.length);
    Assert.areEqual(texts, read?.details.map(t => t.text).join());
    Assert.areEqual(0, await StoredMessageReaderTests.countAsync(host));
  }

  @TestMethod
  public async rewindsAndDeletesAChatWithAMessageItCannotRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.updateAsync(reply.withStatus(MessageStatus.Completed, "t2"));
    await host.messages.insertAsync(StoredMessageReaderTests.other(reply, "other", 2, "Another"));
    await host.personFlags.addAsync(reply, "Look at this");
    await StoredMessageReaderTests.changeAsync(host, StoredMessageReaderTests.noId);

    const removed = await host.chats.removeFromAsync(reply.chatId, 1);
    const left = await StoredMessageReaderTests.countAsync(host);
    const flags = await host.personFlags.listAsync();
    await host.messages.insertAsync(reply);
    await StoredMessageReaderTests.changeAsync(host, StoredMessageReaderTests.noId);
    const error = await Assert.throwsAsync(() => host.chats.removeMemberAsync(new ChatMemberParams(reply.chatId, reply.teammateId ?? "")),
      ServiceException);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET status = 'Completed'"));
    await host.chats.deleteAsync(new ChatIdParams(reply.chatId));

    Assert.areEqual("reply-1,other", removed.map(t => t.id).join());
    Assert.areEqual(0, left);
    Assert.areEqual(0, flags.length);
    Assert.isTrue(error.info.arguments.includes(reply.id));
    Assert.areEqual(0, await StoredMessageReaderTests.countAsync(host));
  }

  @TestMethod
  public async leavesOutAnApprovalItCannotReadAndStartsWithTheOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    for (const id of ["a1", "a2", "a3"])
      await host.approvals.insertAsync(StoredMessageReaderTests.approval(id, reply.id));
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("UPDATE approvals SET json = json_set(json, '$.kind', 'Unknown') WHERE id = 'a1'"));
    await connection.executeAsync(new SqlQuery("UPDATE approvals SET json = json('[]') WHERE id = 'a3'"));

    const listed = await host.approvals.listAsync(new ChatIdParams(reply.chatId));
    await host.engine.reconcileAsync();

    Assert.areEqual("a2", listed.map(t => t.id).join());
    Assert.isNull(await host.approvals.findAsync("a1"));
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync("a2"))?.status);
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("The saved message or approval a1 couldn't be read whole")).length);
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("The saved message or approval a3 couldn't be read whole")).length);
  }

  private static approval(id: string, messageId: string): Approval {
    return new Approval(id, messageId, ApprovalKind.Tool, "tool", "Run", null, [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)],
      ApprovalStatus.Pending, null, "t", null);
  }

  private static other(reply: Message, id: string, sequence: number, text: string): Message {
    return new Message(id, reply.chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, null, "t")], null, "t",
      null, "t");
  }

  private static async changeAsync(host: CoreHost, change: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(`UPDATE messages SET json = ${change} WHERE id = '${OpenReply.ID}'`));
  }

  private static async countAsync(host: CoreHost): Promise<number> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messages"));
    return record?.readInteger("count") ?? -1;
  }
}
