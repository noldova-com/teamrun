/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { NotPutBackMigration } from "@noldova/teamrun.core";
import { FilesNotPutBack } from "@noldova/teamrun.protocol";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class NotPutBackMigrationTests {
  @TestMethod
  public async createsTheTableThatKeepsAFolderOfAnIdentityOnce(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.migrateAsync(directory.path);

    for (const paths of [["menu.html"], ["menu.html", "map.png"]])
      await context.notPutBack.keepAsync("p1", [new FilesNotPutBack("Files not put back", paths)], []);

    Assert.areEqual("20261225040000_NotPutBack", new NotPutBackMigration().id);
    Assert.areEqual("menu.html,map.png", (await context.notPutBack.listAsync()).map(t => t.files.paths.join()).join("; "));
  }
}
