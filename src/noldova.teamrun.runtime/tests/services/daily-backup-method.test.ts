/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DailyBackupStatus, HeldBackup } from "@noldova/desktop.runtime";
import { FakeModuleDailyBackup } from "@noldova/desktop.runtime/testing";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DailyBackupMethod } from "@noldova/teamrun.runtime";

@TestClass
export class DailyBackupMethodTests {
  @TestMethod
  public async answersHowTheDailyBackupStands(): Promise<void> {
    const backup = new FakeModuleDailyBackup();
    backup.answer("readStatusAsync", () => Promise.resolve(new DailyBackupStatus("/data/backups/b.sqlite", "2026-12-22T17:20:00.000Z", 4096, "No room.",
      [new HeldBackup("a", "2026-12-20T17:20:00.000Z", 1, "/data/backups/a.sqlite")], "2026-12-22T17:20:00.000Z")));

    const answer = await new DailyBackupMethod(backup).handleAsync();

    Assert.areEqual(JSON.stringify({ file: "/data/backups/b.sqlite", madeAt: "2026-12-22T17:20:00.000Z", size: 4096, problem: "No room.",
      kept: [{ id: "a", madeAt: "2026-12-20T17:20:00.000Z", size: 1, file: "/data/backups/a.sqlite" }], stoppedSince: "2026-12-22T17:20:00.000Z" }), JSON.stringify(answer));
  }

  @TestMethod
  public async passesOnTheFailure(): Promise<void> {
    const backup = new FakeModuleDailyBackup();
    backup.answer("readStatusAsync", () => Promise.reject(new Error("The folder can't be read.")));

    const failure = await Assert.throwsAsync(() => new DailyBackupMethod(backup).handleAsync(), Error);

    Assert.areEqual("The folder can't be read.", failure.message);
  }
}
