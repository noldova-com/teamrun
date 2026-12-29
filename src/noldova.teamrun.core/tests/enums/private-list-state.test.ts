/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PrivateListState } from "@noldova/teamrun.core";

@TestClass
export class PrivateListStateTests {
  @TestMethod
  public usesMemberNamesAsValues(): void {
    Assert.areEqual(JSON.stringify(["Missing", "Read", "Unreadable"]), JSON.stringify(Object.values(PrivateListState)));
  }
}
