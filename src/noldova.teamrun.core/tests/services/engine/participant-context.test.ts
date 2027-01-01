/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatSummary, Handover, ParticipantContext, Resources } from "@noldova/teamrun.core";
import {
  ChatRenameParams,
  DetailKind,
  Harness,
  MentionToken,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageSender,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings,
  Resources as ProtocolResources,
  type Teammate,
  TeammateCreateParams,
  TeammateIdParams,
  TeammateMention
} from "@noldova/teamrun.protocol";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { WorkInTurns } from "../../fixtures/work-in-turns.fixture.js";

@TestClass
export class ParticipantContextTests {
  private static readonly dividedText: string = ["@alice: Reading.", "Still reading.", "[Came in during this reply] User: Did you read it?",
    "[The same reply, after that message] Yes, I did.", "All done.", "[Came in during this reply] User: And the rest?"].join("\n\n");

  @TestMethod
  public async pagesTheTranscriptAndKeepsTheCurrentQuestionOutsideTheHistoryCap(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (let index = 0; index < 110; index++)
      await host.messages.insertAsync(ParticipantContextTests.user(chat.id, index, `message ${index}`));
    const sent = ParticipantContextTests.user(chat.id, 110, "current question");
    await host.messages.insertAsync(sent);
    const reply = ParticipantContextTests.reply(chat.id, 111, sent.id);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const complete = await context.createAsync(reply, sent, null);
    Assert.isTrue(complete.includes("User: message 0"));
    Assert.isTrue(complete.includes("User: message 109"));
    Assert.isTrue(complete.endsWith("User: current question"));
    const large = ParticipantContextTests.user(chat.id, 112, "x".repeat(30_000));
    await host.messages.insertAsync(large);
    const current = ParticipantContextTests.user(chat.id, 113, "y".repeat(30_000));
    await host.messages.insertAsync(current);
    const bounded = await context.createAsync(ParticipantContextTests.reply(chat.id, 114, current.id), current, null);
    Assert.isTrue(bounded.includes(Resources.contextOmissionNote));
    Assert.isFalse(bounded.includes("message 109"));
    Assert.isTrue(bounded.endsWith("User: " + "y".repeat(30_000)));
    Assert.isTrue(bounded.length < 55_000);
  }

  @TestMethod
  public async readsALongChatInPagesAndGivesWayBetweenThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const text = "x".repeat(900_000);
    for (let index = 0; index < 6; index++)
      await host.messages.insertAsync(ParticipantContextTests.user(chat.id, index, `message ${index} ${text}`));
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    const turns = new WorkInTurns(host.context.database.connection);
    const transcript = await context.transcriptSinceCompactionAsync(ParticipantContextTests.reply(chat.id, 6, "u5"));
    turns.end();

