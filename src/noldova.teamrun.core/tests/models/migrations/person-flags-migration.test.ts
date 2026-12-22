/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PersonFlagsMigration, Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class PersonFlagsMigrationTests {
  @TestMethod
  public async createsTheTableThatKeepsAFlagOnlyForAKnownChat(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.migrateAsync(directory.path);

    Assert.areEqual("20261214210000_PersonFlags", new PersonFlagsMigration().id);
    Assert.areEqual(0, (await context.personFlags.listAsync()).length);
    await Assert.throwsAsync(() => context.database.connection.executeAsync(new SqlQuery(Resources.insertPersonFlag, ["f1", "none", "m1", "{}"])), Error);
  }
}
