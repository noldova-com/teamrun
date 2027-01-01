/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  DiskRoom, type IMessagePreparer, LightCopies, MessageMove, MessageShortening, MessagesService, Resources, StepPace, StoredValues, WorkerMessagePreparer
} from "@noldova/teamrun.core";
import { DetailKind, MessageDetail, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

import { ControlledPreparer } from "../../fixtures/controlled-preparer.fixture.js";
import { DamagedPages } from "../../fixtures/damaged-pages.fixture.js";
import { LongReply } from "../../fixtures/long-reply.fixture.js";
import { MessageChangeHost } from "../../fixtures/message-change-host.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { WorkerWatch } from "../../fixtures/worker-watch.fixture.js";

@TestClass
export class MessageShorteningTests {
  @TestMethod
  public async changesNothingAReaderOfTheMessageOrOfTheChangesCouldSee(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const messages = new MessagesService(host.context);
    const reply = LongReply.of("m1", 1);
    await messages.insertAsync(reply);
    const saved = (await host.readMessagesAsync()).join();
    const whole = await MessageShorteningTests.readRowAsync(host, "m1");
    const feed = await host.readFeedAsync();

    await host.context.messageShortening.whenEndedAsync();

    const short = await MessageShorteningTests.readRowAsync(host, "m1");
    Assert.areEqual(JSON.stringify(reply.toJson()), saved);
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync()).join()));
    Assert.areEqual(whole, short);
    Assert.areEqual(feed.join("\n"), (await host.readFeedAsync()).join("\n"));
    Assert.areEqual(`m1 Insert ${MessageChangeHost.idOf("m1")}`, feed.join("\n"));
    Assert.areEqual(JSON.stringify(reply.toJson()), JSON.stringify((await messages.findAsync("m1"))?.toJson()));
    Assert.areEqual(0, await MessageShorteningTests.countMarksAsync(host));
  }

  @TestMethod
  @TestData(0, 0)
  @TestData(1, 1)
  public async startsAWorkerOnlyForALongMessage(extra: number, workers: number): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const length = Resources.directPreparationLength + extra - LongReply.jsonOf("m1", String.empty).length;
    const reply = LongReply.of("m1", 1, "x".repeat(length));
    using watch = new WorkerWatch();

    await new MessagesService(host.context).insertAsync(reply);
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual(Resources.directPreparationLength + extra, JSON.stringify(reply.toJson()).length);
    Assert.areEqual(workers, watch.count);
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync()).join()));
    Assert.areEqual(JSON.stringify(reply.toJson()), await MessageShorteningTests.readWholeAsync(host));
  }

  @TestMethod
  public async doesAMessageAgainThatChangedWhileItWasPrepared(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    const changed = LongReply.jsonOf("m1", "changed ".repeat(1_000));
    const preparer = new ControlledPreparer(async count => {
      if (count === 1)
        await host.connection.executeAsync(new SqlQuery("UPDATE messages SET json = ? WHERE id = 'm1'", [changed]));
    });

    await MessageShorteningTests.runAsync(host, preparer);

    Assert.areEqual(2, preparer.count);
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync()).join()));
    Assert.areEqual(changed, await MessageShorteningTests.readWholeAsync(host));
  }

  @TestMethod
  public async keepsTheNumberOfAMessageThatMovesWhileItIsPreparedAndOnceItIsShort(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    const preparer = new ControlledPreparer(async count => {
      if (count === 1)
        await MessageShorteningTests.moveAsync(host, 1, 3);
    });

    await MessageShorteningTests.runAsync(host, preparer);
    const moved = await MessageShorteningTests.readWholeAsync(host);
    await MessageShorteningTests.moveAsync(host, 3, 12);
    const shortened = await MessageShorteningTests.readWholeAsync(host);

    Assert.areEqual(2, preparer.count);
    Assert.areEqual(JSON.stringify(LongReply.of("m1", 3).toJson()), moved);
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync()).join()));
    Assert.areEqual(JSON.stringify(LongReply.of("m1", 12).toJson()), shortened);
  }

  @TestMethod
  public async shortensAMessageWhoseNumberAnEarlierMoveStoredWithAFraction(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    await host.connection.executeAsync(new SqlQuery("UPDATE messages SET sequence = ?, json = json_set(json, '$.sequence', ?)", [3, 3]));
    const before = await MessageShorteningTests.readWholeAsync(host);

    await MessageShorteningTests.runAsync(host, new ControlledPreparer());

    Assert.isTrue(before.includes("\"sequence\":3.0,"));
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync()).join()));
    Assert.areEqual(JSON.stringify(LongReply.of("m1", 3).toJson()), await MessageShorteningTests.readWholeAsync(host));
    Assert.areEqual(0, await MessageShorteningTests.countMarksAsync(host));
  }

  @TestMethod
  public async keepsAMessageWholeWhoseWorkFailedAndTheNextStartShortensItWithoutReadingTheOthers(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync();
    await host.saveAsync("old", 1, LongReply.jsonOf("old"));
    await MessageShorteningTests.saveAsync(host, "m1", 2);
    await MessageShorteningTests.saveAsync(host, "m2", 3);
    const failing = new ControlledPreparer(async count => {
      if (count === 1)
        throw new Error("The worker ended.");
    });

    await MessageShorteningTests.runAsync(host, failing, log);
    const between = (await host.readMessagesAsync()).map(t => StoredValues.isStored(t)).join();
    const marks = await MessageShorteningTests.countMarksAsync(host);
    const next = new ControlledPreparer();
    await MessageShorteningTests.runAsync(host, next);

    Assert.areEqual("false,false,true", between);
    Assert.areEqual(1, marks);
    Assert.areEqual(2, failing.count);
    Assert.areEqual(Resources.formatMessageNotShortened("Error"), log.lines.join("|"));
    Assert.areEqual(1, next.count);
    Assert.areEqual("false,true,true", (await host.readMessagesAsync()).map(t => StoredValues.isStored(t)).join());
  }

  @TestMethod
  public async takesTheNextMessageWhenAWorkerEndsWithoutAnAnswer(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    await MessageShorteningTests.saveAsync(host, "m2", 2);
    using _ = new WorkerWatch(t => void t.terminate());

    await MessageShorteningTests.runAsync(host, new WorkerMessagePreparer(Resources.storedValueLength), log);

    Assert.areEqual("false,true", (await host.readMessagesAsync()).map(t => StoredValues.isStored(t)).join());
    Assert.areEqual(1, await MessageShorteningTests.countMarksAsync(host));
    Assert.areEqual(Resources.formatMessageNotShortened("MessageWorkerException"), log.lines.join("|"));
  }

  @TestMethod
  public async takesTheNextMessageWhenAValueItHasAgainIsDamaged(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync();
    const kept = ["first", "second", "third", "fourth", "fifth"];
    for (const [index, id] of kept.entries())
      await MessageShorteningTests.saveAsync(host, id, index + 1, MessageShorteningTests.noiseOf(id));
    await MessageShorteningTests.runAsync(host, new ControlledPreparer());
    const [value] = await host.connection.queryAsync(new SqlQuery("SELECT hex(substr(c.data, 1, 64)) AS data "
      + "FROM messageContents c JOIN messageContentUses u ON u.contentId = c.id WHERE u.messageId = 'first'"));
    await DamagedPages.breakAsync(host, "messageContents", Buffer.from(value?.readString(Resources.dataColumn) ?? String.empty, "hex"));
    await MessageShorteningTests.saveAsync(host, "again", 6, MessageShorteningTests.noiseOf("first"));
    await MessageShorteningTests.saveAsync(host, "later", 7, MessageShorteningTests.noiseOf("later"));

    await MessageShorteningTests.runAsync(host, new ControlledPreparer(), log);

    const messages = await host.readMessagesAsync();
    Assert.areEqual(Resources.formatMessageNotShortened("ERR_SQLITE_ERROR, database disk image is malformed"), log.lines.join("|"));
    Assert.areEqual("true,true,true,true,true,false,true", messages.map(t => StoredValues.isStored(t)).join());
    Assert.areEqual(LongReply.jsonOf("again", MessageShorteningTests.noiseOf("first")), messages[5]);
    Assert.areEqual(1, await MessageShorteningTests.countMarksAsync(host));
  }

  @TestMethod
  public async aQuitDoesNotWaitForTheWorkerAndTheNextStartShortensTheMessage(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    const reached = Promise.withResolvers<void>();
    const preparer = new ControlledPreparer((_, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("Stopped.")));
      reached.resolve();
    }));
    const shortening = MessageShorteningTests.shorteningOf(host, preparer, log);
    shortening.start();
    await reached.promise;

    await shortening[Symbol.asyncDispose]();
    shortening.start();
    await shortening.whenEndedAsync();

    Assert.areEqual(1, preparer.count);
    Assert.areEqual(String.empty, log.lines.join("|"));
    Assert.areEqual(LongReply.jsonOf("m1"), (await host.readMessagesAsync()).join());
    await using next = await host.openCopyAsync();
    next.context.reclaimOwedSpace();
    await next.context.messageShortening.whenEndedAsync();
    Assert.isTrue(StoredValues.isStored((await next.readMessagesAsync()).join()));
    Assert.areEqual(LongReply.jsonOf("m1"), await MessageShorteningTests.readWholeAsync(next));
  }

  @TestMethod
  public async aQuitBetweenTheWorkersAnswerAndItsEndBeginsNoSwap(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    const shortening = MessageShorteningTests.shorteningOf(host, new WorkerMessagePreparer(Resources.storedValueLength), log);
    const quits: Promise<void>[] = [];
    let answers = 0;
    using _ = new WorkerWatch(t => {
      t.once("message", () => answers += 1);
      t.prependOnceListener("exit", () => quits.push(shortening[Symbol.asyncDispose]()));
    });

    shortening.start();
    await shortening.whenEndedAsync();
    await Promise.all(quits);

    Assert.areEqual(1, answers);
    Assert.areEqual(1, quits.length);
    Assert.areEqual(LongReply.jsonOf("m1"), (await host.readMessagesAsync()).join());
    Assert.areEqual(1, await MessageShorteningTests.countMarksAsync(host));
    Assert.areEqual(String.empty, log.lines.join("|"));
  }

  @TestMethod
  public async aPowerLossUndoesTheWholeSwapAndLeavesTheMarkOrKeepsAllOfIt(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    await host.connection.queryAsync(new SqlQuery("PRAGMA wal_checkpoint(TRUNCATE)"));
    await MessageShorteningTests.runAsync(host, new ControlledPreparer());
    const frames = host.countLogFrames();
    const left = new Set<string>();

    for (let frame = 0; frame <= frames; frame++) {
      await using after = await host.openCopyAsync(frame < frames ? frame : null);
      const isShort = StoredValues.isStored((await after.readMessagesAsync()).join());
      left.add(`short ${isShort}, ${await MessageShorteningTests.countMarksAsync(after)} marks, ${await after.readKeptValuesAsync()}`);
      Assert.areEqual(LongReply.jsonOf("m1"), await MessageShorteningTests.readWholeAsync(after));
    }

    Assert.isTrue(frames > 0);
    Assert.areEqual("short false, 1 marks, 0 values, 0 uses: |short true, 0 marks, 1 values, 1 uses: m1", [...left].join("|"));
  }

  @TestMethod
  public async takesOneOfTenRepliesThatEndTogetherAtATime(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const ids = Array.from({ length: 10 }, (_, i) => `m${i}`);
    for (const [index, id] of ids.entries())
      await MessageShorteningTests.saveAsync(host, id, index + 1);
    const preparer = new ControlledPreparer(() => StepPace.yieldAsync());
    const shortening = MessageShorteningTests.shorteningOf(host, preparer);

    for (const _ of ids)
      shortening.start();
    await shortening.whenEndedAsync();

    Assert.areEqual(1, preparer.most);
    Assert.areEqual(ids.length, preparer.count);
    Assert.isTrue((await host.readMessagesAsync()).every(t => StoredValues.isStored(t)));
  }

  @TestMethod
  public async takesAMessageSavedJustAsItFindsNoneLeft(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    const preparer = new ControlledPreparer();
    const shortening = MessageShorteningTests.shorteningOf(host, preparer);
    const saves: Promise<void>[] = [];
    let reads = 0;
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.selectUnshortenedMessage && ++reads === 2)
          saves.push(MessageShorteningTests.saveAsync(host, "m2", 2).then(() => shortening.start()));
        return t;
      });
      shortening.start();
      await shortening.whenEndedAsync();
      await Promise.all(saves);
      await shortening.whenEndedAsync();
    }

    Assert.areEqual(2, preparer.count);
    Assert.isTrue((await host.readMessagesAsync()).every(t => StoredValues.isStored(t)));
  }

  @TestMethod
  @TestData("a nearly full disk")
  @TestData("a failed write")
  public async stopsAndSaysWhyAndTheNextStartCarriesOn(way: string): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync();
    await MessageShorteningTests.saveAsync(host, "m1", 1);
    const room = new DiskRoom(host.context.dataDirectory, way === "a nearly full disk" ? Number.MAX_SAFE_INTEGER : 0);
    {
      using _ = new StatementTrap(host.connection, t => t.text === Resources.compactMessage ? new SqlQuery("UPDATE gone SET json = 1") : t);
      await MessageShorteningTests.runAsync(host, new ControlledPreparer(), log, room);
    }
    const kept = (await host.readMessagesAsync()).join();
    const marks = await MessageShorteningTests.countMarksAsync(host);

    await MessageShorteningTests.runAsync(host, new ControlledPreparer());

    Assert.areEqual(1, log.lines.length);
    Assert.isTrue(log.lines[0]?.startsWith("New messages couldn't be stored compactly: ") === true, log.lines.join("|"));
    Assert.areEqual(LongReply.jsonOf("m1"), kept);
    Assert.areEqual(1, marks);
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync()).join()));
  }

  @TestMethod
  public async leavesAnEndedReplyWholeWhileItsSubAgentRuns(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const messages = new MessagesService(host.context);
    const running = LongReply.of("m1", 1).withDetail(MessageShorteningTests.subAgentOf(SubAgentStatus.Running));
    const done = LongReply.of("m1", 1).withDetail(MessageShorteningTests.subAgentOf(SubAgentStatus.Completed));
    await messages.insertAsync(running);
    await host.context.messageShortening.whenEndedAsync();
    const kept = (await host.readMessagesAsync()).join();

    await messages.updateAsync(done);
    await host.context.messageShortening.whenEndedAsync();

    Assert.areEqual(JSON.stringify(running.toJson()), kept);
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync()).join()));
    Assert.areEqual(JSON.stringify(done.toJson()), await MessageShorteningTests.readWholeAsync(host));
  }

  private static subAgentOf(status: SubAgentStatus): MessageDetail {
    return new MessageDetail(2, DetailKind.SubAgent, "Explore", new SubAgent("t1", "Explore", "Explore", null, status, true).toJson(), "t");
  }

  private static async saveAsync(host: MessageChangeHost, id: string, sequence: number, output?: string): Promise<void> {
    await host.saveAsync(id, sequence, LongReply.jsonOf(id, output));
    await host.connection.executeAsync(new SqlQuery(Resources.markUnshortened, [id]));
  }

  private static async moveAsync(host: MessageChangeHost, from: number, to: number): Promise<void> {
    await host.connection.runInTransactionAsync(t => host.context.messageTable.moveAsync("c1", [new MessageMove("m1", from, to)], t));
  }

  private static noiseOf(name: string): string {
    return Array.from({ length: 90 }, (_, index) => createHash("sha256").update(`${name} ${String(index)}`).digest("hex")).join("\n");
  }

  private static shorteningOf(host: MessageChangeHost, preparer: IMessagePreparer, log: RecordingLog | null = null,
    room: DiskRoom = new DiskRoom(host.context.dataDirectory, 0)): MessageShortening {
    return new MessageShortening(host.connection, new StoredValues(), new LightCopies(host.connection, host.context.messageTable), room, log,
      new StepPace(new RecordedRests()), () => preparer);
  }

  private static async runAsync(host: MessageChangeHost, preparer: IMessagePreparer, log: RecordingLog | null = null, room?: DiskRoom): Promise<void> {
    const shortening = MessageShorteningTests.shorteningOf(host, preparer, log, room);
    shortening.start();
    await shortening.whenEndedAsync();
  }

  private static async readRowAsync(host: MessageChangeHost, id: string): Promise<string> {
    const [row] = await host.connection.queryAsync(new SqlQuery("SELECT status || ' ' || createdAt || ' ' || updatedAt AS json FROM messages WHERE id = ?", [id]));
    Assert.isDefined(row);
    return row.readString(Resources.jsonColumn);
  }

  private static async readWholeAsync(host: MessageChangeHost): Promise<string> {
    const records = await host.connection.queryAsync(new SqlQuery("SELECT json FROM messages ORDER BY sequence"));
    return (await host.connection.runInTransactionAsync(t => new StoredValues().expandAsync(records, t))).map(t => t.readString(Resources.jsonColumn)).join();
  }

  private static async countMarksAsync(host: MessageChangeHost): Promise<number> {
    const [record] = await host.connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageContentUses WHERE contentId = 0"));
    Assert.isDefined(record);
    return record.readInteger(Resources.countColumn);
  }
}
