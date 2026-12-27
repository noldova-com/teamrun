/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { UsageException } from "@noldova/desktop.cli";
import {
  ContentClip, type Chat, ChatListParams, DetailKind, Message, MessageAuthor, MessageDetail, MessageDetailsPageParams, MessagePage, MessagePageParams,
  MessageSender, MessageStatus
} from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";
import { ShellWords } from "../fixtures/shell-words.fixture.js";

@TestClass
export class MessagesCommandTests {
  @TestMethod
  public async listsEachMessagesSequenceAuthorStatusAndText(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const page = new MessagePage([
      SampleData.user("m1", "c1", 0, "Check the notes"),
      SampleData.reply("m2", "c1", 1, MessageStatus.Completed, [
        SampleData.detail(0, DetailKind.Text, "Looked."), SampleData.detail(1, DetailKind.Command, "> ls"), SampleData.detail(2, DetailKind.Text, "All good.")
      ], SampleData.alice),
      SampleData.reply("m3", "c1", 2, MessageStatus.Running)
    ], true, false, 3);
    context.answer("teamrun.messagePage", () => page.toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual("#0 User (Completed): Check the notes\n#1 Alice (Completed): Looked.\n\nAll good.\n#2 Provider (Running): ", MessagesCommandTests.untimed(result.text));
    Assert.areEqual(JSON.stringify(page.toJson()), JSON.stringify(result.value));
    const params = MessagePageParams.fromJson(context.payloadsOf("teamrun.messagePage")[0]);
    Assert.areEqual("c1 null null 20", `${params.chatId} ${params.beforeSequence} ${params.afterSequence} ${params.limit}`);
  }

  @TestMethod
  @TestData(MessageStatus.Pending, "Waiting for a reply")
  @TestData(MessageStatus.Cancelled, "Not read")
  @TestData(MessageStatus.Failed, "Not read")
  @TestData(MessageStatus.Completed, "Completed")
  public async saysAMessageWaitsOrWasNotReadWhenItsReplyHasNotStarted(status: MessageStatus, shown: string): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const sample = SampleData.reply("m2", "c1", 1, status);
    const reply = new Message(sample.id, sample.chatId, 1, sample.author, "m1", status, [], sample.provenance, sample.createdAt, null, sample.endedAt);
    const page = new MessagePage([SampleData.user("m1", "c1", 0, "Check the notes"), reply], false, false, 2);
    context.answer("teamrun.messagePage", () => page.toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual(`#0 User (${shown}): Check the notes\n#1 Provider (${status}): `, MessagesCommandTests.untimed(result.text));
  }

  @TestMethod
  @TestData(MessageStatus.Pending, "Waiting for a reply")
  @TestData(MessageStatus.Cancelled, "Not read")
  public async saysAMessageWaitsOrWasNotReadWhenItsReplyIsPastThePage(status: MessageStatus, shown: string): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const sample = SampleData.reply("m2", "c1", 1, status);
    const reply = new Message(sample.id, sample.chatId, 1, sample.author, "m1", status, [], sample.provenance, sample.createdAt, null, sample.endedAt);
    const page = new MessagePage([SampleData.user("m1", "c1", 0, "Check the notes")], false, true, 2);
    context.answer("teamrun.messagePage", t => (Object.isNull(MessagePageParams.fromJson(t).afterSequence) ? page : new MessagePage([reply], true, false, 2)).toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", before: 1, limit: 20 });

    Assert.areEqual(`#0 User (${shown}): Check the notes`, MessagesCommandTests.untimed(result.text));
    Assert.areEqual(JSON.stringify(page.toJson()), JSON.stringify(result.value));
    const asked = context.payloadsOf("teamrun.messagePage").map(t => MessagePageParams.fromJson(t));
    Assert.areEqual("1:null:20,null:0:50", asked.map(t => `${t.beforeSequence}:${t.afterSequence}:${t.limit}`).join());
  }

  @TestMethod
  @TestData(MessageStatus.Pending, "Waiting for a reply")
  @TestData(MessageStatus.Cancelled, "Not read")
  public async readsOnWhenThePageAfterTheListIsShortUntilItFindsTheReply(status: MessageStatus, shown: string): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const sample = SampleData.reply("m6", "c1", 5, status);
    const reply = new Message(sample.id, sample.chatId, 5, sample.author, "m1", status, [], sample.provenance, sample.createdAt, null, sample.endedAt);
    const others = [1, 2, 3, 4].map(t => SampleData.reply(`m${t + 1}`, "c1", t, MessageStatus.Completed));
    context.answer("teamrun.messagePage", t => {
      const { afterSequence } = MessagePageParams.fromJson(t);
      return (Object.isNull(afterSequence) ? new MessagePage([SampleData.user("m1", "c1", 0, "Check the notes")], false, true, 6)
        : afterSequence === 0 ? new MessagePage(others, true, true, 6) : new MessagePage([reply], true, false, 6)).toJson();
    });

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", before: 1, limit: 20 });

    Assert.areEqual(`#0 User (${shown}): Check the notes`, MessagesCommandTests.untimed(result.text));
    const asked = context.payloadsOf("teamrun.messagePage").map(t => MessagePageParams.fromJson(t));
    Assert.areEqual("null:20,0:50,4:46", asked.map(t => `${t.afterSequence}:${t.limit}`).join());
  }

