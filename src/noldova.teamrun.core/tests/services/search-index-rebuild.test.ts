/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SearchIndexRebuild } from "@noldova/teamrun.core";

import { SearchIndexHost } from "../fixtures/search-index-host.fixture.js";
import { StatementTrap } from "../fixtures/statement-trap.fixture.js";

@TestClass
export class SearchIndexRebuildTests {
  @TestMethod
  public async makesTheIndexAgainInStepsThatLetOtherStatementsRunAndKeepsMessagesSavedChangedOrDeletedMeanwhile(): Promise<void> {
    await using host = await SearchIndexHost.createAsync();
    for (let i = 1; i <= Resources.indexStepRows * 3; i++)
      await host.saveAsync(i, `Message ${i}`);
    await host.shiftIndexAsync();
    const before = await host.countDifferencesAsync();

    const running = new SearchIndexRebuild(host.connection).runAsync(new AbortController().signal);
    let position = await host.readPositionAsync();
    while (position === 0)
      position = await host.readPositionAsync();
    await host.changeAsync(2, "Changed in the part that is done");
    await host.deleteAsync(3);
    await host.changeAsync(Resources.indexStepRows * 3 - 1, "Changed in the part that is not");
    await host.deleteAsync(Resources.indexStepRows * 3 - 2);
    await host.saveAsync(Resources.indexStepRows * 3 + 1, "Saved meanwhile");
    const between = await host.readPositionAsync();
    const isDone = await running;

    Assert.isTrue(before > 0);
    Assert.areEqual(Resources.indexStepRows, position);
    Assert.isTrue((between ?? 0) >= Resources.indexStepRows && (between ?? 0) < Resources.indexStepRows * 3, String(between));
    Assert.isTrue(isDone);
    Assert.isNull(await host.readPositionAsync());
    Assert.areEqual(0, await host.countDifferencesAsync());
  }

  @TestMethod
  public async stopsBetweenStepsWhenAbortedAndTheNextRunCarriesOnFromThereToTheEntriesPastTheLastMessage(): Promise<void> {
    await using host = await SearchIndexHost.createAsync();
    for (let i = 1; i <= Resources.indexStepRows + 1; i++)
      await host.saveAsync(i, `Message ${i}`);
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
      const rebuild = new SearchIndexRebuild(host.connection);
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
    for (let i = 1; i <= 3; i++)
      await host.saveAsync(i, `Message ${i} ${"tunnel ".repeat(Resources.indexStepBytes / 7)}`);
    await host.connection.executeAsync(new SqlQuery("DELETE FROM messageText"));
    await host.connection.queryAsync(new SqlQuery(Resources.oweIndex));
    const ends: number[] = [];
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.clearMessageTextRange)
          ends.push(Number(t.parameters[1]));
        return t;
      });
      Assert.isTrue(await new SearchIndexRebuild(host.connection).runAsync(new AbortController().signal));
    }

    Assert.areEqual("1,2,3", ends.join(","));
    Assert.areEqual(0, await host.countDifferencesAsync());
  }

  @TestMethod
  public async doesNothingWhenNoIndexIsOwed(): Promise<void> {
    await using host = await SearchIndexHost.createAsync();
    using trap = new StatementTrap(host.connection);

    Assert.isTrue(await new SearchIndexRebuild(host.connection).runAsync(new AbortController().signal));
    Assert.areEqual(0, trap.count(Resources.clearMessageTextRange));
    Assert.isFalse(await host.connection.runInTransactionAsync(t => SearchIndexRebuild.isOwedAsync(t)));
  }
}
