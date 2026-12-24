/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { DailyBackup, KeptBackup, MethodName } from "@noldova/teamrun.protocol";

import { BackupStillKeptException } from "../../../src/app/exceptions/backup-still-kept.exception";
import { KeptBackups } from "../../../src/app/services/kept-backups";
import { TimeFormatService } from "../../../src/app/services/time-format.service";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";

describe("KeptBackups", () => {
  const at = (day: number): string => new Date(2026, 11, day, 17, 20).toISOString();
  const first = new KeptBackup("a", at(18), 1, "/data/backups/a.sqlite");
  const second = new KeptBackup("b", at(19), 1, "/data/backups/b.sqlite");
  const third = new KeptBackup("c", at(20), 1, "/data/backups/c.sqlite");
  const unread = new KeptBackup(null, at(21), 1, "/data/backups/d.sqlite");
  let context: FakeWindowPartContext;
  let asked: JsonValue[];

  const start = (kept: readonly KeptBackup[], isGone: boolean = true): KeptBackups => {
    asked = [];
    context = new FakeWindowPartContext().answer(MethodName.DailyBackupRead, () => new DailyBackup(null, null, null, null, kept).toJson())
      .answer(MethodName.DailyBackupLetGo, t => {
        asked.push(t);
        return isGone;
      });
    TimeFormatService.register(context);
    return new KeptBackups(context);
  };
  const question = (): readonly (string | boolean)[] => context.questions.flatMap(t => [t.title, t.text, t.confirmLabel, t.isDestructive]);

  afterEach(() => TimeFormatService.release(context));

  it("asks with the backup's date and deletes it once the person agrees", async () => {
    await start([first]).letGoAsync();

    expect(question()).toEqual(["Let this backup go?",
      "The backup from Dec 18, 2026 has saved data that is missing now. Deleting it deletes that data for good.", "Delete the backup", true]);
    expect(asked).toEqual([{ backupIds: ["a"] }]);
  });

  it("names the date of each backup it deletes and none it can't", async () => {
    await start([first, second, unread, third]).letGoAsync();

    expect(question()).toEqual(["Let these 3 backups go?", "The backups from Dec 18, Dec 19 and Dec 20, 2026 have saved data that is missing now. "
      + "Deleting them deletes that data for good.", "Delete 3 backups", true]);
    expect(asked).toEqual([{ backupIds: ["a", "b", "c"] }]);
  });

  it.each([
    ["whole dates over a year's end", new Date(2027, 0, 1, 9, 5), "Dec 18, 2026; Dec 19, 2026 and Jan 1, 2027"],
    ["the times too when two are from one day", new Date(2026, 11, 19, 21, 5), "Dec 18, 2026, 5:20 PM; Dec 19, 2026, 5:20 PM and Dec 19, 2026, 9:05 PM"]
  ])("names %s", async (_, last, expected) => {
    await start([first, second, new KeptBackup("d", last.toISOString(), 1, "/data/backups/e.sqlite")]).letGoAsync();

    expect(context.questions.map(t => t.text)).toEqual([
      `The backups from ${expected} have saved data that is missing now. Deleting them deletes that data for good.`
    ]);
  });

  it("deletes nothing when the person says no", async () => {
    const backups = start([first]);
    context.isConfirmed = false;

    await backups.letGoAsync();

    expect([context.questions.length, asked]).toEqual([1, []]);
  });

  it.each([0, 1])("asks nothing when it keeps %i backups that couldn't be read and no other", async count => {
    await start([unread].slice(0, count)).letGoAsync();

    expect([context.questions.length, asked]).toEqual([0, []]);
  });

  it("says so when a backup is still there", async () => {
    await expect(start([first], false).letGoAsync()).rejects.toThrow(BackupStillKeptException);
  });

  it("shows the backup that couldn't be read in its folder, or else the oldest one", async () => {
    await start([first, unread]).showAsync();
    const shown = [...context.shownInFolder];
    TimeFormatService.release(context);
    await start([first, second]).showAsync();
    shown.push(...context.shownInFolder);
    TimeFormatService.release(context);
    await start([]).showAsync();

    expect([shown, context.shownInFolder]).toEqual([["/data/backups/d.sqlite", "/data/backups/a.sqlite"], []]);
  });
});
