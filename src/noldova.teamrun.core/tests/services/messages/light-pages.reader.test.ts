/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, DetailKind, type Message, MessageAttachment, type MessageDetail,
  type MessagePage, MessagePageParams, MessageSender, MessageStatus, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { LightReply } from "../../fixtures/light-reply.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class LightPagesReaderTests {
  private static readonly bob: MessageSender = new MessageSender("c2", "bob", "Bob");
  private static readonly blockLength: number = 20;

  @TestMethod
  public async bringsOnlyTheRepliesAFoldedLineHoldsWithoutTheirEarlierSteps(): Promise<void> {
    const started = { chatStarted: true };
    const awaited = { ...started, awaited: true };
    const answered = LightReply.ran("Done.", LightReply.answer);
    const picture = new MessageAttachment("picture.png", "image/png", 10, "picture.png").toJson();

    await LightPagesReaderTests.areShownAsync("1,2+ 1,2+ 1,2+ 1,2+ 1,2+ 1,2,3+", [new LightReply(answered, started), new LightReply(LightReply.ran("Done."), awaited),
      new LightReply(LightReply.ran("Done."), awaited, MessageStatus.Moved),
      new LightReply(LightReply.ran(" "), started), new LightReply([...LightReply.ran("Done.").slice(0, 2), LightReply.step(2, DetailKind.Command)], started),
      new LightReply([...answered, LightReply.step(3, DetailKind.Plan, { steps: [], explanation: null, text: null })], started)]);
    await LightPagesReaderTests.areShownAsync("0,1,2 0,1,2 0,1,2 0,1,2 0,1,2 0,1,2,3 0,1,2,3", [new LightReply(LightReply.ran("Done."), started),
      new LightReply(answered, started, MessageStatus.Cancelled),
      new LightReply(answered), new LightReply(answered, started, MessageStatus.Failed), new LightReply(answered, { ...started, attachments: [picture] }),
      new LightReply([...answered, LightReply.step(3, DetailKind.Plan, { steps: [], explanation: null, text: "Build it." })], started),
      new LightReply([...answered, LightReply.step(3, DetailKind.Note, { source: "usageHandOff" })], started)]);
  }

  @TestMethod
  public async keepsTheStepsAFoldedLineReadsOfAReply(): Promise<void> {
    const started = { chatStarted: true };
    const said = (sequence: number): readonly MessageDetail[] => [LightReply.step(sequence, DetailKind.Text, LightReply.answer, null, "Done.")];
    const tree = { source: "workingTree", changes: [] };
    const thought = (sequence: number): MessageDetail => LightReply.step(sequence, DetailKind.Reasoning);

    await LightPagesReaderTests.areShownAsync("0,1 1,2+ 1,2,3,5+ 0,2+ 1,3,5,6+ 0,2,3+ 1,2+", [
      new LightReply([LightReply.step(0, DetailKind.Command), ...said(1)], started),
      new LightReply([thought(0), thought(1), ...said(2)], started),
      new LightReply([LightReply.step(0, DetailKind.Command), LightReply.step(1, DetailKind.Text), LightReply.step(2, DetailKind.SubAgent),
        LightReply.step(3, DetailKind.SubAgent), LightReply.step(4, DetailKind.SubAgent, null, 3), ...said(5)], started),
      new LightReply([LightReply.step(0, DetailKind.Command), LightReply.step(1, DetailKind.Command, null, 0), ...said(2)], started),
      new LightReply([LightReply.step(0, DetailKind.FileChange, tree), LightReply.step(1, DetailKind.FileChange, tree),
        LightReply.step(2, DetailKind.FileChange, { ...tree, scratchRoot: "s" }), LightReply.step(3, DetailKind.FileChange, { ...tree, scratchRoot: "s" }),
        LightReply.step(4, DetailKind.Command), LightReply.step(5, DetailKind.Note, { tool: "Read" }), ...said(6)], started),
      new LightReply([LightReply.step(0, DetailKind.Note, { source: "wake" }), LightReply.step(1, DetailKind.Command), LightReply.step(2, DetailKind.Command), ...said(3)]),
      new LightReply([LightReply.step(0, DetailKind.Command), LightReply.step(1, DetailKind.Command, "a value"), ...said(2)], started)]);
  }

  @TestMethod
  public async bringsTheStepsOfAReplyThatShowsAsARowOfItsOwn(): Promise<void> {
    const called = { toolUseId: "t3" };
    const page = (payload: JsonObject): LightReply =>
      LightPagesReaderTests.endingWith([LightReply.step(3, DetailKind.Note, { tool: "mcp__teamrun__teamrun_show_page", ...payload })]);
    const send = (sequence: number, payload: JsonObject, target: JsonObject = { chat_id: "c3" }): MessageDetail => LightReply.step(sequence, DetailKind.Note,
      { tool: "mcp__teamrun__teamrun_send_message", servedTool: "teamrun_send_message", servedInput: { text: "Look.", ...target }, ...payload });
    const report = (sequence: number, isError: boolean, target: JsonObject): MessageDetail =>
      send(sequence, { servedTool: "teamrun_message_report", isError }, { teammate_id: "bob", ...target });
    const failed = send(3, { isError: true });
    const { endingWith } = LightPagesReaderTests;

    await LightPagesReaderTests.areShownAsync(Array.from({ length: 12 }, () => "whole").join(" "), [
      endingWith([LightReply.step(3, DetailKind.Error)]), endingWith([LightReply.step(3, DetailKind.Command, { itemType: "imageGeneration" })]),
      endingWith([LightReply.step(3, DetailKind.Note, { source: "handOff" })]), page({}), page({ server: "teamrun", status: "completed" }),
      endingWith([failed]), endingWith([send(3, { denied: true })]), endingWith([send(3, called)]), endingWith([send(3, { status: "declined" })]),
      endingWith([send(3, {}), send(4, { isError: true })]), endingWith([failed, send(4, {}, { chat_id: "c4" }), report(5, false, {})]),
      endingWith([report(3, true, {}), report(4, false, {})])], LightPagesReaderTests.partOf);
    await LightPagesReaderTests.areShownAsync(Array.from({ length: 9 }, () => "part").join(" "), [
      page({ server: "other" }), page({ isError: true }), page(called), endingWith([LightReply.step(3, DetailKind.Command, { itemType: "imageGeneration" }, 1)]),
      endingWith([failed, send(4, {})]), endingWith([send(3, called), LightReply.step(4, DetailKind.Note, { ...called, isError: false })]),
      endingWith([send(3, { ...called, output: "Sent." })]), endingWith([LightReply.step(3, DetailKind.Note, { servedTool: "teamrun_send_message", isError: true })]),
      endingWith([report(3, true, { organization_id: "o1" }), report(4, false, { organization_id: "o1" })])], LightPagesReaderTests.partOf);
  }

  @TestMethod
  public async bringsTheStepsOfAReplyThatAskedForAPermission(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    for (let sequence = 0; sequence < 2; sequence++)
      await host.messages.insertAsync(LightPagesReaderTests.endingWith([]).messageOf(id, sequence));
    await host.approvals.insertAsync(new Approval("a1", `${id}-1`, ApprovalKind.Tool, "Bash", "Run", null, [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved,
      ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null));

    const page = await LightPagesReaderTests.pageAsync(host, id);

    Assert.areEqual("part whole", page.messages.map(t => LightPagesReaderTests.partOf(t)).join(" "));
    Assert.areEqual(`${id}-1`, page.askedReplyIds.join());
  }

  @TestMethod
  @TestData(null, null)
  @TestData(null, 0)
  @TestData(2, 1)
  public async bringsTheStepsOfTheRepliesThePersonSteered(before: number | null, after: number | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const { bob, endingWith } = LightPagesReaderTests;
    const steer = (sequence: number, into: number, sender: MessageSender | null): Message =>
      LightReply.asked(id, sequence, sender, [LightReply.step(1, DetailKind.Text, { steeredInto: `${id}-${into}` }, null, "Also this.")]);
    await host.messages.insertAsync(LightReply.asked(id, 0, bob));
    for (let sequence = 1; sequence < 6; sequence++)
      await host.messages.insertAsync(endingWith([]).messageOf(id, sequence));
    for (let sequence = 6; sequence < 70; sequence++)
      await host.messages.insertAsync(LightReply.asked(id, sequence, bob));
    for (const [index, sender] of [null, new MessageSender(id, "lead", "Lead"), new MessageSender("outside", null, "a program", true), bob].entries())
      await host.messages.insertAsync(steer(70 + index, index + 1, sender));

    const { messages } = await LightPagesReaderTests.pageAsync(host, id, before, after);

    Assert.areEqual("whole whole whole part part", messages.filter(t => t.sequence > 0 && t.sequence < 6).map(t => LightPagesReaderTests.partOf(t)).join(" "));
  }

  @TestMethod
  public async saysWhichFilesTheStepsItLeavesOutChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const write = LightReply.step(0, DetailKind.FileChange, { tool: "Write", input: { file_path: "x", content: "a\nb" } }, null, "Write");
    const details = [write, LightReply.step(1, DetailKind.Command), LightReply.step(2, DetailKind.Text, LightReply.answer, null, "Done.")];
    const counted = new LightReply(details, { chatStarted: true }).messageOf(chat.id, 1);
    await host.messages.insertAsync(counted);
    await host.messages.insertAsync(new LightReply(details, { chatStarted: true, files: [] }).messageOf(chat.id, 2));

    const { messages } = await LightPagesReaderTests.pageAsync(host, chat.id);

    Assert.areEqual("1,2+ x+2 | 1,2+ ", messages.map(t => `${LightReply.shownOf(t)} ${(t.files ?? []).map(u => `${u.path}+${String(u.additions)}`).join(",")}`).join(" | "));
  }

  @TestMethod
  @TestData(null, null, 950, "101-199 true false")
  @TestData(81, null, 950, "0-80 false true")
  @TestData(null, 0, 950, "1-81 true true")
  @TestData(null, 101, 950, "102-199 true false")
  @TestData(200, null, 7, "193-199 true false")
  @TestData(51, 50, 950, "41-141 true true")
  @TestData(196, 195, 950, "101-199 true false")
  @TestData(62, 61, 950, "52-161 true true")
  @TestData(1, 0, 950, "0-81 false true")
  @TestData(51, 50, 20, "41-60 true true")
  @TestData(51, 50, 3, "49-51 true true")
  public async readsOnUntilTheMessagesFillAViewAndTheLastLineIsWhole(before: number | null, after: number | null, limit: number, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await LightPagesReaderTests.fillAsync(host);

    const page = await LightPagesReaderTests.pageAsync(host, chat, before, after, limit);

    const sequences = page.messages.map(t => t.sequence);
    Assert.areEqual(expected, `${String(sequences[0])}-${String(sequences.at(-1))} ${String(page.hasEarlier)} ${String(page.hasLater)}`);
    Assert.areEqual(sequences.length, Number(sequences.at(-1)) - Number(sequences[0]) + 1);
  }

  @TestMethod
  public async bringsTheStepsOfTheRepliesWithinTheLengthItReadsWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await LightPagesReaderTests.fillAsync(host);
    const { messages } = await LightPagesReaderTests.pageAsync(host, chat);
    const own = messages.filter(t => t.sequence % LightPagesReaderTests.blockLength === 1).map(t => `${String(t.sequence)}:${LightReply.shownOf(t)}`);
    const long = LightReply.step(0, DetailKind.Command, null, null, "x".repeat(Resources.wholeStepsLength));
    const other = await host.createChatAsync();
    const details = LightReply.ran(LightReply.longText);
    for (const [index, steps] of [details, [long, ...details.slice(1)], details].entries())
      await host.messages.insertAsync(new LightReply(steps).messageOf(other.id, index));

    const read = await LightPagesReaderTests.pageAsync(host, other.id);

    Assert.areEqual("101:0,1,2 121:0,1,2 141:0,1,2 161:0,1,2 181:0,1,2", own.join(" "));
    Assert.areEqual("1,2+ 1,2+ 0,1,2", read.messages.map(t => LightReply.shownOf(t)).join(" "));
  }

  @TestMethod
  public async endsWithFewMessagesOnceLongRepliesFillAView(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const step = LightReply.step(0, DetailKind.Command, null, null, "x".repeat(ProtocolResources.messagePageLength / 4));
    for (let sequence = 0; sequence < 12; sequence++)
      await host.messages.insertAsync(new LightReply([step, ...LightReply.ran(LightReply.longText).slice(1)]).messageOf(id, sequence));

    const { messages, hasEarlier } = await LightPagesReaderTests.pageAsync(host, id);

    Assert.areEqual("5-11 true", `${String(messages[0]?.sequence)}-${String(messages.at(-1)?.sequence)} ${String(hasEarlier)}`);
    Assert.areEqual("1,2+ 1,2+ 1,2+ 1,2+ 0,1,2 0,1,2 0,1,2", messages.map(t => LightReply.shownOf(t)).join(" "));
  }

  @TestMethod
  public async endsAtTheChatsEndHoweverManyMessagesItHas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const empty = await LightPagesReaderTests.pageAsync(host, chat.id);
    for (let sequence = 0; sequence < Resources.lightBlockLength; sequence++)
      await host.messages.insertAsync(LightReply.asked(chat.id, sequence, LightPagesReaderTests.bob));

    const page = await LightPagesReaderTests.pageAsync(host, chat.id);

    Assert.areEqual("0 false 60 false", `${empty.messages.length} ${String(empty.hasEarlier)} ${page.messages.length} ${String(page.hasEarlier)}`);
  }

  @TestMethod
  public async bringsAReplyWhoseStepsCannotBeReadAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (let sequence = 0; sequence < 5; sequence++)
      await host.messages.insertAsync(new LightReply(LightReply.ran("Done.", LightReply.answer), { chatStarted: true }).messageOf(chat.id, sequence));
    const change = (value: string, sequence: number): Promise<number> => host.context.database.connection.executeAsync(
      new SqlQuery(`UPDATE messages SET json = ${value} WHERE chatId = ? AND sequence = ?`, [chat.id, sequence]));
    await change("json_set(json, '$.details', 'nothing')", 0);
    await change("json_set(json, '$.details[1]', 5)", 1);
    await change("'{'", 3);
    await change("'5'", 4);

    const { messages } = await LightPagesReaderTests.pageAsync(host, chat.id);

    Assert.areEqual("0,1,2,3,4", messages.map(t => t.sequence).join(","));
    Assert.areEqual("false false true false false", messages.map(t => String(t.hasEarlierDetails)).join(" "));
  }

  @TestMethod
  public async bringsTheRestOfTheLastLineWithTheFirstRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const own = new LightReply(LightReply.ran(LightReply.longText));
    const folded = new LightReply(LightReply.ran("Done.", LightReply.answer), { chatStarted: true });
    for (let sequence = 0; sequence < 60; sequence++)
      await host.messages.insertAsync((sequence >= 8 && sequence <= 10 ? folded : own).messageOf(id, sequence));
    using trap = new StatementTrap(host.context.database.connection);

    const { messages } = await LightPagesReaderTests.pageAsync(host, id);

    Assert.areEqual("7-59", `${String(messages[0]?.sequence)}-${String(messages.at(-1)?.sequence)}`);
    Assert.areEqual("1 0", `${trap.count(Resources.selectNewestMessagesByChat)} ${trap.count(Resources.selectMessagesBeforeSequence)}`);
  }

  @TestMethod
  public async readsNoFurtherBlockOnceItsCancelCameIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await LightPagesReaderTests.fillAsync(host);
    const stop = new AbortController();
    using trap = new StatementTrap(host.context.database.connection, t => {
      if (t.text === Resources.selectNewestMessagesByChat)
        setImmediate(() => stop.abort());
      return t;
    });

    await Assert.throwsAsync(() => host.messages.pageAsync(new MessagePageParams(chat, null, null, 950, false, true), undefined, stop.signal), DOMException);

    Assert.areEqual("1 0", `${trap.count(Resources.selectNewestMessagesByChat)} ${trap.count(Resources.selectMessagesBeforeSequence)}`);
  }

  private static endingWith(details: readonly MessageDetail[]): LightReply {
    return new LightReply([...LightReply.ran("Done.", LightReply.answer), ...details], { chatStarted: true });
  }

  private static partOf(message: Message): string {
    return message.hasEarlierDetails ? "part" : "whole";
  }

  private static async areShownAsync(expected: string, replies: readonly LightReply[],
    shownOf: (message: Message) => string = t => LightReply.shownOf(t)): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    for (const [sequence, reply] of replies.entries())
      await host.messages.insertAsync(reply.messageOf(chat.id, sequence));
    Assert.areEqual(expected, (await LightPagesReaderTests.pageAsync(host, chat.id)).messages.map(t => shownOf(t)).join(" "));
  }

  private static async fillAsync(host: CoreHost): Promise<string> {
    const { id } = await host.createChatAsync();
    const { blockLength, bob } = LightPagesReaderTests;
    const own = new LightReply(LightReply.ran(LightReply.longText));
    const folded = new LightReply(LightReply.ran("Done.", LightReply.answer), { chatStarted: true });
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (let sequence = 0; sequence < 10 * blockLength; sequence++) {
        const place = sequence % blockLength;
        const reply = place === 1 ? own : folded;
        const message = sequence % 2 === 0 ? LightReply.asked(id, sequence, place === 0 ? null : bob) : reply.messageOf(id, sequence);
        await host.context.messageTable.insertAsync(message, JSON.stringify(message.toJson()), transaction);
      }
    });
    return id;
  }

  private static pageAsync(host: CoreHost, chatId: string, before: number | null = null, after: number | null = null, limit: number = 950): Promise<MessagePage> {
    return host.messages.pageAsync(new MessagePageParams(chatId, before, after, limit, false, true));
  }
}