  @TestMethod
  public async leavesOutTheReplyThatWaitedForAnUrgentMessageAndListsAnEarlierMessageInstead(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const sample = SampleData.reply("m4", "c1", 3, MessageStatus.Completed);
    const read = new Message(sample.id, sample.chatId, 3, sample.author, "m3", sample.status,
      [new MessageDetail(0, DetailKind.Note, "The running reply read this message.", { readBy: "m2" }, SampleData.time)], sample.provenance, sample.createdAt, null, sample.endedAt);
    const messages = [SampleData.user("m1", "c1", 0, "Write the plan"), SampleData.reply("m2", "c1", 1, MessageStatus.Running), SampleData.user("m3", "c1", 2, "Stop"), read];
    context.answer("teamrun.messagePage", t => {
      const { beforeSequence, limit } = MessagePageParams.fromJson(t);
      const earlier = messages.filter(u => Object.isNull(beforeSequence) || u.sequence < beforeSequence);
      return new MessagePage(earlier.slice(-limit), earlier.length > limit, !Object.isNull(beforeSequence), 4).toJson();
    });

    const last = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 1 });
    const all = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual("#2 User (Completed): Stop", MessagesCommandTests.untimed(last.text));
    Assert.areEqual("#0 User (Completed): Write the plan\n#1 Provider (Running): \n#2 User (Completed): Stop", MessagesCommandTests.untimed(all.text));
    const page = MessagePage.fromJson(last.value);
    Assert.areEqual("m3 true false", `${page.messages.map(t => t.id).join()} ${page.hasEarlier} ${page.hasLater}`);
    Assert.areEqual("null:1,3:1,null:20", context.payloadsOf("teamrun.messagePage").map(t => MessagePageParams.fromJson(t)).map(t => `${t.beforeSequence}:${t.limit}`).join());
  }

  @TestMethod
  public async stopsReadingOnAfterFiftyMessages(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.messagePage", t => {
      const { afterSequence, limit } = MessagePageParams.fromJson(t);
      const first = Object.isNull(afterSequence) ? 0 : afterSequence + 1;
      const page = first === 0 ? [SampleData.user("m0", "c1", 0, "Check the notes")]
        : Array.from({ length: Math.min(20, limit) }, (_, u) => SampleData.reply(`m${first + u}`, "c1", first + u, MessageStatus.Completed));
      return new MessagePage(page, first > 0, true, 200).toJson();
    });

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", before: 1, limit: 20 });

    Assert.areEqual("#0 User (Completed): Check the notes", MessagesCommandTests.untimed(result.text));
    const asked = context.payloadsOf("teamrun.messagePage").map(t => MessagePageParams.fromJson(t));
    Assert.areEqual("null:20,0:50,20:30,40:10", asked.map(t => `${t.afterSequence}:${t.limit}`).join());
  }

  @TestMethod
  public async showsTheErrorAFailedReplyEndedWithAfterItsText(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const details = [SampleData.detail(0, DetailKind.Text, "Reading."), SampleData.detail(1, DetailKind.Command, "> ls"),
      SampleData.detail(2, DetailKind.Error, "The provider's turn failed: Prompt refused")];
    const page = new MessagePage([SampleData.reply("m1", "c1", 0, MessageStatus.Failed, details, SampleData.alice)], false, false, 1);
    context.answer("teamrun.messagePage", () => page.toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual("#0 Alice (Failed): Reading.\n\nThe provider's turn failed: Prompt refused", MessagesCommandTests.untimed(result.text));
  }

  @TestMethod
  public async notesHowMuchOfAClippedTextItShowsAndWhereToReadTheRest(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const clipped = new MessageDetail(0, DetailKind.Text, "Start", null, SampleData.time, null, [new ContentClip(ContentClip.pathOf(["text"]), 300_000)]);
    const page = new MessagePage([SampleData.reply("m1", "c1", 0, MessageStatus.Completed, [clipped], SampleData.alice)], false, false, 1);
    context.answer("teamrun.messagePage", () => page.toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual("#0 Alice (Completed): Start [showing the first 5 of 300,000 characters of detail 0; "
      + "read the rest with teamrun teamrun read-content m1 '$.\"text\"' --detail 0]",
      MessagesCommandTests.untimed(result.text));
  }

  @TestMethod
  public async namesEachCutOfAMessagesDetailsAndHowToReadIt(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const cut = new MessageDetail(1, DetailKind.Command, "ls", { cells: [0] }, SampleData.time, null, [], [new ContentClip(ContentClip.pathOf(["payload", "cells"]), 200_000)]);
    const page = new MessagePage([SampleData.reply("m1", "c1", 0, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Done"), cut], SampleData.alice),
      SampleData.reply("m2", "c1", 1, MessageStatus.Completed, [cut], SampleData.alice)], false, false, 2);
    context.answer("teamrun.messagePage", () => page.toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual(["#0 Alice (Completed): Done [detail 1 shows the first entries of the 200,000 at $.\"payload\".\"cells\"; "
      + "read them with teamrun teamrun read-cut m1 '$.\"payload\".\"cells\"' --detail 1]",
    "#1 Alice (Completed): [detail 1 shows the first entries of the 200,000 at $.\"payload\".\"cells\"; "
      + "read them with teamrun teamrun read-cut m2 '$.\"payload\".\"cells\"' --detail 1]"]
      .join("\n"), MessagesCommandTests.untimed(result.text));
    Assert.areEqual(JSON.stringify(page.toJson()), JSON.stringify(result.value));
  }

  @TestMethod
  @TestData("linux", "'$.\"payload\".\"it'\\''s\"'")
  @TestData("darwin", "'$.\"payload\".\"it'\\''s\"'")
  @TestData("win32", "'$.\"payload\".\"it''s\"'")
  public async namesEachClippedToolOutputAndTheCommandThatReadsItWholeQuotedForThePlatformsShell(platform: NodeJS.Platform, argument: string): Promise<void> {
    const context = await RecordingCliContext.activateAsync({}, String.empty, platform);
    const output = ContentClip.pathOf(["payload", "shellOutput"]);
    const quoted = ContentClip.pathOf(["payload", "it's"]);
    const clipped = new MessageDetail(3, DetailKind.Command, "> npm test", { shellOutput: "PASS" }, SampleData.time, null,
      [new ContentClip(output, 400_000), new ContentClip(quoted, 70_000)], [new ContentClip(ContentClip.pathOf(["payload", "cells"]), 200_000)]);
    const page = new MessagePage([SampleData.reply("m1", "c1", 0, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Ran it."), clipped],
      SampleData.alice)], false, false, 1);
    context.answer("teamrun.messagePage", () => page.toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual("#0 Alice (Completed): Ran it. "
      + "[detail 3 shows the start of the 400,000 characters at $.\"payload\".\"shellOutput\"; "
      + "read them with teamrun teamrun read-content m1 '$.\"payload\".\"shellOutput\"' --detail 3] "
      + "[detail 3 shows the start of the 70,000 characters at $.\"payload\".\"it's\"; "
      + `read them with teamrun teamrun read-content m1 ${argument} --detail 3] `
      + "[detail 3 shows the first entries of the 200,000 at $.\"payload\".\"cells\"; "
      + "read them with teamrun teamrun read-cut m1 '$.\"payload\".\"cells\"' --detail 3]",
    MessagesCommandTests.untimed(result.text));
    const command = `teamrun teamrun read-content m1 ${argument} --detail 3`;
    const words = platform === "win32" ? ShellWords.powerShell(command) : ShellWords.posix(command);
    Assert.areEqual(["teamrun", "teamrun", "read-content", "m1", quoted, "--detail", "3"].join("|"), words.join("|"));
  }

  @TestMethod
  public async namesAMessageATeammateSentFromAnotherChatByTheTeammateAndThatChat(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const sent = (id: string, sequence: number, sender: MessageSender): Message => new Message(id, "c1", sequence, MessageAuthor.User, null,
      MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Please review")], null, SampleData.time, null, SampleData.time, [], null, null, [], sender);
    const page = new MessagePage([
      SampleData.user("m1", "c1", 0, "Check the notes"),
      sent("m2", 1, new MessageSender("c2", "t1", "Alice")),
      sent("m3", 2, new MessageSender("c2", null, "Codex")),
      sent("m4", 3, new MessageSender("c9", "t1", "Alice")),
      sent("m5", 4, new MessageSender("c4", "t1", "Alice"))
    ], false, false, 5);
    const chats = new Map<string | null, readonly Chat[]>([["p1", [SampleData.release]], ["p2", [SampleData.notes]], [null, [SampleData.scratch]]]);
    context.answer("teamrun.messagePage", () => page.toJson())
      .answer("teamrun.projectList", () => SampleData.listed.map(t => t.toJson()))
      .answer("teamrun.chatList", t => (chats.get(ChatListParams.fromJson(t).projectId) ?? []).map(u => u.toJson()));

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual([
      "#0 User (Completed): Check the notes",
      "#1 @Alice in chat \"Notes\" (c2) (Completed): Please review",
      "#2 the default teammate (Codex) in chat \"Notes\" (c2) (Completed): Please review",
      "#3 @Alice in a deleted chat (c9) (Completed): Please review",
      "#4 @Alice in chat \"Scratch\" (c4) (Completed): Please review"
    ].join("\n"), MessagesCommandTests.untimed(result.text));
  }

  @TestMethod
  public async refusesALimitOrSequenceThatIsNotAWholeNumberAsAUsageMistake(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();

    const limit = await Assert.throwsAsync(() => context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 2.5 }), UsageException);
    const before = await Assert.throwsAsync(() => context.runAsync("teamrun.listMessages", { chatId: "c1", before: 1.5, limit: 20 }), UsageException);

    Assert.areEqual("--limit takes a whole number.", limit.message);
    Assert.areEqual("--before takes a whole number.", before.message);
    Assert.areEqual(0, context.payloadsOf("teamrun.messagePage").length);
  }

  @TestMethod
  public async pagesBackFromTheGivenSequence(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.messagePage", () => new MessagePage([], false, true, 41).toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", before: 40, limit: 10 });

    Assert.areEqual("(none)", result.text);
    const params = MessagePageParams.fromJson(context.payloadsOf("teamrun.messagePage")[0]);
    Assert.areEqual("40 10", `${params.beforeSequence} ${params.limit}`);
  }

  @TestMethod
  public async showsEachMessageSentIntoAReplyWhereItCameInAndTheReplyGoingOnBelowIt(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const details = [MessagesCommandTests.step(0, DetailKind.Text, "Reading.", 1), MessagesCommandTests.step(1, DetailKind.Text, "Still reading.", 2),
      MessagesCommandTests.step(2, DetailKind.Command, "> ls", 5), MessagesCommandTests.step(3, DetailKind.Text, "Yes, I did.", 12),
      MessagesCommandTests.step(4, DetailKind.Text, "All done.", 20)];
    const page = new MessagePage([MessagesCommandTests.steer("m4", 3, "And the rest?", "m2", 10), MessagesCommandTests.replied(1, details, 30),
      SampleData.reply("m9", "c1", 4, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Bob's own.")]),
      MessagesCommandTests.steer("m3", 2, "Did you read it?", "m2", 4)].toSorted((a, b) => a.sequence - b.sequence), false, false, 5);
    context.answer("teamrun.messagePage", () => page.toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual([
      `#1 Provider (Completed), ${MessagesCommandTests.period(0, 4)}: Reading.\n\nStill reading.`,
      `#2 User (Completed, came in during #1), ${MessagesCommandTests.period(4)}: Did you read it?`,
      `#3 User (Completed, came in during #1), ${MessagesCommandTests.period(10)}: And the rest?`,
      `#1 Provider (continued), ${MessagesCommandTests.period(10, 30)}: Yes, I did.\n\nAll done.`,
      `#4 Provider (Completed), ${SampleData.shownTime}: Bob's own.`
    ].join("\n"), result.text);
    Assert.areEqual(JSON.stringify(page.toJson()), JSON.stringify(result.value));
  }

  @TestMethod
  public async showsAMessageSentIntoARunningReplyBeforeItsNextText(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const details = [MessagesCommandTests.step(0, DetailKind.Command, "> ls", 1), MessagesCommandTests.step(1, DetailKind.Text, "Yes.", 5)];
    context.answer("teamrun.messagePage", () => new MessagePage([MessagesCommandTests.replied(0, details, null),
      MessagesCommandTests.steer("m2", 1, "Did you read it?", "m1", 3)], false, false, 2).toJson());

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual([
      `#0 Provider (Running), ${MessagesCommandTests.period(0, 3)}: `,
      `#1 User (Completed, came in during #0), ${MessagesCommandTests.period(3)}: Did you read it?`,
      `#0 Provider (continued), ${MessagesCommandTests.period(3)}: Yes.`
    ].join("\n"), result.text);
  }

  @TestMethod
  public async neitherRepeatsNorLosesAPartWhenAPageEndsInsideAReply(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const details = [MessagesCommandTests.step(0, DetailKind.Text, "Reading.", 1), MessagesCommandTests.step(1, DetailKind.Text, "Yes.", 5)];
    const messages = [MessagesCommandTests.replied(0, details, 9), MessagesCommandTests.steer("m2", 1, "Did you read it?", "m1", 3)];
    context.answer("teamrun.messagePage", t => {
      const { beforeSequence, afterSequence } = MessagePageParams.fromJson(t);
      const isFirst = beforeSequence === 1;
      return new MessagePage(messages.slice(isFirst ? 0 : 1, isFirst ? 1 : 2), !isFirst && Object.isNull(afterSequence), isFirst, 2).toJson();
    });

    const last = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 1 });
    const first = await context.runAsync("teamrun.listMessages", { chatId: "c1", before: 1, limit: 1 });

    Assert.areEqual(`#1 User (Completed, came in during an earlier reply), ${MessagesCommandTests.period(3)}: Did you read it?`, last.text);
    Assert.areEqual([
      `#0 Provider (Completed), ${MessagesCommandTests.period(0, 3)}: Reading.`, "[#1 came in here, during this reply]",
      `#0 Provider (continued), ${MessagesCommandTests.period(3, 9)}: Yes.`
    ].join("\n"), first.text);
  }

  @TestMethod
  public async readsTheEarlierPartOfAReplyThatItsPageLeftOut(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    const clip = (length: number): ContentClip[] => [new ContentClip(ContentClip.pathOf(["payload", "output"]), length)];
    const last = [MessagesCommandTests.step(4, DetailKind.Command, "> test", 4), MessagesCommandTests.step(5, DetailKind.Text, "All good.", 5)];
    const reply = MessagesCommandTests.replied(1, last, 6).withDetails(last, true);
    const page = new MessagePage([reply, MessagesCommandTests.steer("m3", 2, "Also the notes", "m2", 3)], false, false, 2);
    const earlier = [reply.withDetails([MessagesCommandTests.step(1, DetailKind.Text, "I look.", 1),
      new MessageDetail(2, DetailKind.Command, "> ls", null, MessagesCommandTests.timeAt(2), null, clip(5_000)),
      new MessageDetail(3, DetailKind.Command, "> build", null, MessagesCommandTests.timeAt(2), null, clip(400_000))], true),
    reply.withDetails([MessagesCommandTests.step(0, DetailKind.Text, "First the names.", 0)])];
    context.answer("teamrun.messagePage", () => page.toJson()).answer("teamrun.messageDetailsPage", () => earlier.shift()?.toJson() ?? null);

    const result = await context.runAsync("teamrun.listMessages", { chatId: "c1", limit: 20 });

    Assert.areEqual([
      `#1 Provider (Completed), ${MessagesCommandTests.period(0, 3)}: First the names.\n\nI look. `
        + "[detail 3 shows the start of the 400,000 characters at $.\"payload\".\"output\"; "
        + "read them with teamrun teamrun read-content m2 '$.\"payload\".\"output\"' --detail 3]",
      `#2 User (Completed, came in during #1), ${MessagesCommandTests.period(3)}: Also the notes`,
      `#1 Provider (continued), ${MessagesCommandTests.period(3, 6)}: All good.`
    ].join("\n"), result.text);
    Assert.areEqual("4 true, 1 true", context.payloadsOf("teamrun.messageDetailsPage").map(t => MessageDetailsPageParams.fromJson(t))
      .map(t => `${t.beforeSequence} ${t.shortensSteps}`).join(", "));
    Assert.areEqual(JSON.stringify(page.toJson()), JSON.stringify(result.value));
  }

  private static untimed(text: string | null): string {
    return String(text).replaceAll(`, ${SampleData.shownTime}:`, ":");
  }

  private static timeAt(minute: number): string {
    return new Date(Date.parse(SampleData.time) + minute * 60_000).toISOString();
  }

  private static period(from: number, to: number = from): string {
    const [day, start] = SampleData.showTime(MessagesCommandTests.timeAt(from)).split(/(?<=\d{4}, )/u);
    const end = String(SampleData.showTime(MessagesCommandTests.timeAt(to)).split(/(?<=\d{4}, )/u)[1]);
    return from === to ? `${day}${start}` : `${day}${String(start).split(" ")[0]} – ${end}`;
  }

  private static step(sequence: number, kind: DetailKind, text: string, minute: number): MessageDetail {
    return new MessageDetail(sequence, kind, text, null, MessagesCommandTests.timeAt(minute));
  }

  private static replied(sequence: number, details: readonly MessageDetail[], end: number | null): Message {
    const sample = SampleData.reply(`m${sequence + 1}`, "c1", sequence, Object.isNull(end) ? MessageStatus.Running : MessageStatus.Completed);
    return new Message(sample.id, sample.chatId, sequence, sample.author, "m0", sample.status, details, sample.provenance, sample.createdAt, sample.startedAt,
      Object.isNull(end) ? null : MessagesCommandTests.timeAt(end));
  }

  private static steer(id: string, sequence: number, text: string, into: string, minute: number): Message {
    const time = MessagesCommandTests.timeAt(minute);
    return new Message(id, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, { steeredInto: into }, time)], null, time, null, time);
  }
}
