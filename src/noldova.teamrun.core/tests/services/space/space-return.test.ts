/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SpaceReturn } from "@noldova/teamrun.core";

import { MessageChangeHost } from "../../fixtures/message-change-host.fixture.js";

@TestClass
export class SpaceReturnTests {
  private static readonly PAGES: string = "SELECT page_count AS count FROM pragma_page_count()";
  private static readonly KEPT: string = "SELECT group_concat(id || length(json), '|') AS json FROM (SELECT id, json FROM messages ORDER BY id)";

  @TestMethod
  public async givesAFewPagesBackInEachStepUntilNoneIsFreeAndLeavesTheRowsAsTheyWere(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await host.saveAllAsync(Array.from({ length: 200 }, (_, i) => `m${i}`), MessageChangeHost.jsonOf);
    await host.connection.executeAsync(new SqlQuery("UPDATE messages SET json = json || printf('%9000s', '')"));
    await host.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE sequence < 100"));
    const rows = await SpaceReturnTests.readAsync(host);
    const free = await SpaceReturnTests.countAsync(host, Resources.selectFreePages);
    const pages = await SpaceReturnTests.countAsync(host, SpaceReturnTests.PAGES);
    const giving = new SpaceReturn(host.connection);

    const isGiven = await giving.moveNextAsync();
    const left = await SpaceReturnTests.countAsync(host, Resources.selectFreePages);
    let steps = 1;
    while (await giving.moveNextAsync())
      steps++;

    Assert.isTrue(isGiven);
    Assert.areEqual(free - Resources.spaceReturnPages, left);
    Assert.areEqual(Math.ceil(free / Resources.spaceReturnPages), steps);
    Assert.areEqual(0, await SpaceReturnTests.countAsync(host, Resources.selectFreePages));
    Assert.isTrue(await SpaceReturnTests.countAsync(host, SpaceReturnTests.PAGES) <= pages - free);
    Assert.areEqual(rows, await SpaceReturnTests.readAsync(host));
  }

  @TestMethod
  public async findsNothingToGiveBackInAFileWithoutFreePages(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();

    Assert.isFalse(await new SpaceReturn(host.connection).moveNextAsync());
  }

  private static async readAsync(host: MessageChangeHost): Promise<string> {
    return (await host.connection.queryAsync(new SqlQuery(SpaceReturnTests.KEPT)))[0]?.readString(Resources.jsonColumn) ?? "";
  }

  private static async countAsync(host: MessageChangeHost, statement: string): Promise<number> {
    return (await host.connection.queryAsync(new SqlQuery(statement)))[0]?.readInteger(Resources.countColumn) ?? -1;
  }
}
