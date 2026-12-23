/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type DatabaseContext, Resources } from "@noldova/teamrun.core";

import { StatementTrap } from "../fixtures/statement-trap.fixture.js";
import { TemporaryDataDirectory } from "../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../fixtures/test-database.fixture.js";
import { WorkingRests } from "../fixtures/working-rests.fixture.js";

@TestClass
export class SearchIndexStructureTests {
  private static readonly COUNT_SEGMENTS: string = "SELECT count(DISTINCT id >> 37) AS count FROM messageText_data WHERE id > 10";
  private static readonly SEGMENT_ROWS: number = 2_000;

  @TestMethod
  public async readsNoMergeInAnIndexWithoutSegments(): Promise<void> {
    await SearchIndexStructureTests.checkAsync(0, 0, 0, false);
  }

  @TestMethod
  public async readsNoMergeInAnIndexOfOneSegment(): Promise<void> {
    await SearchIndexStructureTests.checkAsync(1, 0, 1, false);
  }

  @TestMethod
  public async readsTheMergeUnderWayUntilItsSegmentsAreOne(): Promise<void> {
    await SearchIndexStructureTests.checkAsync(2, 0, 1, true);
  }

  @TestMethod
  public async readsTheMergeAsEndedWhileANewerSegmentRemains(): Promise<void> {
    await SearchIndexStructureTests.checkAsync(2, 20, 2, true);
  }

  private static async checkAsync(segments: number, rowsMeanwhile: number, remaining: number, isMergeExpected: boolean): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const rests = new WorkingRests();
    await using context = await TestDatabase.openFlushedAsync(directory.path, null, rests);
    for (let segment = 0; segment < segments; segment++)
      await SearchIndexStructureTests.indexAsync(context, 1 + segment * SearchIndexStructureTests.SEGMENT_ROWS, SearchIndexStructureTests.SEGMENT_ROWS);
    const before = await SearchIndexStructureTests.countSegmentsAsync(context);
    await context.database.connection.runInTransactionAsync(t => context.oweReclaimAsync(t));
    let left = rowsMeanwhile;
    rests.work = async () => {
      const count = left;
      left = 0;
      if (count > 0)
        await SearchIndexStructureTests.indexAsync(context, 1 + segments * SearchIndexStructureTests.SEGMENT_ROWS, count);
    };
    using trap = new StatementTrap(context.database.connection);
    context.reclaimSpace();
    await context.whenReclaimedAsync();

    Assert.areEqual(segments, before);
    Assert.areEqual(1, trap.count(Resources.beginMessageTextMerge));
    Assert.areEqual(isMergeExpected, trap.count(Resources.mergeMessageTextStep) > 0);
    Assert.areEqual(remaining, await SearchIndexStructureTests.countSegmentsAsync(context));
    Assert.areEqual(0, (await context.database.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).length);
  }

  private static async indexAsync(context: DatabaseContext, first: number, count: number): Promise<void> {
    await context.database.connection.executeAsync(new SqlQuery(`WITH RECURSIVE n(i) AS (SELECT ${first} UNION ALL SELECT i + 1 FROM n WHERE i < ${first + count - 1}) `
      + "INSERT INTO messageText (rowid, text) SELECT i, 'entry word' || i || ' and other' || (i * 7) || ' then more' || (i * 13) FROM n"));
  }

  private static async countSegmentsAsync(context: DatabaseContext): Promise<number> {
    return (await context.database.connection.queryAsync(new SqlQuery(SearchIndexStructureTests.COUNT_SEGMENTS)))[0]?.readInteger("count") ?? -1;
  }
}
