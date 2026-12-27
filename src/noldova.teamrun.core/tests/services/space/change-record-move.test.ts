/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeRecordMove, Resources } from "@noldova/teamrun.core";

import { MessageChangeHost } from "../../fixtures/message-change-host.fixture.js";

@TestClass
export class ChangeRecordMoveTests {
  private static readonly RECORDS: number = 1_200;

  @TestMethod
  public async writesEveryRecordAnewAsItWasAndFreesTheirEmptyParts(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await ChangeRecordMoveTests.fillAsync(host);
    const before = await ChangeRecordMoveTests.readAsync(host);
    const free = await ChangeRecordMoveTests.countAsync(host, Resources.selectFreePages);

    await ChangeRecordMoveTests.finishAsync(host);

    const freed = await ChangeRecordMoveTests.countAsync(host, Resources.selectFreePages) - free;
    Assert.areEqual(ChangeRecordMoveTests.RECORDS, before.length);
    Assert.areEqual(before.join("\n"), (await ChangeRecordMoveTests.readAsync(host)).join("\n"));
    Assert.isTrue(freed > 20, `${freed} pages freed`);
    Assert.areEqual(0, (await host.connection.queryAsync(new SqlQuery(Resources.selectSpaceMoveValue, [Resources.changeMove]))).length);
  }

  @TestMethod
  public async goesOnWhereItStoppedAndTakesInWhatWasAddedMeanwhile(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await ChangeRecordMoveTests.fillAsync(host);

    const isLeft = await new ChangeRecordMove(host.connection).moveNextAsync();
    const [position] = await host.connection.queryAsync(new SqlQuery(Resources.selectSpaceMoveValue, [Resources.changeMove]));
    await host.copyAsync("added");
    const before = await ChangeRecordMoveTests.readAsync(host);
    await ChangeRecordMoveTests.finishAsync(host);

    Assert.isTrue(isLeft);
    Assert.areEqual(Resources.indexStepRows, position?.readInteger(Resources.valueColumn));
    Assert.areEqual(ChangeRecordMoveTests.RECORDS + 1, before.length);
    Assert.areEqual(before.join("\n"), (await ChangeRecordMoveTests.readAsync(host)).join("\n"));
  }

  private static async fillAsync(host: MessageChangeHost): Promise<void> {
    await host.saveAllWithCopiesAsync(Array.from({ length: ChangeRecordMoveTests.RECORDS }, (_, i) => `m${i}`));
    await host.connection.executeAsync(new SqlQuery("UPDATE __changes SET payload = json_object('id', entityId)"));
  }

  private static async finishAsync(host: MessageChangeHost): Promise<void> {
    const move = new ChangeRecordMove(host.connection);
    let isLeft = true;
    while (isLeft)
      isLeft = await move.moveNextAsync();
    Assert.isFalse(await move.moveNextAsync());
  }

  private static async readAsync(host: MessageChangeHost): Promise<readonly string[]> {
    return (await host.connection.queryAsync(new SqlQuery(Resources.selectMovedChanges, [0, Number.MAX_SAFE_INTEGER])))
      .map(t => Resources.changeColumns.map(u => String(t.readValue(u))).join("|"));
  }

  private static async countAsync(host: MessageChangeHost, statement: string): Promise<number> {
    return (await host.connection.queryAsync(new SqlQuery(statement)))[0]?.readInteger(Resources.countColumn) ?? -1;
  }
}
