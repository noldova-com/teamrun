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
  private static readonly since: string = new Date(2026, 11, 20, 17, 20).toISOString();
  private static readonly later: string = new Date(2026, 11, 28, 17, 20).toISOString();

  @TestMethod
  public async tellsOnceSinceWhenNoBackupIsMadeAndAgainOnlyForALaterStop(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase();
    await using data = await DatabaseContext.openAsync(directory.path);
    const context = new RecordingPartContext("/module", database);
    const counts: number[] = [];
    {
      using notice = StoppedBackupNoticeTests.noticeOf(context, data);
      for (const since of [null, StoppedBackupNoticeTests.since, StoppedBackupNoticeTests.since]) {
        StoppedBackupNoticeTests.answer(context, since, ["a", null, "b"]);
        await notice.refreshAsync();
        counts.push(context.shownNotices().length);
      }
      const [shown] = context.shownNotices();
      Assert.areEqual("teamrun.backupsStopped|No new backups are made|3 older backups have saved data that is missing now, so they are kept. "
        + "Let them go to get new backups again. The last backup is from Dec 20, 2026, 5:20 PM.", [shown?.kind.text, shown?.title, shown?.text].join("|"));
      Assert.areEqual("Let them go teamrun.letBackupsGo|Show in folder teamrun.showKeptBackup",
        shown?.actions.map(t => `${t.title} ${t.command.name.text}`).join("|"));
      StoppedBackupNoticeTests.answer(context, null, []);
      await notice.refreshAsync();
      counts.push(context.shownNotices().length);
    }
    using next = StoppedBackupNoticeTests.noticeOf(context, data);
    for (const since of [StoppedBackupNoticeTests.since, StoppedBackupNoticeTests.later]) {
      StoppedBackupNoticeTests.answer(context, since, ["a"]);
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
    const notice = StoppedBackupNoticeTests.noticeOf(context, data);
    StoppedBackupNoticeTests.answer(context, StoppedBackupNoticeTests.since, [null, null, null]);

    context.dailyBackup.raiseChanged();
    await notice.refreshAsync();
    notice[Symbol.dispose]();
    StoppedBackupNoticeTests.answer(context, StoppedBackupNoticeTests.later, [null]);
    context.dailyBackup.raiseChanged();

    const [shown] = context.shownNotices();
    Assert.areEqual(1, context.shownNotices().length);
    Assert.areEqual("3 older backups couldn't be compared with the last one, so they are kept. The last backup is from Dec 20, 2026, 5:20 PM.", shown?.text);
    Assert.areEqual("Show in folder", shown?.actions.map(t => t.title).join());
  }

  @TestMethod
  public async logsANoticeDesktopRefusesAndTellsTheNextTime(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase();
    await using data = await DatabaseContext.openAsync(directory.path);
    const context = new RecordingPartContext("/module", database);
    using notice = StoppedBackupNoticeTests.noticeOf(context, data);
    StoppedBackupNoticeTests.answer(context, StoppedBackupNoticeTests.since, ["a"]);
    context.notificationFailure = new TypeError("refused");

    await notice.refreshAsync();
    const refused = context.shownNotices().length;
    context.notificationFailure = null;
    await notice.refreshAsync();

    Assert.areEqual(Resources.formatNoticeNotPosted("teamrun.backupsStopped", "TypeError"), context.lines.join());
    Assert.areEqual("0,1", [refused, context.shownNotices().length].join());
  }

  private static noticeOf(context: RecordingPartContext, data: DatabaseContext): StoppedBackupNotice {
    return new StoppedBackupNotice(context, context.dailyBackup, new StoppedBackupStore(data), new WrittenTimes(new DeclaredSettings()));
  }

  private static answer(context: RecordingPartContext, stoppedSince: string | null, ids: readonly (string | null)[]): void {
    context.dailyBackup.answer("readStatusAsync", () => Promise.resolve(new DailyBackupStatus(null, null, null, null,
      ids.map(t => new HeldBackup(t, StoppedBackupNoticeTests.since, 1, "/data/backups/a.sqlite")), stoppedSince)));
  }
}
