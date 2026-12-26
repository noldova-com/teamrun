/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataException } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DiskRoom, DiskRoomException, MessageCompaction, Resources, StoredValues, UnflushedTransaction } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

import { MessageChangeHost } from "../fixtures/message-change-host.fixture.js";
import { RecordedRests } from "../fixtures/recorded-rests.fixture.js";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { ShrinkingDiskRoom } from "../fixtures/shrinking-disk-room.fixture.js";
import { StatementTrap } from "../fixtures/statement-trap.fixture.js";

@TestClass
export class MessageCompactionTests {
  private static readonly TIME: string = "2026-12-21T00:00:00.000Z";
  private static readonly SEVERAL_STEPS: number = 24;
  private static readonly OUTPUT: string = Array.from({ length: 200 }, (_, i) => `line ${i} of the build output`).join("\n");

  @TestMethod
  public async compactsEachSettledMessageOnceAndReadsItBackAsItWas(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const long = MessageCompactionTests.jsonOf("long");
    const running = MessageCompactionTests.jsonOf("running");
    await host.saveAsync("long", 1, long);
    await host.saveAsync("short", 2);
    await host.saveAsync("running", 3, running);
    await host.connection.executeAsync(new SqlQuery("UPDATE messages SET status = ? WHERE id = 'running'", [MessageStatus.Running]));
    await host.saveAsync("malformed", 4, "{\"id\":");
    await MessageCompactionTests.oweAsync(host);
    const compaction = MessageCompactionTests.compactionOf(host);

    Assert.isTrue(await compaction.runAsync(new AbortController().signal));

    const [first, ...others] = await host.readMessagesAsync();
    Assert.isDefined(first);
    Assert.isTrue(StoredValues.isStored(first));
    Assert.isTrue(first.length < long.length / 2);
    Assert.areEqual([MessageChangeHost.jsonOf("short"), running, "{\"id\":"].join("\n"), others.join("\n"));
    Assert.areEqual([long, MessageChangeHost.jsonOf("short"), running, "{\"id\":"].join("\n"), (await MessageCompactionTests.readWholeAsync(host)).join("\n"));
    Assert.areEqual(1, compaction.unreadableCount);
    Assert.areEqual(1, await MessageCompactionTests.countAsync(host, "messageContents"));
    Assert.areEqual(Resources.vacuumWork, await host.readOwedAsync());
  }

  @TestMethod
  public async leavesAReplyWholeWhoseSubAgentRuns(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const long = MessageCompactionTests.jsonOf("long");
    await host.saveAsync("long", 1, long);
    await host.connection.executeAsync(new SqlQuery("INSERT INTO messageFacts (messageId, chatId, sequence, isFinished, hasUsage, hasAttachments, hasPlan, "
      + "hasSubAgent, hasRunningSubAgent, hasWrites) SELECT id, chatId, sequence, 1, 0, 0, 0, 1, 1, 0 FROM messages"));
    await MessageCompactionTests.oweAsync(host);

    Assert.isTrue(await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal));

