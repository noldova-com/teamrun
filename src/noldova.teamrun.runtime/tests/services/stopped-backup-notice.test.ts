/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DailyBackupStatus, HeldBackup } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DatabaseContext, StoppedBackupStore } from "@noldova/teamrun.core";
import { Resources, StoppedBackupNotice, WrittenTimes } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";
import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class StoppedBackupNoticeTests {
  public static readonly since: string = new Date(2026, 11, 20, 17, 20).toISOString();
  public static readonly later: string = new Date(2026, 11, 28, 17, 20).toISOString();

  @TestMethod
  public async tellsOnceSinceWhenNoBackupIsMadeAndAgainOnlyForALaterStop(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase();
    await using data = await DatabaseContext.openAsync(directory.path);
    const context = new RecordingPartContext("/module", database);
    const counts: number[] = [];
    {
      using notice = noticeOf(context, data);
      for (const since of [null, StoppedBackupNoticeTests.since, StoppedBackupNoticeTests.since]) {
        answer(context, since, ["a", null, "b"]);
        await notice.refreshAsync();
        counts.push(context.shownNotices().length);
      }
      const [shown] = context.shownNotices();
      Assert.areEqual("teamrun.backupsStopped|No new backups are made|The last backup is from Dec 20, 2026, 5:20 PM. 3 older backups are kept, since they have saved data "
        + "that is missing now. New backups are made again once you let them go.", [shown?.kind.text, shown?.title, shown?.text].join("|"));
      Assert.areEqual("Let them go teamrun.letBackupsGo|Show in folder teamrun.showKeptBackup",
        shown?.actions.map(t => `${t.title} ${t.command.name.text}`).join("|"));
      answer(context, null, []);
      await notice.refreshAsync();
      counts.push(context.shownNotices().length);
    }
    using next = noticeOf(context, data);
    for (const since of [StoppedBackupNoticeTests.since, StoppedBackupNoticeTests.later]) {
      answer(context, since, ["a"]);
      await next.refreshAsync();
      counts.push(context.shownNotices().length);
    }

    Assert.areEqual("0,1,1,0,0,1", counts.join());
  }

  @TestMethod
  public async offersOnlyTheFolderWhenNoBackupCanBeLetGoAndTellsAfterEachChange(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase();
    await using data = await DatabaseContext.openAsync(directory.path);
    const context = new RecordingPartContext("/module", database);
    const notice = noticeOf(context, data);
    answer(context, StoppedBackupNoticeTests.since, [null, null, null]);

    context.dailyBackup.raiseChanged();
    await notice.refreshAsync();
    notice[Symbol.dispose]();
    answer(context, StoppedBackupNoticeTests.later, [null]);
    context.dailyBackup.raiseChanged();

    const [shown] = context.shownNotices();
    Assert.areEqual(1, context.shownNotices().length);
    Assert.areEqual("The last backup is from Dec 20, 2026, 5:20 PM. 3 older backups are kept, since they couldn't be compared with it.", shown?.text);
    Assert.areEqual("Show in folder", shown?.actions.map(t => t.title).join());
  }

  @TestMethod
  public async logsANoticeDesktopRefusesAndTellsTheNextTime(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase();
    await using data = await DatabaseContext.openAsync(directory.path);
    const context = new RecordingPartContext("/module", database);
    using notice = noticeOf(context, data);
    answer(context, StoppedBackupNoticeTests.since, ["a"]);
    context.notificationFailure = new TypeError("refused");

    await notice.refreshAsync();
    const refused = context.shownNotices().length;
    context.notificationFailure = null;
    await notice.refreshAsync();

    Assert.areEqual(Resources.formatNoticeNotPosted("teamrun.backupsStopped", "TypeError"), context.lines.join());
    Assert.areEqual("0,1", [refused, context.shownNotices().length].join());
  }
}

function noticeOf(context: RecordingPartContext, data: DatabaseContext): StoppedBackupNotice {
  return new StoppedBackupNotice(context, context.dailyBackup, new StoppedBackupStore(data), new WrittenTimes(new DeclaredSettings()));
}

function answer(context: RecordingPartContext, stoppedSince: string | null, ids: readonly (string | null)[]): void {
  context.dailyBackup.answer("readStatusAsync", () => Promise.resolve(new DailyBackupStatus(null, null, null, null,
    ids.map(t => new HeldBackup(t, StoppedBackupNoticeTests.since, 1, "/data/backups/a.sqlite")), stoppedSince)));
}
