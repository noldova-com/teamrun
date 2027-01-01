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
import { MessageMove, Resources } from "@noldova/teamrun.core";
import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, DetailKind, type MessageDetail, MessagePageParams, MessageSender,
  MessageStatus, SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { LightReply } from "../../fixtures/light-reply.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class LightCopiesTests {
  private static readonly steps: number = 60;
  private static readonly started: JsonObject = { chatStarted: true };

  @TestMethod
  @TestData(null, null, 950, false)
  @TestData(12, null, 950, false)
  @TestData(null, 3, 950, false)
  @TestData(7, 6, 950, false)
  @TestData(null, null, 4, false)
  @TestData(null, null, 950, true)
  @TestData(null, 3, 950, true)
  @TestData(7, 6, 950, true)
  @TestData(17, 16, 950, true)
  public async bringsTheSamePageFromTheCopiesAsFromTheWholeReplies(before: number | null, after: number | null, limit: number,
    shortensSteps: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await LightCopiesTests.fillAsync(host, id);
    await host.context.messageShortening.whenEndedAsync();
    const params = new MessagePageParams(id, before, after, limit, shortensSteps, true);
    const kept = await LightCopiesTests.sequencesAsync(host);
    using trap = new StatementTrap(host.context.database.connection);
    const copied = await host.messages.pageAsync(params);
    const wholeReads = trap.count(Resources.selectWholeMessagesByIds);
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageLights"));

    const whole = await host.messages.pageAsync(params);

    Assert.areEqual("0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16", kept);
    Assert.areEqual(JSON.stringify(whole.toJson()), JSON.stringify(copied.toJson()));
    Assert.isTrue(wholeReads > 0);
  }

  @TestMethod
  @TestData(5, 4, 4, "1,2,3,4")
  @TestData(3, 2, 3, "1,2,3")
  @TestData(1, 0, 4, "0,1,2")
  @TestData(null, 1, 2, "2,3")
  @TestData(null, null, 4, "1,2,3,4")
  public async bringsTheSameMessagesWithBothFlagsBeforeAndAfterTheCopiesAreMade(before: number | null, after: number | null, limit: number,
    expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    for (let sequence = 0; sequence < 5; sequence++)
      await host.messages.insertAsync(LightReply.asked(id, sequence, null));
    await host.context.messageShortening.whenEndedAsync();
    const readAsync = async (): Promise<string> =>
      (await host.messages.pageAsync(new MessagePageParams(id, before, after, limit, true, true))).messages.map(t => t.sequence).join(",");
    const kept = await LightCopiesTests.sequencesAsync(host);
    const filled = await readAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageLights"));

    const unfilled = await readAsync();

    Assert.areEqual("0,1,2,3,4", kept);
    Assert.areEqual(expected, filled);
    Assert.areEqual(expected, unfilled);
  }

  @TestMethod
  @TestData("DELETE FROM messageLights WHERE sequence = 99", true)
  @TestData("DELETE FROM messageLights WHERE sequence IN (3, 4)", true)
  @TestData("DELETE FROM messageLights WHERE sequence IN (2, 3, 4)", false)
  @TestData("UPDATE messageLights SET format = 99 WHERE sequence IN (2, 3, 4)", false)
  public async readsABlockFromItsCopiesAndWholeOnceNoneOfItsMessagesHasOne(change: string, isLight: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await LightCopiesTests.fillAsync(host, id);
    await host.context.messageShortening.whenEndedAsync();
    const readAsync = async (shortensSteps: boolean, foldsReplies: boolean): Promise<string> =>
      JSON.stringify((await host.messages.pageAsync(new MessagePageParams(id, 5, null, 3, shortensSteps, foldsReplies))).toJson());
    const light = await readAsync(false, true);
    const whole = await readAsync(true, false);
    await host.context.database.connection.executeAsync(new SqlQuery(change));

    const block = await readAsync(true, true);

    Assert.areNotEqual(light, whole);
    Assert.areEqual(isLight ? light : whole, block);
  }

  @TestMethod
  public async keepsTheCopiesOfRepliesFromBeforeAnUpdateOnceAPageReadThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const { context } = host;
    for (let sequence = 0; sequence < 3; sequence++)
      await host.messages.insertAsync(LightCopiesTests.folded().messageOf(id, sequence));
    await context.messageShortening.whenEndedAsync();
    await context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageLights"));

    await host.messages.pageAsync(new MessagePageParams(id, null, null, 950, false, true));
    await context.messageShortening.whenEndedAsync();
    const kept = await LightCopiesTests.sequencesAsync(host);

    Assert.areEqual("0,1,2", kept);
  }

  @TestMethod
  public async keepsTheOtherCopiesWhenOneMeetsDamageAndNamesItInTheLog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const { database, messageShortening } = host.context;
    for (let sequence = 0; sequence < 3; sequence++)
      await host.messages.insertAsync(LightCopiesTests.folded().messageOf(id, sequence));
    await messageShortening.whenEndedAsync();
    await database.connection.executeAsync(new SqlQuery("DELETE FROM messageLights"));
    using _ = new StatementTrap(database.connection, t => {
      if (t.text === Resources.publishMessageLight && t.parameters.includes(`${id}-1`))
        throw Object.assign(new Error("database disk image is malformed"), { errcode: 267 });
      return t;
    });

    const page = await host.messages.pageAsync(new MessagePageParams(id, null, null, 950, false, true));
    await messageShortening.whenEndedAsync();

    Assert.areEqual(3, page.messages.length);
    Assert.areEqual("0,2", await LightCopiesTests.sequencesAsync(host));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith("A message couldn't be stored compactly")).length);
  }

  @TestMethod
  public async dropsACopyOnceItsMessageChangesMovesOrGoes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const { connection } = host.context.database;
    for (let sequence = 0; sequence < 4; sequence++)
      await host.messages.insertAsync(LightCopiesTests.folded().messageOf(id, sequence));
    await host.context.messageShortening.whenEndedAsync();
    const all = await LightCopiesTests.sequencesAsync(host);

    await connection.executeAsync(new SqlQuery("UPDATE messages SET json = json_set(json, '$.awaited', json('true')) WHERE sequence = 0"));
    const changed = await LightCopiesTests.sequencesAsync(host);
    await connection.runInTransactionAsync(t => host.context.messageTable.moveAsync(id, [new MessageMove(`${id}-3`, 3, 9)], t));
    const moved = await LightCopiesTests.sequencesAsync(host);
    await connection.runInTransactionAsync(t => host.context.messageTable.deleteFromSequenceAsync(id, 2, t));

    Assert.areEqual("0,1,2,3 1,2,3 1,2 1", [all, changed, moved, await LightCopiesTests.sequencesAsync(host)].join(" "));
  }

  @TestMethod
  public async keepsAShortMessageWholeAndNoCopyOfAReplyThatRunsOrCannotBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    const { connection } = host.context.database;
    const short = new LightReply([LightReply.step(0, DetailKind.Text, LightReply.answer, null, "Done.")]);
    const replies = [short, LightCopiesTests.folded(), LightCopiesTests.folded(), LightCopiesTests.folded(MessageStatus.Running)];
    for (const [sequence, reply] of replies.entries())
      await host.messages.insertAsync(reply.messageOf(id, sequence));
    await host.context.messageShortening.whenEndedAsync();
    const kept = await LightCopiesTests.sequencesAsync(host);
    const whole = await connection.queryAsync(new SqlQuery("SELECT l.sequence FROM messageLights l "
      + "JOIN messages m ON m.id = l.messageId WHERE l.isWhole = 1 AND l.json = m.json"));
    await connection.executeAsync(new SqlQuery("UPDATE messages SET json = json_set(json, '$.details[59]', 5) WHERE sequence = 2"));

    await host.messages.pageAsync(new MessagePageParams(id, null, null, 950, false, true));
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual("0,1,2", kept);
    Assert.areEqual("0", whole.map(t => t.readInteger("sequence")).join(","));
    Assert.areEqual("0,1", await LightCopiesTests.sequencesAsync(host));
  }

  private static folded(status: MessageStatus = MessageStatus.Completed): LightReply {
    return LightCopiesTests.replyOf([], LightCopiesTests.started, status);
  }

  private static replyOf(last: readonly MessageDetail[], facts: JsonObject = {}, status: MessageStatus = MessageStatus.Completed,
    text: string = "Done."): LightReply {
    const steps = Array.from({ length: LightCopiesTests.steps }, (_, index) => index % 10 === 0
      ? LightReply.step(index, DetailKind.FileChange, { tool: "Write", input: { file_path: `file-${index}`, content: "a\nb" } }, null, "Write")
      : LightReply.step(index, DetailKind.Command, { output: "x".repeat(40) }));
    return new LightReply([...steps, LightReply.step(steps.length, DetailKind.Text, LightReply.answer, null, text), ...last], facts, status);
  }

  private static async fillAsync(host: CoreHost, id: string): Promise<void> {
    const { started, steps, replyOf } = LightCopiesTests;
    const next = steps + 1;
    const agent = new SubAgent("call-1", null, "Review it", null, SubAgentStatus.Completed, true).toJson();
    const long = LightReply.step(next, DetailKind.Command, null, null, "y".repeat(Resources.wholeStepsLength));
    const replies = [replyOf([], started), replyOf([]),
      replyOf([LightReply.step(next, DetailKind.SubAgent, agent), LightReply.step(next + 1, DetailKind.Command, null, next)], started),
      replyOf([LightReply.step(next, DetailKind.Plan, { steps: [], explanation: null, text: "Build it." })], started),
      replyOf([], started, MessageStatus.Failed),
      replyOf([], { ...started, awaited: true }, MessageStatus.Cancelled), replyOf([], started, MessageStatus.Completed, " "),
      replyOf([], started, MessageStatus.Completed, LightReply.longText), replyOf([], {}, MessageStatus.Completed, LightReply.longText),
      replyOf([LightReply.step(next, DetailKind.Error)], started), replyOf([long], started), replyOf([long]),
      replyOf([LightReply.step(next, DetailKind.Reasoning)], started),
      replyOf([], { ...started, files: [] }), replyOf([], started)];
    const sender = new MessageSender("c2", "bob", "Bob");
    await host.messages.insertAsync(LightReply.asked(id, 0, sender));
    for (const [index, reply] of replies.entries())
      await host.messages.insertAsync(reply.messageOf(id, index + 1));
    await host.messages.insertAsync(LightReply.asked(id, replies.length + 1, null,
      [LightReply.step(1, DetailKind.Text, { steeredInto: `${id}-1` }, null, "Also this.")]));
    await host.approvals.insertAsync(new Approval("a1", `${id}-15`, ApprovalKind.Tool, "Bash", "Run", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved,
      ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null));
  }

  private static async sequencesAsync(host: CoreHost): Promise<string> {
    const query = new SqlQuery("SELECT sequence FROM messageLights WHERE json IS NOT NULL ORDER BY sequence");
    const records = await host.context.database.connection.queryAsync(query);
    return records.map(t => t.readInteger("sequence")).join(",");
  }
}
