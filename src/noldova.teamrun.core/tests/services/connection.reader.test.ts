/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ConnectionReader } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../fixtures/test-database.fixture.js";

@TestClass
export class ConnectionReaderTests {
  @TestMethod
  public async readsOnTheContextsConnectionAndNothingOnceItsSignalAborted(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openAsync(directory.path);
    const reader = new ConnectionReader(context);
    const reason = new Error("A newer search came.");

    const [row] = await reader.readAsync(new SqlQuery("SELECT ? AS word", ["seven"]));
    const refused = await Assert.throwsAsync(() => reader.readAsync(new SqlQuery("SELECT word FROM nowhere"), AbortSignal.abort(reason)), Error);

    Assert.areEqual("seven", row?.readString("word"));
    Assert.areEqual(reason.message, refused.message);
  }
}
