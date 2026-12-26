/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { LineDiff } from "@noldova/teamrun.core";

@TestClass
export class LineDiffTests {
  @TestMethod
  @TestData("a\nb\n", "a\nc\n", "@@ -1,2 +1,2 @@| a|-b|+c", " a|-b|+c")
  @TestData("", "a\n", "@@ -0,0 +1,1 @@|+a", "+a")
  @TestData("a\n", "", "@@ -1,1 +0,0 @@|-a", "-a")
  @TestData("1\n2\n3\n4\n5\n", "1\n2\n3\n4\nx\n", "@@ -2,4 +2,4 @@| 2| 3| 4|-5|+x", "@@ -2,4 +2,4 @@| 2| 3| 4|-5|+x")
  @TestData("-a\n+b\n", "+b\n", "@@ -1,2 +1,1 @@|--a| +b", "--a| +b")
  @TestData("+a\nb\n", "+a\nc\n", "@@ -1,2 +1,2 @@| +a|-b|+c", " +a|-b|+c")
  @TestData("a\r\n", "a", "@@ -1,1 +1,1 @@| a", "")
  public givesTheChangedLinesWithTheirSurroundingsAndAHeadWhereLinesAreLeftOut(before: string, after: string, lines: string, changed: string): void {
    const diff = LineDiff.of(before, after);

    Assert.areEqual(lines, diff.lines.join("|"));
    Assert.areEqual(changed, diff.changedLines.join("|"));
  }
}
