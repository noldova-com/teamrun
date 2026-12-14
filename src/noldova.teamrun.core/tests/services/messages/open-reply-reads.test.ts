/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { MessagesService, Resources } from "@noldova/teamrun.core";
import {
  ChatMemberParams, DetailKind, Harness, Message, MessageAttachment, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, ReplyUsage,
  RequestedSettings, SubAgent, SubAgentStatus, TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class OpenReplyReadsTests {
  private static readonly EVERYTHING: string = "agents reply-1 usage reply-1 files /data/reply-1.txt";

  @TestMethod
  @TestData(MessageStatus.Pending)
  @TestData(MessageStatus.Running)
  @TestData(MessageStatus.AwaitingApproval)
  @TestData(MessageStatus.Completed)
  @TestData(MessageStatus.Cancelled)
  @TestData(MessageStatus.Interrupted)
  @TestData(MessageStatus.Failed)
  public async readsAReplysAgentsUsageAndFilesTheSameWhateverItsStatus(status: MessageStatus): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.messages.insertAsync(await OpenReplyReadsTests.replyAsync(host, status));

    Assert.areEqual(OpenReplyReadsTests.EVERYTHING, await OpenReplyReadsTests.readAsync(host.messages, host.context.database.connection));
  }

  @TestMethod
  @TestData(MessageStatus.Completed)
  @TestData(MessageStatus.Cancelled)
  public async putsAReplyThatEndsIntoTheIndexesInTheSaveThatEndsIt(status: MessageStatus): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReplyReadsTests.replyAsync(host, MessageStatus.Running);
    await host.messages.insertAsync(reply);
    const open = await OpenReplyReadsTests.listIndexedAsync(host.context.database.connection);

    await host.context.database.connection.runInTransactionAsync(async transaction => {
      await host.messages.updateAsync(reply.withStatus(status, "t2"), transaction);

      Assert.areEqual("1,1,1", await OpenReplyReadsTests.listIndexedAsync(transaction));
    });

    Assert.areEqual("0,0,0", open);
    Assert.areEqual(OpenReplyReadsTests.EVERYTHING, await OpenReplyReadsTests.readAsync(host.messages, host.context.database.connection));
  }

  @TestMethod
  public async readsAReplyThatACrashLeftOpenOnceTheDatabaseOpensAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.messages.insertAsync(await OpenReplyReadsTests.replyAsync(host, MessageStatus.Running));

    await using reopened = await TestDatabase.openAsync(host.directory.path);

    Assert.areEqual(OpenReplyReadsTests.EVERYTHING, await OpenReplyReadsTests.readAsync(new MessagesService(reopened), reopened.database.connection));
  }

  @TestMethod
  @TestData(MessageStatus.Running, MessageStatus.Completed)
  @TestData(MessageStatus.Completed, MessageStatus.Running)
  public async readsTheUsageOfTheLaterOfAnOpenReplyAndAClosedOne(earlier: MessageStatus, later: MessageStatus): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await OpenReplyReadsTests.replyAsync(host, earlier);
    Assert.isNotNull(first.teammateId);
    await host.messages.insertAsync(first);
    await host.messages.insertAsync(OpenReplyReadsTests.reply(first.chatId, first.teammateId, 2, later));

    Assert.areEqual("agents reply-1,reply-2 usage reply-2 files /data/reply-1.txt,/data/reply-2.txt",
      await OpenReplyReadsTests.readAsync(host.messages, host.context.database.connection));
  }

  private static async replyAsync(host: CoreHost, status: MessageStatus): Promise<Message> {
    const chat = await host.createChatAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.createProviderAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    return OpenReplyReadsTests.reply(chat.id, teammate.id, 1, status);
  }

  private static reply(chatId: string, teammateId: string, sequence: number, status: MessageStatus): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false, null, null,
      new ReplyUsage(100, 10, null, null));
    const agent = new SubAgent("t1", "Explore", "Explore", null, SubAgentStatus.Running, true);
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, null, status,
      [new MessageDetail(0, DetailKind.SubAgent, "Explore", agent.toJson(), "t")], provenance, "t", "t", null, [new MessageAttachment("a.txt", "text/plain", 1, `/data/reply-${sequence}.txt`)], teammateId, "Ada");
  }

  private static async readAsync(messages: MessagesService, connection: SqlConnection | SqlTransaction): Promise<string> {
    const agents = (await messages.listWithRunningSubAgentsAsync()).map(t => t.id).join();
    const usage = (await messages.listTeammateUsageAsync()).map(t => t.messageId).join();
    const files = (await connection.queryAsync(new SqlQuery(Resources.selectAttachmentPaths))).map(t => t.readString("path")).sort().join();
    return `agents ${agents} usage ${usage} files ${files}`;
  }

  private static async listIndexedAsync(connection: SqlConnection | SqlTransaction): Promise<string> {
    return [await OpenReplyReadsTests.countAsync(connection, "IX_messages_chatId_sequence_attachments", Resources.formatHasAttachments(null)),
      await OpenReplyReadsTests.countAsync(connection, "IX_messages_chatId_sequence_runningSubAgents", Resources.formatMayRunSubAgent(null)),
      await OpenReplyReadsTests.countAsync(connection, "IX_messages_chatId_teammateId_usage", Resources.formatHasUsage(null))].join();
  }

  private static async countAsync(connection: SqlConnection | SqlTransaction, index: string, condition: string): Promise<number> {
    const [row] = await connection.queryAsync(new SqlQuery(
      `SELECT count(*) AS total FROM messages INDEXED BY ${index} WHERE ${Resources.isClosedMessage} AND ${condition}`));
    Assert.isDefined(row);
    return row.readInteger("total");
  }
}
