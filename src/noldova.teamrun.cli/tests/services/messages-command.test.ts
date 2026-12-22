/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { UsageException } from "@noldova/desktop.cli";
import { ContentClip, type Chat, ChatListParams, DetailKind, Message, MessageAuthor, MessageDetail, MessagePage, MessagePageParams, MessageSender, MessageStatus }
  from "@noldova/teamrun.protocol";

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

    Assert.areEqual("#0 User (Completed): Check the notes\n#1 Alice (Completed): Looked. All good.\n#2 Provider (Running): ", result.text);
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

    Assert.areEqual(`#0 User (${shown}): Check the notes\n#1 Provider (${status}): `, result.text);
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

    Assert.areEqual(`#0 User (${shown}): Check the notes`, result.text);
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

    Assert.areEqual(`#0 User (${shown}): Check the notes`, result.text);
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

    Assert.areEqual("#2 User (Completed): Stop", last.text);
    Assert.areEqual("#0 User (Completed): Write the plan\n#1 Provider (Running): \n#2 User (Completed): Stop", all.text);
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

    Assert.areEqual("#0 User (Completed): Check the notes", result.text);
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

    Assert.areEqual("#0 Alice (Failed): Reading. The provider's turn failed: Prompt refused", result.text);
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
      result.text);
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
      .join("\n"), result.text);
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
    result.text);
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
    ].join("\n"), result.text);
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
}
