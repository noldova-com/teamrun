/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { PushLogFile } from "@noldova/teamrun.core";

@TestClass
export class PushLogFileTests {
  @TestMethod
  @TestData(5, 10, "1", true)
  @TestData(6, 10, "1", false)
  @TestData(5, 11, "1", false)
  @TestData(5, 10, "2", false)
  public isTheSameWhenItIsOneFileWhoseTimeAndSizeDidNotChange(writtenAt: number, size: number, identity: string, expected: boolean): void {
    const file = new PushLogFile("origin", "one", "/a/one", 5, 10, "1");

    Assert.areEqual(expected, file.isSameAs(new PushLogFile("origin", "one", "/a/one", writtenAt, size, identity)));
  }
}
