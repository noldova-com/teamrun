/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SearchIndexRebuild, StepPace } from "@noldova/teamrun.core";

import { RecordedRests } from "../fixtures/recorded-rests.fixture.js";
import { SearchIndexHost } from "../fixtures/search-index-host.fixture.js";
import { StatementTrap } from "../fixtures/statement-trap.fixture.js";
import { WorkingRests } from "../fixtures/working-rests.fixture.js";

@TestClass
export class SearchIndexRebuildTests {
  @TestMethod
  public async makesTheIndexAgainInStepsThatLetOtherStatementsRunAndKeepsMessagesSavedChangedOrDeletedMeanwhile(): Promise<void> {
    await using host = await SearchIndexHost.createAsync();
    await host.saveAllAsync(Resources.indexStepRows * 3, t => `Message ${t}`);
    await host.shiftIndexAsync();
    const before = await host.countDifferencesAsync();

    const rests = new WorkingRests();
    const positions: (number | null)[] = [];
    rests.work = async () => {
      positions.push(await host.readPositionAsync());
      if (positions.length > 1)
        return;
      await host.changeAsync(2, "Changed in the part that is done");
      await host.deleteAsync(3);
      await host.changeAsync(Resources.indexStepRows * 3 - 1, "Changed in the part that is not");
      await host.deleteAsync(Resources.indexStepRows * 3 - 2);
      await host.saveAsync(Resources.indexStepRows * 3 + 1, "Saved meanwhile");
    };
    const isDone = await new SearchIndexRebuild(host.connection, new StepPace(rests)).runAsync(new AbortController().signal);

    Assert.isTrue(before > 0);
    Assert.areEqual(Resources.indexStepRows, positions[0]);
    Assert.isTrue(positions.length >= 3, positions.join());
    Assert.isTrue(isDone);
    Assert.isNull(await host.readPositionAsync());
    Assert.areEqual(0, await host.countDifferencesAsync());
  }

  @TestMethod
  public async stopsBetweenStepsWhenAbortedAndTheNextRunCarriesOnFromThereToTheEntriesPastTheLastMessage(): Promise<void> {
    await using host = await SearchIndexHost.createAsync();
    await host.saveAllAsync(Resources.indexStepRows + 1, t => `Message ${t}`);
    await host.shiftIndexAsync();
    const stop = new AbortController();
    const starts: number[] = [];
    let isDone = true;
    let stopped: number | null = null;
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.clearMessageTextRange)
          starts.push(Number(t.parameters[0]));
        stop.abort();
        return t;
      });
      const rebuild = new SearchIndexRebuild(host.connection, RecordedRests.pace());
      isDone = await rebuild.runAsync(stop.signal);
      stopped = await host.readPositionAsync();
      Assert.isTrue(await rebuild.runAsync(new AbortController().signal));
    }

    Assert.isFalse(isDone);
    Assert.areEqual(Resources.indexStepRows, stopped);
    Assert.areEqual(`0,${Resources.indexStepRows}`, starts.join(","));
    Assert.areEqual(0, await host.countDifferencesAsync());
    Assert.isNull(await host.readPositionAsync());
  }

  @TestMethod
  public async takesAMessageLargerThanAStepsBytesOnItsOwn(): Promise<void> {
    await using host = await SearchIndexHost.createAsync();
    await host.saveAllAsync(3, t => `Message ${t} ${"tunnel ".repeat(Resources.indexStepBytes / 7)}`);
    await host.connection.executeAsync(new SqlQuery("DELETE FROM messageText"));
    await host.connection.queryAsync(new SqlQuery(Resources.oweIndex));
    const ends: number[] = [];
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.clearMessageTextRange)
          ends.push(Number(t.parameters[1]));
        return t;
      });
      Assert.isTrue(await new SearchIndexRebuild(host.connection, RecordedRests.pace()).runAsync(new AbortController().signal));
    }

    Assert.areEqual("1,2,3", ends.join(","));
    Assert.areEqual(0, await host.countDifferencesAsync());
  }

  @TestMethod
  public async doesNothingWhenNoIndexIsOwed(): Promise<void> {
    await using host = await SearchIndexHost.createAsync();
    using trap = new StatementTrap(host.connection);

    Assert.isTrue(await new SearchIndexRebuild(host.connection, RecordedRests.pace()).runAsync(new AbortController().signal));
    Assert.areEqual(0, trap.count(Resources.clearMessageTextRange));
    Assert.isFalse(await host.connection.runInTransactionAsync(t => SearchIndexRebuild.isOwedAsync(t)));
  }
}
