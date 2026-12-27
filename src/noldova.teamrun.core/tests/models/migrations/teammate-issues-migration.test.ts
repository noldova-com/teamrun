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
import { TeammateIssuesMigration } from "@noldova/teamrun.core";

@TestClass
export class TeammateIssuesMigrationTests {
  @TestMethod
  public createsTheTablesAndOwesTheReadingOfEarlierMessages(): void {
    const migration = new TeammateIssuesMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));

    Assert.areEqual("20261226200000_TeammateIssues", migration.id);
    Assert.areEqual("issueNames pullRequestTexts settledIssues earlierIssues",
      statements.flatMap(t => /CREATE TABLE (\w+)/.exec(t)?.[1] ?? []).join(" "));
    Assert.areEqual("INSERT INTO earlierIssues (position) VALUES ('')", statements.at(-1));
  }
}
