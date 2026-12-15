/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mock } from "node:test";

import { ChangeOperation, DataException } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeEntity, MessageChangeCut, Resources } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageDetail } from "@noldova/teamrun.protocol";

import { MessageChangeHost } from "../fixtures/message-change-host.fixture.js";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { StatementTrap } from "../fixtures/statement-trap.fixture.js";

@TestClass
export class MessageChangeCutTests {
  @TestMethod
  public async cutsOnlyTheCopiesOfMessagesThatCanStillBeRead(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await host.saveAsync("kept", 0, MessageChangeHost.jsonOf("kept", "Now"));
    await host.saveAsync("malformed", 1, "{\"id\":");
    await host.saveAsync("deep", 5, MessageChangeHost.jsonOf("deep").replace("\"payload\":null", `"payload":${MessageChangeHost.DEEP}`));
    await host.saveAsync("incomplete", 2, "{}");
    await host.saveAsync("other", 3, MessageChangeHost.jsonOf("another"));
    await host.saveAsync("unfinished", 4, MessageChangeHost.jsonOf("unfinished").replace("\"Completed\"", "\"Running\""));
    for (const id of ["kept", "deep", "malformed", "incomplete", "other", "unfinished", "gone"])
      await host.copyAsync(id);
    await host.copyAsync("kept", ChangeOperation.Update);
    await host.copyAsync("kept", ChangeOperation.Delete);
    await host.context.database.changeFeed.appendAsync(ChangeEntity.Chat, "kept", ChangeOperation.Insert, "{\"title\":\"Chat\"}");
    await host.oweAsync();
    const cut = new MessageChangeCut(host.connection);

    const isDone = await cut.runAsync(new AbortController().signal);

    Assert.isTrue(isDone);
    Assert.areEqual([
      `kept Insert ${MessageChangeHost.idOf("kept")}`,
      `deep Insert ${MessageChangeHost.idOf("deep")}`,
      ...["malformed", "incomplete", "other", "unfinished", "gone"].map(t => `${t} Insert ${MessageChangeHost.jsonOf(t)}`),
      `kept Update ${MessageChangeHost.idOf("kept")}`,
      `kept Delete ${MessageChangeHost.jsonOf("kept")}`,
      "kept Insert {\"title\":\"Chat\"}"
    ].join("\n"), (await host.readFeedAsync()).join("\n"));
    Assert.areEqual(5, cut.keptCount);
    Assert.areEqual(Resources.vacuumWork, await host.readOwedAsync());
  }

