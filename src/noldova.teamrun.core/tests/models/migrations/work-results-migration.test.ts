/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { WorkResultsMigration } from "@noldova/teamrun.core";

@TestClass
export class WorkResultsMigrationTests {
  @TestMethod
  public addsTheResultsAndNotesNoEarlierPullRequestAsOpen(): void {
    const migration = new WorkResultsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    Assert.areEqual("20261231200000_WorkResults", migration.id);
    Assert.areEqual(4, statements.length);
    Assert.isTrue(statements.slice(0, 3).every(t => /^CREATE (?:TABLE|INDEX \w+ ON) workResults /u.test(t)), statements.join("; "));
    Assert.areEqual("ALTER TABLE createdPullRequests ADD COLUMN isOpen INTEGER NOT NULL DEFAULT 0", statements.at(3)?.replace(/;$/u, ""));
  }
}