    Assert.areEqual(long, (await host.readMessagesAsync()).join());
  }

  @TestMethod
  public async leavesAMarkedMessageToTheWorkerAndTakesTheOthers(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const marked = MessageCompactionTests.jsonOf("marked");
    await host.saveAsync("marked", 1, marked);
    await host.saveAsync("old", 2, MessageCompactionTests.jsonOf("old"));
    await host.connection.executeAsync(new SqlQuery(Resources.markUnshortened, ["marked"]));
    await MessageCompactionTests.oweAsync(host);

    Assert.isTrue(await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal));

    const [first, second] = await host.readMessagesAsync();
    Assert.areEqual(marked, first);
    Assert.isTrue(Object.isString(second) && StoredValues.isStored(second));
    Assert.areEqual(2, await MessageCompactionTests.countAsync(host, "messageContentUses"));
    Assert.areEqual(Resources.vacuumWork, await host.readOwedAsync());
  }

  @TestMethod
  public async saysInTheLogHowManyMessagesItCouldNotReadAndKeptWhole(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync(log);
    await host.saveAsync("long", 1, MessageCompactionTests.jsonOf("long"));
    await host.saveAsync("malformed", 2, "{\"id\":");
    await MessageCompactionTests.oweAsync(host);

    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();

    Assert.isTrue(log.lines.includes(Resources.formatMessagesKeptWhole(1)), log.lines.join("|"));
    Assert.areEqual("{\"id\":", (await host.readMessagesAsync()).at(-1));
  }

  @TestMethod
  @TestData("nested deeper than it reads", `{"a":`.repeat(70) + "1" + "}".repeat(70))
  @TestData("a number JavaScript writes another way", "1.0")
  @TestData("a name twice", "{\"a\":1,\"a\":2}")
  @TestData("an escape JavaScript doesn't write", "\"\\u0041\"")
  public async keepsAnOldMessageAsItIsWhenItWouldNotReadBackTheSame(_: string, odd: string): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const json = MessageCompactionTests.jsonOf("m1").replace("\"payload\":{", `"payload":{"odd":${odd},`);
    await host.saveAsync("m1", 1, json);
    await host.saveAsync("m2", 2, MessageCompactionTests.jsonOf("m2"));
    await MessageCompactionTests.oweAsync(host);

    await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal);

    const [kept, other] = await host.readMessagesAsync();
    Assert.areEqual(json, kept);
    Assert.isTrue(Object.isString(other) && StoredValues.isStored(other));
    Assert.areEqual(1, await MessageCompactionTests.countAsync(host, "messageContents"));
    Assert.areEqual(1, await MessageCompactionTests.countAsync(host, "messageContentUses"));
  }

  @TestMethod
  public async endsAtOnceWhenNoCompactionIsOwed(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const long = MessageCompactionTests.jsonOf("long");
    await host.saveAsync("long", 1, long);
    await host.connection.executeAsync(new SqlQuery("DELETE FROM owedReclaims"));

    Assert.isTrue(await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal));

    Assert.areEqual(long, (await host.readMessagesAsync()).join("\n"));
  }

  @TestMethod
  public async stopsBetweenStepsAndTheNextRunCarriesOnFromWhereItStopped(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const ids = MessageCompactionTests.idsOf(MessageCompactionTests.SEVERAL_STEPS);
    const whole = await MessageCompactionTests.saveAllAsync(host, ids);
    await MessageCompactionTests.oweAsync(host);
    const stop = new AbortController();
    let isDone = true;
    {
      using _ = new StatementTrap(host.connection, t => {
        stop.abort();
        return t;
      });
      isDone = await MessageCompactionTests.compactionOf(host).runAsync(stop.signal);
    }
    const position = await MessageCompactionTests.readPositionAsync(host);
    const between = (await host.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length;

    Assert.isTrue(await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal));

    Assert.isFalse(isDone);
    Assert.isTrue(position > 0 && position < ids.length, String(position));
    Assert.areEqual(position, between);
    Assert.areEqual(ids.length, (await host.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length);
    Assert.areEqual(whole.join("\n"), (await MessageCompactionTests.readWholeAsync(host)).join("\n"));
    Assert.areEqual(ids.length, await MessageCompactionTests.countAsync(host, "messageContents"));
    Assert.areEqual(Resources.vacuumWork, await host.readOwedAsync());
  }

  @TestMethod
  public async leavesTheMessagesWholeOnANearlyFullDiskAndTheNextRunCarriesOn(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const whole = await MessageCompactionTests.saveAllAsync(host, MessageCompactionTests.idsOf(3));
    await MessageCompactionTests.oweAsync(host);
    const signal = new AbortController().signal;

    const exception = await Assert.throwsAsync(() => MessageCompactionTests.compactionOf(host, Number.MAX_SAFE_INTEGER).runAsync(signal), DiskRoomException);
    const between = (await host.readMessagesAsync()).join("\n");
    const owed = await host.readOwedAsync();
    const isDone = await MessageCompactionTests.compactionOf(host, 0).runAsync(signal);

    const reason = Resources.formatDatabaseFailure(exception);
    Assert.isTrue(/^the disk has \d+ MB free, and storing them needs \d+ MB left free$/.test(reason), reason);
    Assert.areEqual(whole.join("\n"), between);
    Assert.areEqual(Resources.compactWork, owed);
    Assert.isTrue(isDone);
    Assert.areEqual(3, (await host.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length);
    Assert.areEqual(whole.join("\n"), (await MessageCompactionTests.readWholeAsync(host)).join("\n"));
  }

  @TestMethod
  public async stopsBeforeTheStepThatFindsTheDiskNearlyFullAndTheNextRunCarriesOn(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const ids = MessageCompactionTests.idsOf(MessageCompactionTests.SEVERAL_STEPS);
    const whole = await MessageCompactionTests.saveAllAsync(host, ids);
    await MessageCompactionTests.oweAsync(host);
    const signal = new AbortController().signal;
    const room = new ShrinkingDiskRoom(host.context.dataDirectory, 1);

    await Assert.throwsAsync(() => new MessageCompaction(host.connection, new StoredValues(), room, RecordedRests.pace()).runAsync(signal), DiskRoomException);
    const position = await MessageCompactionTests.readPositionAsync(host);
    const between = (await host.readMessagesAsync()).map(t => StoredValues.isStored(t));
    const isDone = await MessageCompactionTests.compactionOf(host).runAsync(signal);

    Assert.isTrue(position > 0 && position < ids.length, String(position));
    Assert.areEqual(ids.map((_, i) => i < position).join(), between.join());
    Assert.isTrue(isDone);
    Assert.areEqual(ids.length, (await host.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length);
    Assert.areEqual(whole.join("\n"), (await MessageCompactionTests.readWholeAsync(host)).join("\n"));
  }

  @TestMethod
  public async aStepThatFailsHalfWayLeavesItsMessagesAsTheyWereAndStoresNothing(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync(log);
    const ids = MessageCompactionTests.idsOf(3);
    const whole = await MessageCompactionTests.saveAllAsync(host, ids);
    await MessageCompactionTests.oweAsync(host);
    let writes = 0;
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.compactMessage && ++writes === 2)
          throw new DataException("The disk is full.");
        return t;
      });
      host.context.reclaimOwedSpace();
      await host.context.whenReclaimedAsync();
    }
    const kept = (await host.readMessagesAsync()).join("\n");
    const owed = `${await host.readOwedAsync()} ${await MessageCompactionTests.readPositionAsync(host)}`;
    const stored = await MessageCompactionTests.countAsync(host, "messageContents") + await MessageCompactionTests.countAsync(host, "messageContentUses");

    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();

    Assert.areEqual(whole.join("\n"), kept);
    Assert.areEqual(`${Resources.compactWork} 0`, owed);
    Assert.areEqual(0, stored);
    Assert.areEqual(Resources.formatMessagesNotCompacted("DataException"), log.lines.join("|"));
    Assert.areEqual(ids.length, (await host.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length);
    Assert.areEqual(whole.join("\n"), (await MessageCompactionTests.readWholeAsync(host)).join("\n"));
    Assert.areEqual(String.empty, await host.readOwedAsync());
  }

  @TestMethod
  @TestData("closed")
  @TestData("killed")
  public async anAppThatEndsDuringTheCompactionLosesNoMessageAndTheNextStartFinishesIt(way: string): Promise<void> {
    const timer = new ManualTimer();
    await using host = await MessageChangeHost.createAsync(null, timer);
    const ids = MessageCompactionTests.idsOf(MessageCompactionTests.SEVERAL_STEPS);
    const whole = await MessageCompactionTests.saveAllAsync(host, ids);
    await MessageCompactionTests.oweAsync(host);
    const resting = timer.delayed;
    host.context.reclaimOwedSpace();
    await resting;
    if (way === "closed")
      await host.context[Symbol.asyncDispose]();

    await using next = await host.openCopyAsync();
    const between = (await MessageCompactionTests.readWholeAsync(next)).join("\n");
    const owed = await next.readOwedAsync();
    const position = await MessageCompactionTests.readPositionAsync(next);
    const stored = (await next.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length;
    next.context.reclaimOwedSpace();
    await next.context.whenReclaimedAsync();

    Assert.areEqual(whole.join("\n"), between);
    Assert.areEqual(`${Resources.compactWork},${Resources.vacuumWork}`, owed);
    Assert.isTrue(position > 0 && position < ids.length, String(position));
    Assert.areEqual(position, stored);
    Assert.areEqual(ids.length, (await next.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length);
    Assert.areEqual(whole.join("\n"), (await MessageCompactionTests.readWholeAsync(next)).join("\n"));
    Assert.areEqual(String.empty, await next.readOwedAsync());
  }

  @TestMethod
  public async compactsWithoutWaitingForTheDiskAndRecordsTheEndWithAFlush(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await MessageCompactionTests.saveAllAsync(host, MessageCompactionTests.idsOf(1));
    await MessageCompactionTests.oweAsync(host);
    const marked: string[] = [];
    using _ = new StatementTrap(host.connection, (t, transaction) => {
      if ([Resources.compactMessage, Resources.forgetReclaim].includes(t.text))
        marked.push(`${t.text === Resources.compactMessage ? "step" : "end"} ${!Object.isNull(transaction) && UnflushedTransaction.isMarked(transaction)}`);
      return t;
    });

    await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal);

    Assert.areEqual("step true,end false", marked.join());
  }

  @TestMethod
  public async aMessageSavedRightAfterAStepStillWaitsForTheDisk(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const ids = MessageCompactionTests.idsOf(MessageCompactionTests.SEVERAL_STEPS);
    await MessageCompactionTests.saveAllAsync(host, ids);
    await MessageCompactionTests.oweAsync(host);
    const saves: Promise<string>[] = [];
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.compactMessage && saves.length === 0)
          saves.push(host.connection.runInTransactionAsync(async save => {
            const [owed] = await save.queryAsync(new SqlQuery(Resources.selectOwedCompaction));
            await save.executeAsync(new SqlQuery("UPDATE messages SET updatedAt = ? WHERE id = 'm1'", [MessageCompactionTests.TIME]));
            const position = owed?.readInteger(Resources.positionColumn) ?? 0;
            return `${position > 0 && position < ids.length} ${UnflushedTransaction.isMarked(save)}`;
          }));
        return t;
      });
      await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal);
    }

    Assert.areEqual("true false", (await Promise.all(saves)).join());
  }

  @TestMethod
  public async compactsAMessageThatComesBetweenItsLastStepAndTheEnd(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const whole = await MessageCompactionTests.saveAllAsync(host, MessageCompactionTests.idsOf(1));
    await MessageCompactionTests.oweAsync(host);
    const late = MessageCompactionTests.jsonOf("late");
    const saves: Promise<void>[] = [];
    let reads = 0;
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.selectCompactionStepRows && ++reads === 2)
          saves.push(host.saveAsync("late", 2, late));
        return t;
      });
      Assert.isTrue(await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal));
    }
    await Promise.all(saves);

    Assert.areEqual(1, saves.length);
    Assert.areEqual(2, (await host.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length);
    Assert.areEqual([...whole, late].join("\n"), (await MessageCompactionTests.readWholeAsync(host)).join("\n"));
    Assert.areEqual(Resources.vacuumWork, await host.readOwedAsync());
  }

  @TestMethod
  public async aPowerLossUndoesAWholeStepOrNoneAndEveryMessageReadsAsItWas(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const ids = MessageCompactionTests.idsOf(3);
    const whole = await MessageCompactionTests.saveAllAsync(host, ids);
    await MessageCompactionTests.oweAsync(host);
    await host.connection.queryAsync(new SqlQuery("PRAGMA wal_checkpoint(TRUNCATE)"));
    await MessageCompactionTests.compactionOf(host).runAsync(new AbortController().signal);
    const frames = host.countLogFrames();
    const left = new Set<string>();

    for (let frame = 0; frame < frames; frame++) {
      await using after = await host.openCopyAsync(frame);
      const stored = (await after.readMessagesAsync()).filter(t => StoredValues.isStored(t)).length;
      left.add(`${stored} ${await after.readOwedAsync()} ${await MessageCompactionTests.readPositionAsync(after)}, ${await after.readKeptValuesAsync()}`);
      Assert.areEqual(whole.join("\n"), (await MessageCompactionTests.readWholeAsync(after)).join("\n"));
    }

    Assert.areEqual([`0 ${Resources.compactWork} 0, 0 values, 0 uses: `, `3 ${Resources.compactWork},${Resources.vacuumWork} 3, 3 values, 3 uses: m1,m2,m3`].join("|"),
      [...left].join("|"));
  }

  private static compactionOf(host: MessageChangeHost, reserve?: number): MessageCompaction {
    return new MessageCompaction(host.connection, new StoredValues(), new DiskRoom(host.context.dataDirectory, reserve), RecordedRests.pace());
  }

  private static jsonOf(id: string): string {
    return JSON.stringify(new Message(id, "c1", 0, MessageAuthor.Provider, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Text, "Built it.", null, MessageCompactionTests.TIME),
      new MessageDetail(1, DetailKind.Command, "npm run build", { output: `${id}\n${MessageCompactionTests.OUTPUT}` }, MessageCompactionTests.TIME)
    ], new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
    MessageCompactionTests.TIME, MessageCompactionTests.TIME, MessageCompactionTests.TIME).toJson());
  }

  private static idsOf(count: number): readonly string[] {
    return Array.from({ length: count }, (_, i) => `m${i + 1}`);
  }

  private static async saveAllAsync(host: MessageChangeHost, ids: readonly string[]): Promise<readonly string[]> {
    await host.saveAllAsync(ids, t => MessageCompactionTests.jsonOf(t));
    return ids.map(t => MessageCompactionTests.jsonOf(t));
  }

  private static async oweAsync(host: MessageChangeHost): Promise<void> {
    await host.connection.executeAsync(new SqlQuery(Resources.oweCompaction));
  }

  private static async readPositionAsync(host: MessageChangeHost): Promise<number> {
    const [owed] = await host.connection.queryAsync(new SqlQuery(Resources.selectOwedCompaction));
    Assert.isDefined(owed);
    return owed.readInteger(Resources.positionColumn);
  }

  private static async readWholeAsync(host: MessageChangeHost): Promise<readonly string[]> {
    const records = await host.connection.queryAsync(new SqlQuery("SELECT json FROM messages ORDER BY sequence"));
    const whole = await host.connection.runInTransactionAsync(t => new StoredValues().expandAsync(records, t));
    return whole.map(t => t.readString(Resources.jsonColumn));
  }

  private static async countAsync(host: MessageChangeHost, table: string): Promise<number> {
    const [record] = await host.connection.queryAsync(new SqlQuery(`SELECT count(*) AS count FROM ${table}`));
    Assert.isDefined(record);
    return record.readInteger(Resources.countColumn);
  }
}
