/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ShellClients } from "@noldova/desktop.protocol";
import { FakeModuleDailyBackup } from "@noldova/desktop.runtime/testing";
import { RequestContext } from "@noldova/desktop.runtime";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DailyBackupLetGoMethod } from "@noldova/teamrun.runtime";

@TestClass
export class DailyBackupLetGoMethodTests {
  @TestMethod
  @TestData(true)
  @TestData(false)
  public async letsTheAskedBackupsGoAndAnswersWhetherAllAreGone(isGone: boolean): Promise<void> {
    const backup = new FakeModuleDailyBackup();
    backup.answer("letGoAsync", () => Promise.resolve(isGone));

    const answer = await new DailyBackupLetGoMethod(backup).handleAsync(new RequestContext(ShellClients.mainProcess, { backupIds: ["a", "b"] },
      new AbortController().signal, 2, 7));

    Assert.areEqual(isGone, answer);
    Assert.areEqual("[[[\"a\",\"b\"]]]", JSON.stringify(backup.callsOf("letGoAsync")));
  }

  @TestMethod
  public async deletesNothingForARequestItCannotRead(): Promise<void> {
    const backup = new FakeModuleDailyBackup();

    await Assert.throwsAsync(() => new DailyBackupLetGoMethod(backup).handleAsync(new RequestContext(ShellClients.mainProcess, {},
      new AbortController().signal, 2, 7)), JsonException);

    Assert.areEqual(0, backup.callsOf("letGoAsync").length);
  }
}
