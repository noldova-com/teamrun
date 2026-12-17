/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageSender, MessageStatus, ObservedSettings, Provenance, ReplyStartReader,
  RequestedSettings } from "@noldova/teamrun.protocol";

@TestClass
export class ReplyStartReaderTests {
  private static readonly reader: ReplyStartReader = new ReplyStartReader();
  private static readonly elsewhere: MessageSender = new MessageSender("c2", "t2", "Bob");
  private static readonly replies: JsonObject = { source: "chatWake", wakeChatId: "c2", wakeReplies: [{ name: "Bob", status: "Completed", text: "Done." }] };

  @TestMethod
  public tellsAMessageAnotherChatSentFromThePersonsAndFromOneSentIntoARunningReply(): void {
    const here = new MessageSender("c1", "t2", "Bob");
    const outside = new MessageSender("c2", null, "Script", true);
    const read = [ReplyStartReaderTests.message(null, ReplyStartReaderTests.elsewhere), ReplyStartReaderTests.message(null, null),
      ReplyStartReaderTests.message(null, here), ReplyStartReaderTests.message(null, outside),
      ReplyStartReaderTests.message({ steeredInto: "r1" }, ReplyStartReaderTests.elsewhere), ReplyStartReaderTests.reply("m1")]
      .map(t => ReplyStartReaderTests.reader.isFromAnotherChat(t));

    Assert.areEqual("true,false,false,false,false,false", read.join());
  }

  @TestMethod
  public tellsTheRepliesToAMessageThisChatSentFromEveryOtherEnd(): void {
    const { replies } = ReplyStartReaderTests;
    const others: readonly JsonObject[] = [{ ...replies, wakeEnd: "lost" }, { ...replies, wakeChats: [] },
      { ...replies, wakeTask: { kind: "command", name: "npm test" } },
      { ...replies, wakeReplies: [{ name: "Bob", status: "Completed", text: null }, "Bob", { name: "Bob", status: "Gone", text: "Done." }, { text: "Done." }] },
      { ...replies, wakeReplies: null }, { source: "chatWake", wakeReplies: [] }];

    Assert.isTrue(ReplyStartReaderTests.reader.isFromAnotherChat(ReplyStartReaderTests.message(replies, null)));
    Assert.areEqual(others.map(() => "false").join(),
      others.map(t => String(ReplyStartReaderTests.reader.isFromAnotherChat(ReplyStartReaderTests.message(t, null)))).join());
  }

  @TestMethod
  public countsTheEndOfAWatchedMessageOnlyWhenItStartedNoReply(): void {
    const lost = { source: "chatWake", wakeChatId: "c2", wakeEnd: "lost" };
    const read = [lost, { ...lost, wakeReplyId: "r2" }]
      .map(t => ReplyStartReaderTests.reader.isFromAnotherChat(ReplyStartReaderTests.message(t, ReplyStartReaderTests.elsewhere)));

    Assert.areEqual("true,false", read.join());
  }

  @TestMethod
  public readsTheMessageThatLedToAnother(): void {
    const ended = ReplyStartReaderTests.message({ source: "chatWake", wakeSourceMessageId: "r1", wakeTask: { kind: "command", name: "npm test" } }, null);
    const sources = [ReplyStartReaderTests.reply("m1"), ReplyStartReaderTests.reply(null), ended, ReplyStartReaderTests.message(null, null)]
      .map(t => ReplyStartReaderTests.reader.sourceIdOf(t));

    Assert.areEqual("m1,null,r1,null", sources.map(t => String(t)).join());
  }

  private static message(payload: JsonObject | null, sender: MessageSender | null): Message {
    return new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Look.", payload, "t")], null, "t", null, "t", [], null, null, [], sender);
  }

  private static reply(inReplyTo: string | null): Message {
    return new Message("r1", "c1", 1, MessageAuthor.Provider, inReplyTo, MessageStatus.Completed, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t");
  }
}
