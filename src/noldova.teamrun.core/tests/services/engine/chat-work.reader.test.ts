/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ReminderReport, Resources, TurnReminder, type TurnRequest } from "@noldova/teamrun.core";
import {
  Chat, ChatArchiveParams, ChatIdParams, ChatWork, CommandStartParams, ErrorCode, Message, MessageAuthor, MessageSendParams, MessageStatus, MethodName,
  ObservedSettings, Provenance, Request, RequestedSettings, SenderEnvironment
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ChatWorkReaderTests {
  private static readonly due: number = 600_000;

  @TestMethod
  public async saysWhoRepliesAndWhoWaitsForAnAnswerEachOnceAndOnlyOfThatChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    await ChatWorkReaderTests.insertAsync(host, chat, 1, "Builder", MessageStatus.Running);
    await ChatWorkReaderTests.insertAsync(host, chat, 2, "Builder", MessageStatus.Pending);
    await ChatWorkReaderTests.insertAsync(host, chat, 3, "Reviewer", MessageStatus.AwaitingApproval);
    await ChatWorkReaderTests.insertAsync(host, chat, 4, "Reviewer", MessageStatus.Pending);
    await ChatWorkReaderTests.insertAsync(host, chat, 5, "Writer", MessageStatus.Completed);
    await ChatWorkReaderTests.insertAsync(host, other, 1, "Tester", MessageStatus.Running);

    const work = await ChatWorkReaderTests.workAsync(host, chat);

    Assert.areEqual(JSON.stringify(new ChatWork(["Builder"], ["Reviewer"], 0, null).toJson()), JSON.stringify(work.toJson()));
  }

  @TestMethod
  public async archivesAChatWithATaskAndAReminderOnlyWhenAskedAnyway(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
    };
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Go", null, null, []),
      new RequestedSettings("fake", null, null), null));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(sent.replies[0]?.id ?? "none");
    await host.adapter.lastListener?.onRemindersAsync?.(new ReminderReport(reply?.provenance?.nativeSessionId ?? "none", 0, host.timer.now(),
      [new TurnReminder("later", "0 7 * * *", false, "Later", true, 2 * ChatWorkReaderTests.due),
        new TurnReminder("next", "0 7 * * *", false, "Next", true, ChatWorkReaderTests.due)]));

    const work = await ChatWorkReaderTests.workAsync(host, chat);
    const refused = await host.dispatcher.dispatch(new Request("r", MethodName.ChatArchive, new ChatArchiveParams(chat.id).toJson()));
    const kept = await host.chats.findAsync(chat.id);
    const archived = await host.dispatcher.dispatch(new Request("r", MethodName.ChatArchive, new ChatArchiveParams(chat.id, true).toJson()));

    const expected = new ChatWork([], [], 1, new Date(ChatWorkReaderTests.due).toISOString());
    Assert.areEqual(JSON.stringify(expected.toJson()), JSON.stringify(work.toJson()));
    Assert.areEqual([ErrorCode.Conflict, Resources.formatChatWorkGoesOn(expected)].join(), [refused.info?.name, refused.info?.message].join());
    Assert.isNull(kept?.archive);
    Assert.isNotNull(Chat.fromJson(archived.payload).archive);
    Assert.areEqual(1, (await ChatWorkReaderTests.workAsync(host, chat)).taskCount);
    host.commands.started[0]?.end(0);
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async refusesAReplyThatStartsAfterTheCheckAndBeforeTheChatIsArchived(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const archiveAsync = host.chats.archiveAsync.bind(host.chats);
    host.chats.archiveAsync = async (chatId, requireAsync) => {
      await ChatWorkReaderTests.insertAsync(host, chat, 1, "Builder", MessageStatus.Pending);
      return await archiveAsync(chatId, requireAsync);
    };

    const refused = await host.dispatcher.dispatch(new Request("r", MethodName.ChatArchive, new ChatArchiveParams(chat.id).toJson()));

    Assert.areEqual([ErrorCode.Conflict, Resources.formatChatWorkGoesOn(new ChatWork(["Builder"], [], 0, null))].join(),
      [refused.info?.name, refused.info?.message].join());
    Assert.isFalse((await host.chats.findAsync(chat.id))?.isArchived ?? true);
  }

  @TestMethod
  @TestData(new ChatWork(["Ann"], [], 0, null), "Ann still replies")
  @TestData(new ChatWork(["Ann", "Bob"], ["Cy"], 1, null), "Ann and Bob still reply, Cy waits for an answer and a background task still runs")
  @TestData(new ChatWork([], ["Ann", "Bob"], 2, "10:00"), "Ann and Bob wait for an answer, 2 background tasks still run and a reminder is due at 10:00")
  public namesInTheRefusalWhatGoesOn(work: ChatWork, named: string): void {
    Assert.isTrue(Resources.formatChatWorkGoesOn(work).includes(`in it, ${named}. `));
  }

  private static async insertAsync(host: CoreHost, chat: Chat, sequence: number, name: string, status: MessageStatus): Promise<void> {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message(`${chat.id}-${sequence}`, chat.id, sequence, MessageAuthor.Provider, null, status, [], provenance, "t",
      status === MessageStatus.Pending ? null : "t", status === MessageStatus.Completed ? "t" : null, [], name, name));
  }

  private static async workAsync(host: CoreHost, chat: Chat): Promise<ChatWork> {
    const response = await host.dispatcher.dispatch(new Request("r", MethodName.ChatWorkRead, new ChatIdParams(chat.id).toJson()));
    return ChatWork.fromJson(response.payload);
  }
}
