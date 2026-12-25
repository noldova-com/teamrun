/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { mock } from "node:test";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AttachmentStore, ChatsService, DatabaseContext, DraftsService, HeldDatabases, Resources as CoreResources } from "@noldova/teamrun.core";
import {
  ChatCreateParams,
  DetailKind,
  EventName,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { DailyBackupRepair } from "@noldova/teamrun.runtime";

import { RecordingEventSink } from "../fixtures/recording-event-sink.fixture.js";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class DailyBackupRepairTests {
  @TestMethod
  @TestData(false, 1)
  @TestData(true, 0)
  public async bringsBackWhatTheOlderBackupHolds(isLostBefore: boolean, expected: number): Promise<void> {
    using directory = new TemporaryDirectory();
    const older = join(directory.path, "older.sqlite");
    await using context = await DatabaseContext.openAsync(directory.path);
    const log = new RecordingLog();
    const chats = new ChatsService(context, new DraftsService(context, new AttachmentStore(directory.path), log), log);
    const chat = await chats.createAsync(new ChatCreateParams(null, null));
    const reply = new Message("reply-1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Command, "ran", { output: "line ".repeat(800) }, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t");
    await context.messageTable.runInTransactionAsync(t => context.messageTable.insertAsync(reply, JSON.stringify(reply.toJson()), t));
    await context.messageShortening.whenEndedAsync();
    const connection = context.database.connection;
    const lose = new SqlQuery("DELETE FROM messageContents");
    if (isLostBefore)
      await connection.executeAsync(lose);
    await connection.executeAsync(new SqlQuery("VACUUM INTO ?", [older]));
    await connection.executeAsync(lose);
    const events = new RecordingEventSink();
    const repair = new DailyBackupRepair(context, events);
    const found = spawnSync(process.execPath, ["-e", repair.script, join(directory.path, CoreResources.databaseFileName), older], { encoding: "utf8" });

    await repair.repairAsync(older, found.stdout, new AbortController().signal);

    const [record] = await connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageContents"));
    Assert.areEqual("", found.stderr);
    Assert.areEqual(expected, events.events.filter(t => t.name === EventName.StateResyncRequested).length);
    Assert.areEqual(expected, record?.readInteger(CoreResources.countColumn));
  }

  @TestMethod
  public async holdsTheOlderBackupOnlyWhileItIsRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    const older = join(directory.path, "older.sqlite");
    await using context = await DatabaseContext.openAsync(directory.path);
    await context.database.connection.executeAsync(new SqlQuery("VACUUM INTO ?", [older]));
    const held: boolean[] = [];
    const bringBack = mock.method(context, "bringBackValuesAsync", async () => {
      held.push(HeldDatabases.includes(older));
      return 0;
    });

    await new DailyBackupRepair(context, new RecordingEventSink()).repairAsync(older, "", new AbortController().signal);

    Assert.areEqual(1, bringBack.mock.callCount());
    Assert.areEqual("true,false", [...held, HeldDatabases.includes(older)].join());
  }
}
