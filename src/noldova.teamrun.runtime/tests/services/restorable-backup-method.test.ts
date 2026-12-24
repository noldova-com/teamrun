/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FakeModuleDatabase } from "@noldova/desktop.runtime/testing";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { RestorableBackupMethod } from "@noldova/teamrun.runtime";

@TestClass
export class RestorableBackupMethodTests {
  @TestMethod
  @TestData("2026-12-23T08:00:00.000Z")
  @TestData(null)
  public async answersWhenTheRestorableBackupWasMade(madeAt: string | null): Promise<void> {
    const database = new FakeModuleDatabase();
    database.answer("findRestorableAsync", () => Promise.resolve(Object.isNull(madeAt) ? null : new Date(madeAt)));

    Assert.areEqual(madeAt, await new RestorableBackupMethod(database).handleAsync());
  }

  @TestMethod
  public async answersNothingWhenDesktopCannotSearchForBackups(): Promise<void> {
    const database = Object.assign(new FakeModuleDatabase(), { findRestorableAsync: undefined });

    Assert.isNull(await new RestorableBackupMethod(database).handleAsync());
  }
}
