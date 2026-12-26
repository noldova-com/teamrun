/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type IssueName, IssueNameReader } from "@noldova/teamrun.core";

@TestClass
export class IssueNameReaderTests {
  @TestMethod
  @TestData("Take #12, then #7 (and #12 again).", "#12 #7")
  @TestData("#3", "#3")
  @TestData("Take Noldova-com/App#12 and git#5.", "noldova-com/app#12 git#5")
  @TestData("See https://github.com/noldova-com/app/issues/12#issuecomment-99 and http://git.example.com/a/b/issues/4.",
    "github.com/noldova-com/app#12 git.example.com/a/b#4")
  @TestData("A pull request: https://github.com/noldova-com/app/pull/12", "")
  @TestData("Colors #12ab and #fff, a character &#39;, a link /page#12 and an anchor ##12, or #0.", "")
  @TestData("No number.", "")
  public findsTheIssuesATextNames(text: string, expected: string): void {
    Assert.areEqual(expected, IssueNameReader.namesIn(text).map(t => IssueNameReaderTests.format(t)).join(" "));
  }

  @TestMethod
  @TestData("me/12-fix", "12")
  @TestData("12", "12")
  @TestData("feature/issue-12_and_#7", "12 7")
  @TestData("gh12", "12")
  @TestData("fix-12-and-12", "12")
  @TestData("release/1.2.3", "")
  @TestData("v12-b0a1/0", "")
  public findsTheNumbersThatStandAloneInABranch(branch: string, expected: string): void {
    Assert.areEqual(expected, IssueNameReader.numbersIn(branch).join(" "));
  }

  @TestMethod
  public findsTheNumbersOfOneRepositoryOnce(): void {
    const text = "Closes #1, app#2, noldova-com/app#3, Noldova-com/App#1, other#4 and pp#5";

    Assert.areEqual("1 2 3", IssueNameReader.numbersOf(text, "github.com", "Noldova-com/app").join(" "));
  }

  @TestMethod
  public findsAnAddressOnlyForItsOwnHost(): void {
    const text = "See https://GitHub.com/noldova-com/app/issues/12 and https://git.example.com/noldova-com/app/issues/13.";

    Assert.areEqual("12", IssueNameReader.numbersOf(text, "github.com", "noldova-com/app").join(" "));
    Assert.areEqual("13", IssueNameReader.numbersOf(text, "Git.example.com", "noldova-com/app").join(" "));
  }

  @TestMethod
  public readsALongWordInTimeThatGrowsWithItsLength(): void {
    const text = `${"a".repeat(400_000)}#12 ${"#1a".repeat(100_000)}`;

    Assert.areEqual(1, IssueNameReader.namesIn(text).length);
  }

  private static format(name: IssueName): string {
    return `${name.host.length === 0 ? "" : `${name.host}/`}${name.repository}#${name.number}`;
  }
}
