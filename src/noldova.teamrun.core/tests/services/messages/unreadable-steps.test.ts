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
import { ActiveRun, LongValue, MovableCommand, ReplyRun, Resources, StoredValues, TurnDetail, UnreadableSteps } from "@noldova/teamrun.core";
import {
  ChatPlanFirstParams,
  DetailKind,
  JsonDepth,
  type Message,
  MessageDetail,
  MessageIdParams,
  MessagePageParams,
  MessageSendParams,
  MessageStatus,
  ProviderEnabledParams,
  ReplyPlan,
  RequestedSettings,
  SubAgent,
  SubAgentStatus
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { DamagedPages } from "../../fixtures/damaged-pages.fixture.js";
import { LongReply } from "../../fixtures/long-reply.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";

@TestClass
export class UnreadableStepsTests {
  private static readonly OUTPUT: string = Array.from({ length: 400 }, (_, i) => `line ${i} of the build`).join("\n");
  private static readonly FILES: readonly string[] = [...Array.from({ length: 400 }, (_, i) => `src/file-${i}.ts`), "notes.md"];

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsAStepItCannotReadWhenALateNoteIsAdded(isDamaged: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = OpenReply.withSubAgentDone(await OpenReply.createAsync(host));
    Assert.isNotNull(reply.provenance);
    const run = new ReplyRun(reply, reply.provenance, new ActiveRun(reply.id), host.messages, host.approvals, host.events, host.directory.path);
    const held = Promise.withResolvers<boolean>();
    run.onCommandMovable(new MovableCommand("tu1", () => held.promise));
    await run.onDetailAsync(UnreadableStepsTests.step());
    const moving = run.moveCommandsAsync(null, () => Promise.resolve());
    await run.endStoppedAsync();
    const place = await UnreadableStepsTests.damageAsync(host, reply.id, isDamaged);
    const before = await UnreadableStepsTests.keptAsync(host, reply.id, place);
    held.resolve(true);

    const moved = await moving;

    await host.context.messageShortening.whenEndedAsync();
    const stored = await host.messages.findAsync(reply.id);
    Assert.areEqual("[]", JSON.stringify(moved.unrecorded));
    Assert.areEqual(Resources.formatCommandMoved(null), stored?.details.at(-1)?.text);
    Assert.areEqual(isDamaged ? Resources.storedStepIncomplete : Resources.storedStepUnreadable, stored?.details[place]?.text);
    Assert.areEqual(before, await UnreadableStepsTests.keptAsync(host, reply.id, place));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async keepsAStepItCannotReadWhenAPlanIsApprovedAndWhenTheApprovalIsTakenBack(isDamaged: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    host.adapter.extraDetails = [UnreadableStepsTests.step(), new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy").toJson(), "plan-text")];
    const provider = await host.providerOfAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Tidy", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), provider.id));
    await host.engine.waitForIdle();
    host.adapter.extraDetails = [];
    const id = sent.replies[0]?.id ?? "";
    const place = await UnreadableStepsTests.damageAsync(host, id, isDamaged);
    const before = await UnreadableStepsTests.keptAsync(host, id, place);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));

    await Assert.throwsAsync(() => host.engine.approvePlanAsync(new MessageIdParams(id)), ServiceException);
    const takenBack = await host.messages.findAsync(id);
    const afterTakeBack = await UnreadableStepsTests.keptAsync(host, id, place);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, true));
    await host.engine.approvePlanAsync(new MessageIdParams(id));
    await host.engine.waitForIdle();
    await host.context.messageShortening.whenEndedAsync();

    const approved = await host.messages.findAsync(id);
    Assert.isNotNull(takenBack);
    Assert.isNotNull(approved);
    Assert.areEqual("false,true", [takenBack, approved].map(t => ReplyPlan.ofDetails(t.details)?.approved).join());
    Assert.areEqual(isDamaged ? Resources.storedStepIncomplete : Resources.storedStepUnreadable, approved.details[place]?.text);
    Assert.areEqual(before, afterTakeBack);
    Assert.areEqual(before, await UnreadableStepsTests.keptAsync(host, id, place));
  }

  @TestMethod
  public async keepsTheMarksOfAShortenedStepAndReadsItsHealthyValueAgainOnceTheOtherIsBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await UnreadableStepsTests.settledAsync(host);
    const data = await UnreadableStepsTests.readTextAsync(host, "SELECT hex(data) AS text FROM messageContents ORDER BY id LIMIT 1");
    await UnreadableStepsTests.damageAsync(host, reply.id, true);
    const marks = "SELECT json ->> '$.storedMarks' AS text FROM messages WHERE id = 'reply-1'";
    const before = await UnreadableStepsTests.readTextAsync(host, marks);
    const read = await host.messages.findAsync(reply.id);
    Assert.isNotNull(read);

    await host.messages.updateAsync(read.withDetail(new MessageDetail(read.details.length, DetailKind.Note, "Late", null, "t")));
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.oweCompaction));
    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();
    const after = await UnreadableStepsTests.readTextAsync(host, marks);
    await host.context.database.connection.executeAsync(new SqlQuery(
      "UPDATE messageContents SET data = unhex(?) WHERE id = (SELECT min(id) FROM messageContents)", [data]));
    await host.messages.updateAsync(read);
    const healed = await host.messages.findAsync(reply.id);
    Assert.isNotNull(healed);
    await host.messages.updateAsync(healed);
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual("[\".md\"]", before);
    Assert.areEqual(before, after);
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify(healed.toJson()));
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify((await host.messages.findAsync(reply.id))?.toJson()));
    Assert.areEqual("2", await UnreadableStepsTests.readTextAsync(host, "SELECT count(*) || '' AS text FROM messageContents"));
  }

  @TestMethod
  @TestData("substr(json, 1, length(json) - 5)")
  @TestData("json_set(json, '$.status', 'Unheard')")
  public async leavesARowItCannotReadAtAllAsItIs(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await UnreadableStepsTests.settledAsync(host);
    await host.context.database.connection.executeAsync(new SqlQuery(`UPDATE messages SET json = ${change} WHERE id = ?`, [reply.id]));
    const before = await UnreadableStepsTests.rowAsync(host, reply.id);
    const read = await host.messages.findAsync(reply.id);
    Assert.isNotNull(read);

    const isSaved = await host.messages.updateFoundAsync(read.withDetail(new MessageDetail(1, DetailKind.Note, "Late", null, "t")));

    Assert.areEqual(Resources.storedMessageUnreadable, read.details[0]?.text);
    Assert.isFalse(isSaved);
    Assert.areEqual(before, await UnreadableStepsTests.rowAsync(host, reply.id));
  }

  @TestMethod
  public async keepsAStepWhoseStoredValueIsOnADamagedPartOfTheDatabase(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await UnreadableStepsTests.settledAsync(host);
    const data = await UnreadableStepsTests.readTextAsync(host, "SELECT hex(substr(data, 1, 64)) AS text FROM messageContents ORDER BY id LIMIT 1");
    const step = "SELECT json -> '$.details[0]' AS text FROM messages WHERE id = 'reply-1'";
    const before = await UnreadableStepsTests.readTextAsync(host, step);
    await DamagedPages.breakAsync(host, "messageContents", Buffer.from(data, "hex"));
    const read = (await host.messages.pageAsync(new MessagePageParams(reply.chatId, null, null, 10))).messages.find(t => t.id === reply.id);
    Assert.isDefined(read);

    const isSaved = await host.messages.updateFoundAsync(read.withDetail(new MessageDetail(1, DetailKind.Note, "Late", null, "t")));

    Assert.isTrue(isSaved);
    Assert.areEqual(Resources.storedStepIncomplete, read.details[0]?.text);
    Assert.isTrue(before.includes(Resources.storedValuesField));
    Assert.areEqual(before, await UnreadableStepsTests.readTextAsync(host, step));
    Assert.areEqual("Late", await UnreadableStepsTests.readTextAsync(host, "SELECT json ->> '$.details[1].text' AS text FROM messages WHERE id = 'reply-1'"));
  }

  @TestMethod
  public async savesNothingForADeletedMessageWithAStepItCouldNotRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await UnreadableStepsTests.settledAsync(host);
    await UnreadableStepsTests.damageAsync(host, reply.id, true);
    const read = await host.messages.findAsync(reply.id);
    Assert.isNotNull(read);
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [reply.id]));

    const isSaved = await host.messages.updateFoundAsync(read);

    Assert.isFalse(isSaved);
    Assert.areEqual("0 0", await UnreadableStepsTests.readTextAsync(host,
      "SELECT (SELECT count(*) FROM messageContents) || ' ' || (SELECT count(*) FROM messageContentUses) AS text"));
  }

  @TestMethod
  public async writesAReplyWithAnUnreadableRunningSubAgentOnlyOnceAtTheStarts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const agent = (id: string): JsonObject => new SubAgent(id, "Explore", "Explore", null, SubAgentStatus.Running, true).toJson();
    const reply = await UnreadableStepsTests.settledAsync(host, [new MessageDetail(0, DetailKind.SubAgent, "Explore", agent("t1"), "t"),
      new MessageDetail(1, DetailKind.SubAgent, "Explore", agent("t2"), "t")]);
    await host.context.database.connection.executeAsync(new SqlQuery(
      "UPDATE messages SET json = json_remove(json, '$.details[0].createdAt') WHERE id = ?", [reply.id]));

    await host.engine.reconcileAsync();
    const first = await UnreadableStepsTests.rowAsync(host, reply.id);
    await host.engine.reconcileAsync();

    const stored = await host.messages.findAsync(reply.id);
    Assert.areEqual("true,false", stored?.details.map(t => t.isUnreadable).join());
    Assert.isTrue(JSON.stringify(stored?.details[1]?.payload).includes(`"status":"${SubAgentStatus.Stopped}"`));
    Assert.isTrue(first.includes(`"status":"${SubAgentStatus.Running}"`));
    Assert.areEqual(first, await UnreadableStepsTests.rowAsync(host, reply.id));
  }

  @TestMethod
  public putsNothingBackForANoteWhoseStepIsNotStored(): void {
    const note = (text: string): MessageDetail => new MessageDetail(0, DetailKind.Note, "Unreadable", { storedJson: text }, "t");
    const reply = LongReply.of("m1", 1).withDetails([note("{\"kind\":\"Gone\"}"), new MessageDetail(1, DetailKind.Note, "Plain", { storedJson: 5 }, "t")]);

    Assert.areEqual(JSON.stringify(reply.toJson()), new UnreadableSteps("{\"details\":[5]}", "{\"details\":[5]}").putBack(reply));
    Assert.areEqual(JSON.stringify(reply.toJson()), new UnreadableSteps("{", "{").putBack(reply));
  }

  private static step(): TurnDetail {
    return new TurnDetail(DetailKind.Command, "npm run build", { output: UnreadableStepsTests.OUTPUT, files: [...UnreadableStepsTests.FILES] }, "item-1");
  }

  private static async settledAsync(host: CoreHost, details?: readonly MessageDetail[]): Promise<Message> {
    const step = UnreadableStepsTests.step();
    const reply = (await OpenReply.createAsync(host)).withDetails(details ?? [new MessageDetail(0, step.kind, step.text, step.payload, "t")])
      .withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(reply);
    await host.context.messageShortening.whenEndedAsync();
    return reply;
  }

  private static async damageAsync(host: CoreHost, id: string, isDamaged: boolean): Promise<number> {
    await host.context.messageShortening.whenEndedAsync();
    const connection = host.context.database.connection;
    const [step] = await connection.queryAsync(new SqlQuery("SELECT d.key AS position, d.value AS text FROM messages m, json_each(m.json, '$.details') d "
      + "WHERE m.id = ? AND d.value ->> '$.text' = 'npm run build'", [id]));
    Assert.isDefined(step);
    const place = step.readInteger("position");
    const text = step.readString("text");
    Assert.isTrue(StoredValues.isStored(text));
    if (isDamaged)
      await connection.executeAsync(new SqlQuery("UPDATE messageContents SET data = x'28b52ffd00' "
        + "WHERE id = (SELECT min(contentId) FROM messageContentUses WHERE messageId = ?)", [id]));
    else {
      const kept = Object.entries(JsonDepth.parse(text).toJson()).filter(t => t[0] !== Resources.storedHashField);
      const unknown = { ...Object.fromEntries(kept), kind: "Hologram" };
      await connection.executeAsync(new SqlQuery("UPDATE messages SET json = json_set(json, ?, json(?)) WHERE id = ?",
        [`$.details[${place}]`, JSON.stringify({ ...unknown, storedHash: LongValue.hashOf(JSON.stringify(unknown)) }), id]));
    }
    const read = (await host.messages.findAsync(id))?.details[place];
    Assert.isDefined(read);
    Assert.isTrue(read.isUnreadable);
    Assert.areEqual(!isDamaged, JSON.stringify(read.payload).includes("line 399 of the build"));
    return place;
  }

  private static async keptAsync(host: CoreHost, id: string, place: number): Promise<string> {
    return UnreadableStepsTests.readTextAsync(host, `SELECT (json -> '$.details[${place}]') || (SELECT group_concat(c.id || ' ' || c.hash || ' ' || hex(c.data)) `
      + "FROM messageContents c JOIN messageContentUses u ON u.contentId = c.id WHERE u.messageId = messages.id) AS text FROM messages WHERE id = ?", id);
  }

  private static async rowAsync(host: CoreHost, id: string): Promise<string> {
    return UnreadableStepsTests.readTextAsync(host, "SELECT status || ' ' || updatedAt || ' ' || json || (SELECT count(*) FROM messageContentUses "
      + "WHERE messageId = messages.id) AS text FROM messages WHERE id = ?", id);
  }

  private static async readTextAsync(host: CoreHost, statement: string, ...values: readonly string[]): Promise<string> {
    const [record] = await host.context.database.connection.queryAsync(new SqlQuery(statement, [...values]));
    Assert.isDefined(record);
    return record.readString("text");
  }
}
