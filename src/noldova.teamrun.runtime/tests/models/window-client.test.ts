/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { WindowClient } from "@noldova/teamrun.runtime";

@TestClass
export class WindowClientTests {
  @TestMethod
  public keepsTheConnectionAndTheWindow(): void {
    const client = new WindowClient(3, 7);

    Assert.areEqual(3, client.connection);
    Assert.areEqual(7, client.window);
  }

  @TestMethod
  public keepsANullWindow(): void {
    const client = new WindowClient(3, null);

    Assert.areEqual(3, client.connection);
    Assert.isNull(client.window);
  }
}