    Assert.isTrue(transcript.length > 6 * text.length);
    Assert.isTrue([0, 1, 2, 3, 4, 5].every(t => transcript.includes(`message ${t} `)));
    Assert.isTrue(turns.mostCharacters < Resources.messageReadLength, `${turns.mostCharacters} characters read in one turn`);
  }

  @TestMethod
  public async omitsEmptyMessagesAndWholeOlderMessagesWhenTheBudgetIsConsumed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(ParticipantContextTests.user(chat.id, 0, "old"));
    const prefix = "User: ";
    await host.messages.insertAsync(ParticipantContextTests.user(chat.id, 1,
      "x".repeat(Resources.joinPreambleMaximumCharacters - prefix.length - Resources.transcriptSeparator.length)));
    await host.messages.insertAsync(ParticipantContextTests.user(chat.id, 2, ""));
    const sent = ParticipantContextTests.user(chat.id, 3, "now");
    await host.messages.insertAsync(sent);
    const context = await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(ParticipantContextTests.reply(chat.id, 4, sent.id), sent, null);
    Assert.isTrue(context.includes(Resources.contextOmissionNote));
    Assert.isFalse(context.includes("User: old"));
  }

  @TestMethod
  public async writesEachMentionTokenAsTheTeammatesCurrentFullName(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const chatGpt = await host.teammates.createAsync(new TeammateCreateParams("Chat GPT", null, provider.id, Harness.Provider, null, null));
    const gone = await host.teammates.createAsync(new TeammateCreateParams("Gone Away", null, provider.id, Harness.Provider, null, null));
    await host.teammates.deleteAsync(new TeammateIdParams(gone.id));
    const text = `${MentionToken.format(chatGpt.id, "Chat")}, ${MentionToken.format(gone.id, "Gone")} and ${MentionToken.format("missing", "Someone")}: `
      + `look at \`${MentionToken.format(chatGpt.id, "Chat")}\``;
    const sent = new Message("u0", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, null, "t")],
      null, "t", null, "t", [], null, null, [new TeammateMention(chatGpt.id, "Old Name"), new TeammateMention(gone.id, "Gone Away")]);
    await host.messages.insertAsync(sent);
    const reply = new Message("r1", chat.id, 1, MessageAuthor.Provider, sent.id, MessageStatus.Pending, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", null, null);
    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(reply, sent, null);

    Assert.isTrue(prompt.endsWith(`User: @Chat GPT, @Gone Away and @Someone: look at \`${MentionToken.format(chatGpt.id, "Chat")}\``), prompt);
  }

  @TestMethod
  public async namesTheChatAMessageFromAnotherChatCameFromByItsCurrentTitleAndId(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(undefined, "Release plan");
    const sent = ParticipantContextTests.user(chat.id, 0, "What changed?", new MessageSender(other.id, "bob", "Bob"));
    await host.messages.insertAsync(sent);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    Assert.isTrue((await context.createAsync(ParticipantContextTests.reply(chat.id, 1, sent.id), sent, null))
      .endsWith(`From @Bob in chat "Release plan" (${other.id}): What changed?`));
    await host.chats.renameAsync(new ChatRenameParams(other.id, "Ship it"));
    Assert.isTrue((await context.createAsync(ParticipantContextTests.reply(chat.id, 1, sent.id), sent, null))
      .endsWith(`From @Bob in chat "Ship it" (${other.id}): What changed?`));
  }

  @TestMethod
  public async namesTheTeammateAndChatAMessageFromAChatThatIsGoneCameFromByTheChatsId(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sender = new MessageSender("c2", "bob", "Bob");
    const sent = ParticipantContextTests.user(chat.id, 0, "What changed?", sender);
    await host.messages.insertAsync(sent);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    Assert.isTrue((await context.createAsync(ParticipantContextTests.reply(chat.id, 1, sent.id), sent, null)).endsWith("From @Bob in chat c2: What changed?"));
    const next = ParticipantContextTests.user(chat.id, 2, "And now?", sender);
    await host.messages.insertAsync(next);
    const preamble = await context.createAsync(ParticipantContextTests.reply(chat.id, 3, next.id), next, null);
    Assert.isTrue(preamble.includes("From @Bob in chat c2: What changed?"));
    Assert.isTrue(preamble.endsWith("\n\nFrom @Bob in chat c2: And now?"));
  }

  @TestMethod
  public async closesAHandedOffTeammatesPromptWithTheHandingTeammateAndEachPartOfItsReplyAddressedToIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Bob", "Carol", "Dan");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const dan = Listed.at(team, 2);
    const asked = ParticipantContextTests.user(chat.id, 0, "@Bob fix the parser");
    await host.messages.insertAsync(asked);
    const token = MentionToken.format(dan.id, "Danny");
    const text = `The parser is fixed.\n\n@Carol, please review src/parser.ts.\nCheck its error paths with ${token} too.\n\n- @Dan update the docs.\n\n**@Carol** and @Dan, run the tests.`;
    const shown = text.replace(token, "@Dan");
    const handing = ParticipantContextTests.answer(chat.id, 1, asked.id, bob.id, "Bob", text);
    await host.messages.insertAsync(handing);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    Assert.areEqual([
      "You are @Carol, a teammate in this TeamRun chat. What was said before:",
      "User: @Bob fix the parser",
      `@Bob: ${shown}`,
      "@Bob hands off to you:",
      "@Carol, please review src/parser.ts.\nCheck its error paths with @Dan too.\n\n**@Carol** and @Dan, run the tests."
    ].join("\n\n"), await context.createAsync(ParticipantContextTests.answer(chat.id, 2, handing.id, carol.id, "Carol"), handing, null));
    Assert.isTrue((await context.createAsync(ParticipantContextTests.answer(chat.id, 3, handing.id, dan.id, "Dan"), handing, null))
      .endsWith(`@Bob: ${shown}\n\n@Bob hands off to you:\n\n- @Dan update the docs.\n\n**@Carol** and @Dan, run the tests.`));
  }

  @TestMethod
  public async quotesTheWholeHandingReplyWhenNoLineOfItAddressesTheTeammateAnyMoreAndLeavesItOutOfTheTranscript(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Bob", "Carol");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const asked = ParticipantContextTests.user(chat.id, 0, "@Bob look at it");
    await host.messages.insertAsync(asked);
    const handing = ParticipantContextTests.answer(chat.id, 1, asked.id, bob.id, "Bob", "@Carl please check it.");
    await host.messages.insertAsync(handing);

    Assert.areEqual([
      "You are @Carol, a teammate in this TeamRun chat. What was said before:",
      "User: @Bob look at it",
      "@Bob hands off to you:",
      "@Carl please check it."
    ].join("\n\n"), await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createAsync(ParticipantContextTests.answer(chat.id, 2, handing.id, carol.id, "Carol"), handing, null));
  }

  @TestMethod
  public async closesAResumedTeammatesPromptWithTheHandOffAloneWhenItQuotesTheOnlyNewMessageWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Bob", "Carol");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const asked = ParticipantContextTests.user(chat.id, 0, "@Carol look");
    await host.messages.insertAsync(asked);
    const looked = ParticipantContextTests.answer(chat.id, 1, asked.id, carol.id, "Carol", "Looked.");
    const provenance = looked.provenance;
    Assert.isNotNull(provenance);
    await host.messages.insertAsync(looked.withProvenance(new Provenance(null, provenance.requested, provenance.observed, "s1", false)));
    const handing = ParticipantContextTests.answer(chat.id, 2, asked.id, bob.id, "Bob", "@Carol check it again.");
    await host.messages.insertAsync(handing);

    Assert.areEqual("@Bob hands off to you:\n\n@Carol check it again.", await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createAsync(ParticipantContextTests.answer(chat.id, 3, handing.id, carol.id, "Carol"), handing, "s1"));
  }

  @TestMethod
  public async givesAnotherTeammateAReplysPlanTextWhereItHappenedButNotItsChecklist(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Alice", "Carol");
    const alice = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const asked = ParticipantContextTests.user(chat.id, 0, "Plan the cache move");
    await host.messages.insertAsync(asked);
    const planned = ParticipantContextTests.answer(chat.id, 1, asked.id, alice.id, "Alice", "Here it is.");
    await host.messages.insertAsync(planned.withDetails([...planned.details,
      new MessageDetail(1, DetailKind.Plan, "Plan, 0 of 1 done", { steps: [{ text: "Read the cache", status: "Pending", activeText: null }], explanation: null }, "t"),
      new MessageDetail(2, DetailKind.Plan, "# Move the cache", { steps: [], explanation: null, text: "# Move the cache\n1. Read it" }, "t"),
      new MessageDetail(3, DetailKind.Text, "Shall I go on?", null, "t")]));
    const next = ParticipantContextTests.user(chat.id, 2, "@Carol review it");
    await host.messages.insertAsync(next);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createAsync(ParticipantContextTests.answer(chat.id, 3, next.id, carol.id, "Carol"), next, null);
    Assert.isTrue(prompt.includes("Here it is.\n\n# Move the cache\n1. Read it\n\nShall I go on?"));
    Assert.isFalse(prompt.includes("Read the cache"));
  }

  @TestMethod
  public async namesTheReaderAsYouAmongAMessagesRecipientsAndNoOneWhenItAloneAnsweredIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(undefined, "Release plan");
    const team = await ParticipantContextTests.teamAsync(host, "Alice", "Carol");
    const alice = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const bob = new MessageSender(other.id, "bob", "Bob");
    const both = ParticipantContextTests.user(chat.id, 0, "What changed?", bob);
    await host.messages.insertAsync(both);
    await host.messages.insertAsync(ParticipantContextTests.answer(chat.id, 1, both.id, carol.id, "Carol", "The login fix."));
    await host.messages.insertAsync(ParticipantContextTests.answer(chat.id, 2, both.id, alice.id, "Alice", "And the docs."));
    const alone = ParticipantContextTests.user(chat.id, 3, "Is it released?", bob);
    await host.messages.insertAsync(alone);
    await host.messages.insertAsync(ParticipantContextTests.answer(chat.id, 4, alone.id, carol.id, "Carol", "Not yet."));
    const asked = ParticipantContextTests.user(chat.id, 5, "@Carol sum it up");
    await host.messages.insertAsync(asked);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createAsync(ParticipantContextTests.answer(chat.id, 6, asked.id, carol.id, "Carol"), asked, null);
    Assert.isTrue(prompt.includes(`\n\nFrom @Bob in chat "Release plan" (${other.id}) to you and @Alice: What changed?\n\n`));
    Assert.isTrue(prompt.includes(`\n\nFrom @Bob in chat "Release plan" (${other.id}): Is it released?\n\n`));
  }

  @TestMethod
  public async namesTheTeammatesAnEarlierMessageFromAnotherChatWasSentToButNotThoseOfTheMessageItAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(undefined, "Release plan");
    const team = await ParticipantContextTests.teamAsync(host, "Alice", "Carol");
    const alice = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const sent = ParticipantContextTests.user(chat.id, 0, "What changed?", new MessageSender(other.id, "bob", "Bob"));
    await host.messages.insertAsync(sent);
    await host.messages.insertAsync(ParticipantContextTests.answer(chat.id, 1, sent.id, alice.id, "Alice", "The login fix."));
    await host.messages.insertAsync(ParticipantContextTests.answer(chat.id, 2, sent.id, null, null, "And the docs."));
    const question = ParticipantContextTests.user(chat.id, 3, "Anything else?", new MessageSender(other.id, null, "Codex"));
    await host.messages.insertAsync(question);
    await host.messages.insertAsync(ParticipantContextTests.answer(chat.id, 4, question.id, alice.id, "Alice"));
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    const prompt = await context.createAsync(ParticipantContextTests.answer(chat.id, 5, question.id, carol.id, "Carol"), question, null);
    Assert.isTrue(prompt.includes(`From @Bob in chat "Release plan" (${other.id}) to @Alice and the default teammate: What changed?`));
    Assert.isTrue(prompt.endsWith(`\n\nFrom the default teammate (Codex) in chat "Release plan" (${other.id}): Anything else?`));
  }

  @TestMethod
  public async handsOverToTheByteWithTheOpeningAndEachHandOffsCloseAndQuotesAHandOffOnlyInItsClose(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Bob", "Dan", "Carol");
    const bob = Listed.at(team, 0);
    const dan = Listed.at(team, 1);
    const carol = Listed.at(team, 2);
    const asked = ParticipantContextTests.user(chat.id, 0, `@Bob @Dan start ${"s".repeat(200)}`);
    await host.messages.insertAsync(asked);
    const bobs = ParticipantContextTests.answer(chat.id, 1, asked.id, bob.id, "Bob", "@Carol check A.");
    const dans = ParticipantContextTests.answer(chat.id, 2, asked.id, dan.id, "Dan", "@Carol check B.");
    await host.messages.insertAsync(bobs);
    await host.messages.insertAsync(dans);
    const reply = ParticipantContextTests.answer(chat.id, 3, bobs.id, carol.id, "Carol");
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const instructions = "Review carefully";
    const handover = await context.createHandoverAsync(reply, bobs, null, [dans], null, instructions);
    const whole = handover?.text ?? String.empty;
    const window = Resources.handoverProviderRoomTokens
      + Math.ceil((Handover.bytesOf(instructions) + Handover.bytesOf(whole)) / Resources.handoverBytesPerToken);

    const fitting = await context.createHandoverAsync(reply, bobs, null, [dans], window, instructions);
    const cut = await context.createHandoverAsync(reply, bobs, null, [dans], window - 1, instructions);
    const short = cut?.text ?? String.empty;

    Assert.areEqual(whole, fitting?.text);
    Assert.areEqual(["Message 0 whole", false, "Left out: message 0", true].join("|"),
      [handover?.carried[0], handover?.leftOut, cut?.carried[0], cut?.leftOut].join("|"));
    Assert.areEqual(1, whole.split("check B.").length - 1);
    Assert.isTrue(whole.includes("s".repeat(200)));
    Assert.isFalse(short.includes("s".repeat(200)));
    Assert.isTrue(short.includes(Resources.formatHandoverLeftOut(["0"], chat.id)));
  }

  @TestMethod
  public async saysWhatAHandoverCarriedByItsFirstAuthorTheMessagesKeptWholeWithTheirToolCallsAndCutResultsThoseLeftOutAndTheMessageItAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Bob", "Carol");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const opening = ParticipantContextTests.user(chat.id, 0, "Build the upload client", new MessageSender(chat.id, null, "Ana"));
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const listed = new Message("r1", chat.id, 1, MessageAuthor.Provider, opening.id, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "Listing.", null, "t"),
      new MessageDetail(1, DetailKind.Command, `> ls\n${"x".repeat(Resources.handoverResultBytes * 2)}`, { tool: "Bash" }, "t")], provenance, "t", "t", "t", [],
      bob.id, "Bob");
    const later = ParticipantContextTests.user(chat.id, 2, "Then add retries");
    const sent = ParticipantContextTests.user(chat.id, 3, "Go on");
    for (const message of [opening, listed, later, sent])
      await host.messages.insertAsync(message);
    const reply = ParticipantContextTests.answer(chat.id, 4, sent.id, carol.id, "Carol");
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const whole = await context.createHandoverAsync(reply, sent, null, [], null, null);
    const window = Resources.handoverProviderRoomTokens + Math.ceil(Handover.bytesOf(whole?.text ?? String.empty) / Resources.handoverBytesPerToken);

    const shortened = await context.createHandoverAsync(reply, sent, null, [], window - 100, null);
    const short = await context.createHandoverAsync(reply, sent, null, [], window - 650, null);

    Assert.areEqual(["Ana's first message, the original request", "Message 2 whole", "Message 1, with tool calls shortened to what was run and how it ended",
      "The message this answers"].join("|"), shortened?.carried.join("|"));
    Assert.isTrue(shortened?.leftOut === true && shortened.text.includes(`${Resources.ellipsis}${"x".repeat(Resources.handoverEndingBytes)}`));
    Assert.areEqual(["Messages 0 to 2 whole, with tool calls as one line each; the result of 1 cut to its start and end", "The message this answers"].join("|"),
      whole?.carried.join("|"));
    Assert.areEqual(["Ana's first message, the original request", "Message 2 whole", "Left out: message 1", "The message this answers"].join("|"),
      short?.carried.join("|"));
    Assert.areEqual("false,true", [whole?.leftOut, short?.leftOut].join(","));
  }

  @TestMethod
  public async saysAHandoverCarriedTheCompactionSummaryByItsAuthorAndTheMessagesItCoversAndLeftNoneOfThemOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Carol");
    const carol = Listed.at(team, 0);
    const opening = ParticipantContextTests.user(chat.id, 0, "Build the upload client", new MessageSender(chat.id, null, "Ana"));
    const compacted = new Message("n4", chat.id, 4, MessageAuthor.Provider, opening.id, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Carol works.", null, "t"), new MessageDetail(1, DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t", [],
      carol.id, "Carol");
    const sent = ParticipantContextTests.user(chat.id, 6, "Go on");
    for (const message of [opening, ...[1, 2, 3].map(t => ParticipantContextTests.user(chat.id, t, `Step ${t}`)), compacted,
      ParticipantContextTests.user(chat.id, 5, "Then add retries"), sent])
      await host.messages.insertAsync(message);
    const reply = ParticipantContextTests.answer(chat.id, 7, sent.id, carol.id, "Carol");
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    const handover = await context.createHandoverAsync(reply, sent, null, [], null, null, new ChatSummary("The work so far.", "Claude", true));

    Assert.isTrue(await context.compactedAsync(reply, null));
    Assert.areEqual(["Ana's first message, the original request", "Claude's last compaction summary, covering messages 1 to 3", "Messages 4 to 5 whole",
      "The message this answers"].join("|"), handover?.carried.join("|"));
    Assert.isFalse(handover?.leftOut ?? true);
    Assert.isTrue((handover?.text ?? String.empty).includes(Resources.formatHandoverLeftOut([Resources.formatHandoverRange(1, 3)], chat.id)));
    Assert.isTrue((handover?.text ?? String.empty).includes("The work so far."));
    Assert.isFalse((handover?.text ?? String.empty).includes("Step 2"));
  }

  @TestMethod
  public async takesNoSummaryWithoutACompactionNoteOfTheSessionTeammatesOwnNotASubAgents(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Bob", "Carol");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const asked = ParticipantContextTests.user(chat.id, 0, "@Bob @Carol start");
    const note = (sequence: number, teammateId: string | null, name: string, payload: JsonValue): Message =>
      new Message(`n${sequence}`, chat.id, sequence, MessageAuthor.Provider, asked.id, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, `${name} works.`, null, "t"), new MessageDetail(1, DetailKind.Note, "Context compacted", payload, "t")],
        new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t", [], teammateId, name);
    await host.messages.insertAsync(asked);
    await host.messages.insertAsync(note(1, bob.id, "Bob", { [Resources.compactionField]: true }));
    await host.messages.insertAsync(note(2, carol.id, "Carol", { [Resources.compactionField]: false }));
    await host.messages.insertAsync(note(3, carol.id, "Carol", null));
    await host.messages.insertAsync(new Message("n4", chat.id, 4, MessageAuthor.Provider, asked.id, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.SubAgent, "Explorer", null, "t"), new MessageDetail(1, DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "t", 0)],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t", [],
      carol.id, "Carol"));
    const sent = ParticipantContextTests.user(chat.id, 5, "@Carol go on");
    await host.messages.insertAsync(sent);
    const reply = ParticipantContextTests.answer(chat.id, 6, sent.id, carol.id, "Carol");
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    const summarized = (await context.createHandoverAsync(reply, sent, null, [], null, null, new ChatSummary("The work so far.", "Bob", true)))?.text;
    Assert.isFalse(await context.compactedAsync(reply, null));

    Assert.areEqual((await context.createHandoverAsync(reply, sent, null, [], null, null))?.text, summarized);
    Assert.isFalse((summarized ?? String.empty).includes("The work so far."));
  }

  @TestMethod
  public async asksForTeamRunsOwnSummaryOfTheChatBeforeTheTeammatesLastCompactionAndOnlyWhenItFits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const team = await ParticipantContextTests.teamAsync(host, "Bob", "Carol");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const asked = ParticipantContextTests.user(chat.id, 0, "@Bob @Carol start");
    await host.messages.insertAsync(asked);
    await host.messages.insertAsync(ParticipantContextTests.answer(chat.id, 1, asked.id, bob.id, "Bob", "Bob read the code."));
    await host.messages.insertAsync(new Message("n2", chat.id, 2, MessageAuthor.Provider, asked.id, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Carol wrote the plan.", null, "t"), new MessageDetail(1, DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t", [],
      carol.id, "Carol"));
    await host.messages.insertAsync(ParticipantContextTests.user(chat.id, 3, "later"));
    const sent = ParticipantContextTests.user(chat.id, 4, "@Carol go on");
    await host.messages.insertAsync(sent);
    const reply = ParticipantContextTests.answer(chat.id, 5, sent.id, carol.id, "Carol");
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    const summary = await context.createSummaryPromptAsync(reply, sent, null, null);
    Assert.isNotNull(summary);
    const prompt = summary.text;

    Assert.areEqual(1, summary.through);
    Assert.isTrue(prompt.startsWith(Resources.formatOwnSummaryPrompt(String.empty)) && prompt.includes("start") && prompt.includes("Bob read the code."));
    Assert.isFalse(prompt.includes("Carol wrote the plan.") || prompt.includes("later") || prompt.includes("go on"));
    Assert.isNull(await context.createSummaryPromptAsync(reply, sent, null, 1));
    Assert.isNull(await context.createSummaryPromptAsync(ParticipantContextTests.answer(chat.id, 5, sent.id, bob.id, "Bob"), sent, null, null));
  }

  @TestMethod
  public async leavesAMessageThatStillWaitsForTheTeammateOutOfAHandoverAndKeepsOneThatWaitsForAnother(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 5, "Mine first");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Build it"), ParticipantContextTests.user(chat.id, 1, "For Alice later"),
      ParticipantContextTests.reply(chat.id, 2, "u1"), ParticipantContextTests.user(chat.id, 3, "For Bob later"),
      ParticipantContextTests.turn(chat.id, 4, "u3", MessageStatus.Pending, null, "bob"), sent])
      await host.messages.insertAsync(message);

    const handover = await new ParticipantContext(host.messages, host.teammates, host.chats).createHandoverAsync(ParticipantContextTests.reply(chat.id, 6, sent.id), sent,
      null, [], null, null);

    Assert.areEqual("true,false,true,true", ["Build it", "For Alice later", "For Bob later", "Mine first"].map(t => handover?.text.includes(t)).join());
  }

  @TestMethod
  public async givesAResumedSessionEachEarlierMessageWhoseReplyItNeverRanOnceAndLeavesOutOneThatStillWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 13, "Go on");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Stopped before its turn"), ParticipantContextTests.turn(chat.id, 1, "u0", MessageStatus.Cancelled, null),
      ParticipantContextTests.turn(chat.id, 2, "u0", MessageStatus.Cancelled, null), ParticipantContextTests.turn(chat.id, 3, "gone", MessageStatus.Cancelled, null),
      ParticipantContextTests.turn(chat.id, 4, null, MessageStatus.Cancelled, null),
      ParticipantContextTests.user(chat.id, 5, "Read by the session"),
      ParticipantContextTests.turn(chat.id, 6, "u5", MessageStatus.Completed, "s1", "alice", "Written by the session"),
      ParticipantContextTests.user(chat.id, 7, "Read by another session"),
      ParticipantContextTests.turn(chat.id, 8, "u7", MessageStatus.Completed, "s2", "alice", "Written by another session"),
      ParticipantContextTests.user(chat.id, 9, "Still waits"), ParticipantContextTests.reply(chat.id, 10, "u9"),
      ParticipantContextTests.user(chat.id, 11, "Went first"), ParticipantContextTests.turn(chat.id, 12, "u11", MessageStatus.Completed, "s1"), sent])
      await host.messages.insertAsync(message);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(ParticipantContextTests.reply(chat.id, 14, sent.id), sent, "s1");

    Assert.areEqual("1,0,0,1,1,0,0,1", ["Stopped before its turn", "Read by the session", "Written by the session", "Read by another session",
      "Written by another session", "Still waits", "Went first", "Go on"]
      .map(t => prompt.split(t).length - 1).join(), prompt);
    Assert.isTrue(prompt.endsWith("User: Go on"), prompt);
  }

  @TestMethod
  public async leavesOutAMessageTheSessionReadWhileItRanThatAnOlderChatKeepsAboveThatReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 3, "Go on");
    const urgent = (id: string, sequence: number, text: string, into: string | null): Message => new Message(id, chat.id, sequence, MessageAuthor.User, null,
      MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, Object.isNull(into) ? null : { steeredInto: into }, "t")], null, "t2", null, "t2");
    for (const message of [urgent("s0", 0, "Read while it ran", "r2"), urgent("s1", 1, "Never read", null),
      ParticipantContextTests.turn(chat.id, 2, "u9", MessageStatus.Completed, "s1"), sent])
      await host.messages.insertAsync(message);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(ParticipantContextTests.reply(chat.id, 4, sent.id), sent, "s1");

    Assert.areEqual("0,1,1", ["Read while it ran", "Never read", "Go on"].map(t => prompt.split(t).length - 1).join(), prompt);
  }

  @TestMethod
  public async givesAResumedSessionAStoppedMessageAndAnotherTeammatesLateAnswerBehindMoreWaitingRepliesThanAPage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const waiting = Array.from({ length: Resources.contextPageSize + 1 }, (_, index) => 6 + 2 * index);
    const last = 6 + 2 * waiting.length;
    const sent = ParticipantContextTests.user(chat.id, last + 2, "Go on");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Stopped before its turn"), ParticipantContextTests.turn(chat.id, 1, "u0", MessageStatus.Cancelled, null),
      ParticipantContextTests.answer(chat.id, 2, null, "bob", "Bob", "Handed over earlier"), ParticipantContextTests.turn(chat.id, 3, "r2", MessageStatus.Cancelled, null),
      ParticipantContextTests.user(chat.id, 4, "For Bob"), ParticipantContextTests.turn(chat.id, 5, "u4", MessageStatus.Completed, "b1", "bob", "Bob was late"),
      ...waiting.flatMap(t => [ParticipantContextTests.user(chat.id, t, "Still waits"), ParticipantContextTests.reply(chat.id, t + 1, `u${t}`)]),
      ParticipantContextTests.user(chat.id, last, "Went first"), ParticipantContextTests.turn(chat.id, last + 1, `u${last}`, MessageStatus.Completed, "s1"), sent])
      await host.messages.insertAsync(message);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(ParticipantContextTests.reply(chat.id, last + 3, sent.id), sent, "s1");

    Assert.areEqual("1,0,1,0,0,1", ["Stopped before its turn", "Handed over earlier", "Bob was late", "Still waits", "Went first", "Go on"]
      .map(t => prompt.split(t).length - 1).join(), prompt);
  }

  @TestMethod
  public async leavesAMessageSteeredIntoAReplyOutOfTheNextTurnWhenAnotherReplyWaitedInBetween(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const next = ParticipantContextTests.user(chat.id, 5, "next question");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "long work"), ParticipantContextTests.turn(chat.id, 1, "u0", MessageStatus.Completed, "s1"),
      ParticipantContextTests.user(chat.id, 2, "waited", new MessageSender("c2", "bob", "Bob")),
      ParticipantContextTests.turn(chat.id, 3, "u2", MessageStatus.Completed, "s1"), ParticipantContextTests.steer(chat.id, 4, "steered question", "r1"), next])
      await host.messages.insertAsync(message);
    const reply = ParticipantContextTests.turn(chat.id, 6, next.id, MessageStatus.Pending, null);

    Assert.areEqual(Resources.formatParticipantContext("alice", false, "User: next question"),
      await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(reply, next, "s1"));
  }

  @TestMethod
  @TestData("alice", "s1", "")
  @TestData("alice", null, "first steer,second steer,third steer")
  @TestData("alice", "s2", "first steer,second steer,third steer")
  @TestData("bob", "s1", "first steer,second steer,third steer")
  public async givesEachSteeredMessageBehindTwoWaitingRepliesOnlyToASessionThatHasntTakenIt(teammateId: string, session: string | null,
    given: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const next = ParticipantContextTests.user(chat.id, 10, "next question");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "long work"), ParticipantContextTests.turn(chat.id, 1, "u0", MessageStatus.Completed, "s1"),
      ParticipantContextTests.user(chat.id, 2, "waited first"), ParticipantContextTests.user(chat.id, 3, "waited second"),
      ParticipantContextTests.turn(chat.id, 4, "u2", MessageStatus.Completed, "s1"),
      ParticipantContextTests.turn(chat.id, 5, "u3", MessageStatus.Completed, "s1"),
      ParticipantContextTests.steer(chat.id, 6, "first steer", "r1"), ParticipantContextTests.steer(chat.id, 7, "second steer", "r1"),
      ParticipantContextTests.steer(chat.id, 8, "third steer", "r4"),
      ParticipantContextTests.steer(chat.id, 9, "steer into a reply that is gone", "r99"), next])
      await host.messages.insertAsync(message);
    const reply = ParticipantContextTests.turn(chat.id, 11, next.id, MessageStatus.Pending, null, teammateId);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(reply, next, session);

    Assert.areEqual(given, ["first steer", "second steer", "third steer"].filter(t => prompt.includes(t)).join());
    Assert.isTrue(prompt.includes("steer into a reply that is gone"));
    Assert.isTrue(prompt.endsWith("User: next question"));
  }

  @TestMethod
  public async keepsAnotherTeammatesAnswerThatHandsWorkToTheTeammateWhileThatTurnStillWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 5, "Keep it short");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Hello"), ParticipantContextTests.turn(chat.id, 1, "u0", MessageStatus.Completed, "s1"),
      ParticipantContextTests.user(chat.id, 2, "Draft it"), ParticipantContextTests.turn(chat.id, 3, "u2", MessageStatus.Completed, "b1", "bob", "The whole draft"),
      ParticipantContextTests.turn(chat.id, 4, "r3", MessageStatus.Pending, null), sent])
      await host.messages.insertAsync(message);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const reply = ParticipantContextTests.reply(chat.id, 6, sent.id);

    for (const prompt of [await context.createAsync(reply, sent, "s1"), await context.createAsync(reply, sent, null),
      (await context.createHandoverAsync(reply, sent, null, [], null, null))?.text])
      Assert.areEqual(1, (prompt?.split("The whole draft").length ?? 0) - 1, prompt);
  }

  @TestMethod
  public async leavesAMessageThatStillWaitsForTheTeammateOutOfItsCompactionsAndKeepsOneThatWaitsForAnother(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Build it"), ParticipantContextTests.user(chat.id, 1, "For Alice later"),
      ParticipantContextTests.reply(chat.id, 2, "u1"), ParticipantContextTests.user(chat.id, 3, "For Bob later"),
      ParticipantContextTests.turn(chat.id, 4, "u3", MessageStatus.Pending, null, "bob")])
      await host.messages.insertAsync(message);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const compacted = new Message("r5", chat.id, 5, MessageAuthor.Provider, "u0", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "Context compacted", { [Resources.compactionField]: true }, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t", [], "alice", "Alice");
    const sent = ParticipantContextTests.user(chat.id, 6, "Go on");
    const ended = ParticipantContextTests.answer(chat.id, 5, "u0", "alice", "Alice", "Built");

    const prompts = [(await context.createCompactionPromptAsync(ended, null, 200_000))?.text, await context.transcriptSinceCompactionAsync(ended)];
    await host.messages.insertAsync(compacted);
    await host.messages.insertAsync(sent);
    prompts.push((await context.createSummaryPromptAsync(ParticipantContextTests.reply(chat.id, 7, sent.id), sent, null, null))?.text);

    for (const prompt of prompts)
      Assert.areEqual("true,false,true", ["Build it", "For Alice later", "For Bob later"].map(t => prompt?.includes(t)).join(), prompt);
  }

  @TestMethod
  @TestData("t1", "1,0,1,1")
  @TestData("t0", "1,1,1,1")
  public async givesAFreshSessionEachMessageItsOwnSummaryLeftOutOnceItsReplyEnded(askedAt: string, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 7, "Go on");
    const note = { source: "sessionCompacted", teammateId: "alice", [Resources.compactionField]: true, summary: "What happened so far", throughSequence: 5,
      [Resources.summaryAskedAtField]: askedAt };
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Stopped before its turn"), ParticipantContextTests.turn(chat.id, 1, "u0", MessageStatus.Cancelled, null),
      ParticipantContextTests.user(chat.id, 2, "Started meanwhile"), ParticipantContextTests.turn(chat.id, 3, "u2", MessageStatus.Completed, "s1"),
      ParticipantContextTests.user(chat.id, 4, "Compact"), ParticipantContextTests.answer(chat.id, 5, "u4", "alice", "Alice", "Done"),
      new Message("n6", chat.id, 6, MessageAuthor.TeamRun, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Note, "Context compacted", note, "t")], null,
        "t", null, "t", []), sent])
      await host.messages.insertAsync(message);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats).createAsync(ParticipantContextTests.reply(chat.id, 8, sent.id), sent, null);

    Assert.areEqual(expected, ["Stopped before its turn", "Started meanwhile", "What happened so far", "Go on"].map(t => prompt.split(t).length - 1).join(), prompt);
  }

  @TestMethod
  public async showsAnotherTeammateEachMessageSentIntoAReplyWhereItCameIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 5, "Go on");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Long work"),
      ParticipantContextTests.divided(chat.id, 1, ["Reading.", "Still reading.", "Yes, I did.", "All done."], MessageStatus.Completed),
      ParticipantContextTests.steerAt(chat.id, 2, "Did you read it?", "r1", 1), ParticipantContextTests.user(chat.id, 3, "In between"),
      ParticipantContextTests.steerAt(chat.id, 4, "And the rest?", "r1", 9), sent])
      await host.messages.insertAsync(message);

    const prompt = await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createAsync(ParticipantContextTests.turn(chat.id, 6, sent.id, MessageStatus.Pending, null, "bob"), sent, null);

    Assert.areEqual(Resources.formatParticipantContext("bob", true, ["User: Long work", ParticipantContextTests.dividedText, "User: In between", "User: Go on"]
      .join("\n\n")), prompt);
  }

  @TestMethod
  public async handsOverEachMessageSentIntoAReplyWhereItCameIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 4, "Go on");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Long work"),
      ParticipantContextTests.divided(chat.id, 1, ["Reading.", "Still reading.", "Yes, I did.", "All done."], MessageStatus.Completed),
      ParticipantContextTests.steerAt(chat.id, 2, "Did you read it?", "r1", 1), ParticipantContextTests.steerAt(chat.id, 3, "And the rest?", "r1", 9), sent])
      await host.messages.insertAsync(message);

    const handover = await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createHandoverAsync(ParticipantContextTests.reply(chat.id, 5, sent.id), sent, null, [], null, null);

    Assert.areEqual(Resources.formatParticipantContext("Alice", true, ["User: Long work", ParticipantContextTests.dividedText, "User: Go on"].join("\n\n")),
      handover?.text);
  }

  @TestMethod
  public async handsOverTheMessagesSentIntoTheReplyThatStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 0, "Long work");
    const stopped = ParticipantContextTests.divided(chat.id, 1, ["Reading.", "Still reading.", "Yes, I did.", "All done."], MessageStatus.Failed);
    for (const message of [sent, stopped, ParticipantContextTests.steerAt(chat.id, 2, "Did you read it?", "r1", 1),
      ParticipantContextTests.steerAt(chat.id, 3, "And the rest?", "r1", 9), ParticipantContextTests.steerAt(chat.id, 4, "Into another", "r9", 9)])
      await host.messages.insertAsync(message);

    const handover = await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createHandoverAsync(ParticipantContextTests.reply(chat.id, 5, sent.id), sent, stopped, [], null, null);

    const written = Resources.formatSustainContinued(ParticipantContextTests.dividedText.slice("@alice: ".length));
    Assert.isTrue(handover?.text.endsWith(written) ?? false, handover?.text);
    Assert.isFalse(handover?.text.includes("Into another") ?? true);
  }

  @TestMethod
  public async keepsAMessageSentIntoAReplyThatHandedWorkOnOrThatASummaryCoversOnALineOfItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 5, "Go on");
    const handOff = ParticipantContextTests.divided(chat.id, 1, ["Reading.", "Over to you."], MessageStatus.Completed);
    const note = { [ProtocolResources.sourceField]: ProtocolResources.sessionCompactedSource, [ProtocolResources.teammateIdField]: "bob",
      [ProtocolResources.throughSequenceField]: 1, [Resources.compactionField]: true };
    const compacted = new MessageDetail(0, DetailKind.Note, "Context compacted", note, "t");
    for (const message of [ParticipantContextTests.user(chat.id, 0, "Long work"), handOff,
      ParticipantContextTests.steerAt(chat.id, 2, "Did you read it?", "r1", 1),
      new Message("n4", chat.id, 4, MessageAuthor.TeamRun, null, MessageStatus.Completed, [compacted], null, "t", null, "t", []), sent])
      await host.messages.insertAsync(message);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const reply = ParticipantContextTests.turn(chat.id, 6, sent.id, MessageStatus.Pending, null, "bob");

    const prompts = [await context.createAsync(reply, sent, null, null, [handOff]),
      (await context.createHandoverAsync(reply, sent, null, [handOff], null, null))?.text,
      (await context.createHandoverAsync(reply, sent, null, [], null, null, new ChatSummary("The work so far.", "Bob", true)))?.text];

    Assert.areEqual("true,true,true", prompts.map(t => t?.includes("\n\nUser: Did you read it?")).join(), prompts.join("\n---\n"));
    Assert.areEqual("false,false,false", prompts.map(t => t?.includes(Resources.steeredLabel)).join());
  }

  @TestMethod
  public async givesAHandOffOfSeveralTextsOnceAndInParagraphs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = Listed.at(await ParticipantContextTests.teamAsync(host, "Bob"), 0);
    const sent = ParticipantContextTests.user(chat.id, 0, "Long work");
    const handOff = ParticipantContextTests.divided(chat.id, 1, ["@Bob take the tests.", "Start with the short ones."], MessageStatus.Completed);
    for (const message of [sent, handOff])
      await host.messages.insertAsync(message);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const reply = ParticipantContextTests.turn(chat.id, 2, handOff.id, MessageStatus.Pending, null, bob.id);

    const prompts = [await context.createAsync(reply, handOff, null), (await context.createHandoverAsync(reply, handOff, null, [], null, null))?.text];

    for (const prompt of prompts) {
      Assert.isTrue(prompt?.endsWith(Resources.formatHandOff("alice", "@Bob take the tests.\n\nStart with the short ones.")) ?? false, prompt);
      Assert.areEqual(2, prompt?.split("Start with the short ones.").length);
    }
  }

  private static turn(chatId: string, sequence: number, inReplyTo: string | null, status: MessageStatus, session: string | null, teammateId: string = "alice",
    text: string | null = null): Message {
    const ran = !Object.isNull(session);
    return new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, inReplyTo, status,
      Object.isNull(text) ? [] : [new MessageDetail(0, DetailKind.Text, text, null, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), session, ran),
      "t", ran ? "t1" : null, status === MessageStatus.Pending ? null : "t2", [], teammateId, teammateId);
  }

  @TestMethod
  public async fitsAStoppedReplyIntoAnyWindowThatHoldsTheMessageItAnswersAndSaysHowToReadItWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const earlier = ParticipantContextTests.user(chat.id, 0, `Earlier ${"e".repeat(5_000)}`);
    const sent = ParticipantContextTests.user(chat.id, 1, `Build it ${"b".repeat(500)}`);
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const steps = Array.from({ length: 300 }, (_, index) => new MessageDetail(index + 1, DetailKind.Command,
      `run ${index}\n${"o".repeat(9_000)}\nexit ${index}`, { tool: "Bash" }, "t"));
    const stopped = new Message("r2", chat.id, 2, MessageAuthor.Provider, sent.id, MessageStatus.Failed,
      [new MessageDetail(0, DetailKind.Text, "I start with the parser.", null, "t"), ...steps], provenance, "t", "t", "t", [], "alice", "Alice");
    const steer = ParticipantContextTests.steer(chat.id, 3, "Mind the tabs", stopped.id);
    for (const message of [earlier, sent, stopped, steer])
      await host.messages.insertAsync(message);
    const reply = ParticipantContextTests.reply(chat.id, 4, sent.id);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const instructions = "Review carefully";
    const note = Resources.formatHandoverReplyCut(2, chat.id);
    const seen: string[] = [];

    for (const window of [17_000, 40_000, 200_000, 1_000_000, 4_000_000]) {
      const handover = await context.createHandoverAsync(reply, sent, stopped, [], window, instructions);
      const text = handover?.text ?? String.empty;
      Assert.isTrue(Handover.bytesOf(text) <= Handover.budgetOf(window, [instructions], []) && text.length > 0, `${window}: ${Handover.bytesOf(text)}`);
      Assert.isTrue(text.includes("b".repeat(500)) && text.includes("Mind the tabs"), `${window}`);
      seen.push([window, text.includes(note), handover?.leftOut, text.includes("I start with the parser."), text.includes("e".repeat(5_000)),
        text.includes("exit 299"), text.includes(`run 0\nexit 0`), text.includes(`run 299\n${"o".repeat(9_000)}\nexit 299`)].join(" "));
    }
    const none = await context.createHandoverAsync(reply, sent, stopped, [], Resources.handoverProviderRoomTokens + 100, instructions);

    Assert.areEqual(["17000 true true false false true false false", "40000 true true true true true true false", "200000 true true true true true true true",
      "1000000 true true true true true false true", "4000000 false false true true true false true"].join("|"), seen.join("|"));
    Assert.isNull(none);
  }

  @TestMethod
  public async fitsAStoppedReplyThatMessagesDivideIntoEveryRoomByItsExactSize(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const sent = ParticipantContextTests.user(chat.id, 0, "Build it");
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const steps = Array.from({ length: 600 }, (_, index) => new MessageDetail(index, DetailKind.Command, `run ${index}\nexit ${index}`, { tool: "Bash" },
      ParticipantContextTests.timeAt(index < 580 ? 0 : index < 590 ? 10 : 20)));
    const stopped = new Message("r1", chat.id, 1, MessageAuthor.Provider, sent.id, MessageStatus.Failed, steps, provenance, ParticipantContextTests.timeAt(0),
      ParticipantContextTests.timeAt(0), ParticipantContextTests.timeAt(30), [], "alice", "Alice");
    const steers = [ParticipantContextTests.steerAt(chat.id, 2, "Mind the tabs", stopped.id, 5),
      ParticipantContextTests.steerAt(chat.id, 3, "And the ends", stopped.id, 15)];
    for (const message of [sent, stopped, ...steers])
      await host.messages.insertAsync(message);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const reply = ParticipantContextTests.reply(chat.id, 4, sent.id);

    for (let most = 8_000; most < 8_040; most++) {
      const text = (await context.createHandoverAsync(reply, sent, stopped, [], null, null, null, most))?.text ?? String.empty;
      Assert.isTrue(text.length > 0 && Handover.bytesOf(text) <= most, `${most}: ${Handover.bytesOf(text)}`);
      Assert.areEqual("3 false true", `${text.split(Resources.replyGoesOnLabel).length} ${text.includes("exit 0\n")} ${text.includes("exit 599")}`);
    }
  }

  @TestMethod
  public async saysAboveAnEarlierReplyInItsShortFormThatItIsShortenedAndWhereItIsWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const asked = ParticipantContextTests.user(chat.id, 0, "Build it");
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const steps = Array.from({ length: 30 }, (_, index) => new MessageDetail(index, DetailKind.Command,
      `run ${index}\n${"o".repeat(1_500)}\nexit ${index}`, { tool: "Bash" }, "t"));
    const earlier = new Message("r1", chat.id, 1, MessageAuthor.Provider, asked.id, MessageStatus.Completed, steps, provenance,
      "t", "t", "t", [], "alice", "Alice");
    const sent = ParticipantContextTests.user(chat.id, 2, "Go on");
    for (const message of [asked, earlier, sent])
      await host.messages.insertAsync(message);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);
    const note = Resources.formatHandoverReplyCut(1, chat.id);

    const [whole, short] = await Promise.all([100_000, 20_000].map(async t =>
      (await context.createHandoverAsync(ParticipantContextTests.reply(chat.id, 3, sent.id), sent, null, [], null, null, null, t))?.text ?? String.empty));

    Assert.areEqual("false true", `${whole?.includes(note)} ${whole?.includes("o".repeat(1_500))}`);
    Assert.areEqual("true false true", `${short?.includes(note)} ${short?.includes("o".repeat(1_500))} ${short?.includes("exit 29")}`);
    Assert.isTrue(Handover.bytesOf(short ?? String.empty) <= 20_000);
  }

  @TestMethod
  public async handsOverAShortStoppedReplyWholeAndLeavesOlderMessagesOutWhenTheChatIsLong(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (let sequence = 0; sequence < 20; sequence++)
      await host.messages.insertAsync(ParticipantContextTests.user(chat.id, sequence, `Earlier ${sequence} ${"e".repeat(5_000)}`));
    const sent = ParticipantContextTests.user(chat.id, 20, "Build it");
    const step = `run\n${"o".repeat(1_500)}\nexit 0`;
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const stopped = new Message("r2", chat.id, 21, MessageAuthor.Provider, sent.id, MessageStatus.Failed,
      [new MessageDetail(0, DetailKind.Command, step, { tool: "Bash" }, "t")], provenance, "t", "t", "t", [], "alice", "Alice");
    for (const message of [sent, stopped])
      await host.messages.insertAsync(message);

    const handover = await new ParticipantContext(host.messages, host.teammates, host.chats)
      .createHandoverAsync(ParticipantContextTests.reply(chat.id, 22, sent.id), sent, stopped, [], 40_000, null);

    const text = handover?.text ?? String.empty;
    Assert.isTrue(Handover.bytesOf(text) <= Handover.budgetOf(40_000, [], []));
    Assert.areEqual("true false true true false true", [text.includes(step), text.includes(Resources.formatHandoverReplyCut(21, chat.id)), handover?.leftOut,
      text.includes("Earlier 0 "), text.includes("Earlier 1 "), text.includes("Earlier 19 ")].join(" "));
  }

  private static user(chatId: string, sequence: number, text: string, sender: MessageSender | null = null): Message {
    return new Message(`u${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")], null, "t", null, "t", [], null, null, [], sender);
  }

  private static steer(chatId: string, sequence: number, text: string, replyId: string): Message {
    return new Message(`u${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, { [Resources.steeredIntoField]: replyId }, "t")], null, "t", null, "t");
  }

  private static timeAt(minute: number): string {
    return new Date(Date.UTC(2026, 11, 22, 20, minute)).toISOString();
  }

  private static steerAt(chatId: string, sequence: number, text: string, replyId: string, minute: number): Message {
    const time = ParticipantContextTests.timeAt(minute);
    return new Message(`u${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, { [Resources.steeredIntoField]: replyId }, time)], null, time, null, time);
  }

  private static divided(chatId: string, sequence: number, texts: readonly string[], status: MessageStatus): Message {
    return new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, "u0", status,
      texts.map((t, index) => new MessageDetail(index, DetailKind.Text, t, null, ParticipantContextTests.timeAt(Math.floor(index / 2) * 5))),
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), "s1", true),
      ParticipantContextTests.timeAt(0), ParticipantContextTests.timeAt(0), ParticipantContextTests.timeAt(10), [], "alice", "alice");
  }

  private static reply(chatId: string, sequence: number, sentId: string): Message {
    return new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, sentId, MessageStatus.Pending, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
      "t", null, null, [], "alice", "Alice");
  }

  private static answer(chatId: string, sequence: number, inReplyTo: string | null, teammateId: string | null, name: string | null,
    text: string | null = null): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return Object.isNull(text)
      ? new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, inReplyTo, MessageStatus.Pending, [], provenance, "t", null, null, [],
        teammateId, name)
      : new Message(`r${sequence}`, chatId, sequence, MessageAuthor.Provider, inReplyTo, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, text, null, "t")], provenance, "t", "t", "t", [], teammateId, name);
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<readonly Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return team;
  }
}