  @TestMethod
  public async keepsTheCopyOfAMessageWhoseWaitingStepCannotBeRead(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const step = JSON.stringify(new MessageDetail(1, DetailKind.Text, "More", null, "t").toJson());
    await host.saveAsync("broken", 0);
    await host.saveAsync("whole", 1);
    await host.connection.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep, [1, "{}", "t", "broken"]));
    await host.connection.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep, [1, step, "t", "whole"]));
    await host.copyAsync("broken");
    await host.copyAsync("whole");
    await host.oweAsync();
    const cut = new MessageChangeCut(host.connection);

    await cut.runAsync(new AbortController().signal);

    Assert.areEqual(`broken Insert ${MessageChangeHost.jsonOf("broken")}\nwhole Insert ${MessageChangeHost.idOf("whole")}`, (await host.readFeedAsync()).join("\n"));
    Assert.areEqual(1, cut.keptCount);
  }

  @TestMethod
  public async stopsBetweenStepsAndTheNextRunCarriesOnWithTheMessagesAsTheyAreThen(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const count = Resources.indexStepRows + 2;
    for (let i = 1; i <= count; i++) {
      await host.saveAsync(`m${i}`, i);
      await host.copyAsync(`m${i}`);
    }
    await host.oweAsync();
    const stop = new AbortController();
    let isDone = true;
    {
      using _ = new StatementTrap(host.connection, t => {
        stop.abort();
        return t;
      });
      isDone = await new MessageChangeCut(host.connection).runAsync(stop.signal);
    }
    const position = await host.readPositionAsync();
    const owed = await host.readOwedAsync();
    const between = (await host.readFeedAsync()).filter(t => t.includes("details")).length;
    await host.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [`m${count}`]));
    await host.connection.executeAsync(new SqlQuery("UPDATE messages SET json = ? WHERE id = ?", [MessageChangeHost.jsonOf(`m${count - 1}`, "Edited"), `m${count - 1}`]));

    Assert.isTrue(await new MessageChangeCut(host.connection).runAsync(new AbortController().signal));

    Assert.isFalse(isDone);
    Assert.areEqual(`${Resources.changesWork},${Resources.vacuumWork}`, owed);
    Assert.isTrue((position ?? 0) > 0 && (position ?? 0) < count, String(position));
    Assert.areEqual(count - (position ?? 0), between);
    Assert.areEqual(`m${count} Insert ${MessageChangeHost.jsonOf(`m${count}`)}`, (await host.readFeedAsync()).filter(t => t.includes("details")).join("\n"));
    Assert.isNull(await host.readPositionAsync());
  }

  @TestMethod
  public async takesACopyLargerThanAStepsBytesOnItsOwn(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    for (let i = 1; i <= 3; i++) {
      const json = MessageChangeHost.jsonOf(`m${i}`, "x".repeat(Resources.indexStepBytes));
      await host.saveAsync(`m${i}`, i, json);
      await host.copyAsync(`m${i}`, ChangeOperation.Insert, json);
    }
    await host.oweAsync();
    const ends: number[] = [];
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.cutMessageChanges)
          ends.push(Number(t.parameters[1]));
        return t;
      });
      Assert.isTrue(await new MessageChangeCut(host.connection).runAsync(new AbortController().signal));
    }

    Assert.areEqual("1,2,3", ends.join());
    Assert.areEqual([1, 2, 3].map(t => `m${t} Insert ${MessageChangeHost.idOf(`m${t}`)}`).join("\n"), (await host.readFeedAsync()).join("\n"));
  }

  @TestMethod
  public async owesNothingWhenEveryChangeHoldsOnlyAnIdAndDoesNothingWhenNothingIsOwed(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await host.saveAsync("m1", 1);
    await host.copyAsync("m1", ChangeOperation.Insert, MessageChangeHost.idOf("m1"));
    await host.copyAsync("m1", ChangeOperation.Delete);
    await host.oweAsync();
    using trap = new StatementTrap(host.connection);

    Assert.isTrue(await new MessageChangeCut(host.connection).runAsync(new AbortController().signal));

    Assert.areEqual(0, trap.count(Resources.selectMessageChangeStepRows));
    Assert.areEqual("", await host.readOwedAsync());
  }

  @TestMethod
  public async theReclaimCutsTheCopiesThenGivesTheirSpaceBackAndLogsTheOnesItKept(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync(log);
    const large = MessageChangeHost.jsonOf("m1", "x".repeat(Resources.indexStepBytes));
    await host.saveAsync("m1", 1);
    await host.copyAsync("m1", ChangeOperation.Insert, large);
    await host.saveAsync("m2", 2, "{}");
    await host.copyAsync("m2");
    await host.oweAsync();
    const pages = await MessageChangeCutTests.countPagesAsync(host);

    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();

    Assert.areEqual([`m1 Insert ${MessageChangeHost.idOf("m1")}`, `m2 Insert ${MessageChangeHost.jsonOf("m2")}`].join("\n"), (await host.readFeedAsync()).join("\n"));
    Assert.isTrue(await MessageChangeCutTests.countPagesAsync(host) < pages / 2, `${pages}`);
    Assert.areEqual("", await host.readOwedAsync());
    Assert.areEqual(Resources.formatMessageChangesKept(1), log.lines.join("|"));
  }

  @TestMethod
  public async theReclaimLogsACopyKeptOnlyBecauseItsMessageIsGone(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync(log);
    await host.copyAsync("gone");
    await host.copyAsync("gone", ChangeOperation.Update);
    await host.oweAsync();

    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();

    Assert.areEqual(["Insert", "Update"].map(t => `gone ${t} ${MessageChangeHost.jsonOf("gone")}`).join("\n"), (await host.readFeedAsync()).join("\n"));
    Assert.areEqual("", await host.readOwedAsync());
    Assert.areEqual(Resources.formatMessageChangesKept(1), log.lines.join("|"));
  }

  @TestMethod
  public async aFullDiskKeepsEveryCopyAndTheNextReclaimCarriesOn(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync(log);
    await host.saveAsync("m1", 1);
    await host.copyAsync("m1");
    await host.oweAsync();
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.advanceMessageChanges)
          throw new DataException("The disk is full.");
        return t;
      });
      host.context.reclaimOwedSpace();
      await host.context.whenReclaimedAsync();
    }
    const kept = (await host.readFeedAsync()).join();
    const owed = `${await host.readOwedAsync()} ${await host.readPositionAsync()}`;

    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();

    Assert.areEqual(`m1 Insert ${MessageChangeHost.jsonOf("m1")}`, kept);
    Assert.areEqual(`${Resources.changesWork} 0`, owed);
    Assert.areEqual(`m1 Insert ${MessageChangeHost.idOf("m1")}`, (await host.readFeedAsync()).join());
    Assert.areEqual("", await host.readOwedAsync());
    Assert.areEqual(Resources.formatMessageChangesNotCut("DataException"), log.lines.join("|"));
  }

  @TestMethod
  public async aFailureThatIsNotTheMessagesIsNotTakenForAnUnreadableMessage(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const [record] = await host.connection.queryAsync(new SqlQuery("SELECT 'm1' AS id"));
    Assert.isDefined(record);

    Assert.throws(() => MessageChangeCut.isReadable(record), DataException);
  }

  @TestMethod
  public async aFaultInReadingAMessageIsNotTakenForAnUnreadableMessage(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const [record] = await host.connection.queryAsync(new SqlQuery("SELECT 'm1' AS id, ? AS json", [MessageChangeHost.jsonOf("m1")]));
    Assert.isDefined(record);
    const reading = mock.method(Message, "fromJson", (): Message => {
      throw new TypeError("A fault");
    });

    try {
      Assert.throws(() => MessageChangeCut.isReadable(record), TypeError);
    }
    finally {
      reading.mock.restore();
    }
    Assert.isTrue(MessageChangeCut.isReadable(record));
  }

  private static async countPagesAsync(host: MessageChangeHost): Promise<number> {
    const [row] = await host.connection.queryAsync(new SqlQuery("SELECT page_count AS count FROM pragma_page_count()"));
    return row?.readInteger("count") ?? 0;
  }
}
