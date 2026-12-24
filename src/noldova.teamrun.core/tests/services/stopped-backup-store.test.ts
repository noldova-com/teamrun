/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DatabaseContext, StoppedBackupStore } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class StoppedBackupStoreTests {
  @TestMethod
  public async keepsTheLastTimeAcrossAStart(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const read: (string | null)[] = [];
    {
      await using context = await DatabaseContext.openAsync(directory.path);
      const store = new StoppedBackupStore(context);
      read.push(await store.readAsync());
      await store.saveAsync("2026-12-20T17:20:00.000Z");
      await store.saveAsync("2026-12-22T17:20:00.000Z");
    }
    await using context = await DatabaseContext.openAsync(directory.path);
    read.push(await new StoppedBackupStore(context).readAsync());

    Assert.areEqual("|2026-12-22T17:20:00.000Z", read.join("|"));
  }
}
