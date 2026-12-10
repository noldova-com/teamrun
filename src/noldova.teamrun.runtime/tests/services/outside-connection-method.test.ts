/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { OutsideConnection } from "@noldova/teamrun.protocol";
import { OutsideConnectionMethod } from "@noldova/teamrun.runtime";

@TestClass
export class OutsideConnectionMethodTests {
  @TestMethod
  public async answersWithTheConnectionItsActionGivesAsJson(): Promise<void> {
    const connection = new OutsideConnection(true, "http://127.0.0.1:47391/mcp", "token", null, null);
    let acts = 0;
    const method = new OutsideConnectionMethod(() => {
      acts++;
      return Promise.resolve(connection);
    });

    const answer = await method.handleAsync();

    Assert.areEqual(1, acts);
    Assert.areEqual(JSON.stringify(connection.toJson()), JSON.stringify(answer));
  }

  @TestMethod
  public async passesOnTheActionsFailure(): Promise<void> {
    const method = new OutsideConnectionMethod(() => Promise.reject(new Error("The port is taken.")));

    const failure = await Assert.throwsAsync(() => method.handleAsync(), Error);

    Assert.areEqual("The port is taken.", failure.message);
  }
}
