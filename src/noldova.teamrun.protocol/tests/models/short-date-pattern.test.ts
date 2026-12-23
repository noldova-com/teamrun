/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ShortDatePattern } from "@noldova/teamrun.protocol";

@TestClass
export class ShortDatePatternTests {
  @TestMethod
  @TestData("MMM d, yyyy, h:mm a", "MMM d, h:mm a")
  @TestData("d MMM yyyy, HH:mm", "d MMM, HH:mm")
  @TestData("yyyy-MM-dd HH:mm", "MM-dd HH:mm")
  @TestData("EEEE, d MMMM yy 'at' HH:mm", "d MMMM 'at' HH:mm")
  @TestData("yyyyMMdd", "MMdd")
  @TestData("'yyyy' d MMM", "'yyyy' d MMM")
  @TestData("yyyy", "d MMM")
  @TestData("EEE yyyy", "d MMM")
  @TestData("'today'", "d MMM")
  public leavesTheYearAndTheWeekdayOutWithTheTextBesideThem(pattern: string, expected: string): void {
    Assert.areEqual(expected, ShortDatePattern.dateTimeOf(pattern));
  }

  @TestMethod
  public leavesOnlyTheNamedTokensOut(): void {
    Assert.areEqual("h:mm", ShortDatePattern.without("h:mm a", ["a"]));
    Assert.areEqual("h:mm", ShortDatePattern.without("a h:mm", ["a"]));
    Assert.areEqual("h:mm a", ShortDatePattern.without("h:mm a", []));
  }
}
