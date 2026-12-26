/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { IssueMention, IssueName, IssueWork, TeammateIssues } from "@noldova/teamrun.core";

@TestClass
export class TeammateIssuesTests {
  private static readonly none: ReadonlyMap<string, string> = new Map();

  @TestMethod
  public givesAnIssueThatAMessageAndTheTeammatesOwnWorkName(): void {
    const mentions = [TeammateIssuesTests.named("ann", "", 1, "1"), TeammateIssuesTests.named("ann", "", 2, "2"), TeammateIssuesTests.named("ann", "other", 4, "4"),
      TeammateIssuesTests.named("bob", "", 3, "3")];
    const works = [TeammateIssuesTests.work("ann", 1, "5"), TeammateIssuesTests.work("ann", 3, "5"), TeammateIssuesTests.work("ann", 4, "5")];

    Assert.areEqual("ann:1", TeammateIssuesTests.listOf(mentions, works));
  }

  @TestMethod
  public givesAnIssueNamedByItsAddressOnlyOnThatHost(): void {
    const work = [TeammateIssuesTests.work("ann", 1, "5")];

    Assert.areEqual("ann:1", TeammateIssuesTests.listOf([TeammateIssuesTests.named("ann", "o/app", 1, "1", "GitHub.com")], work));
    Assert.areEqual("", TeammateIssuesTests.listOf([TeammateIssuesTests.named("ann", "o/app", 1, "1", "git.example.com")], work));
  }

  @TestMethod
  public saysWhenAMessageOrTheWorkNamedAnIssueLast(): void {
    const newest = (namedAt: string, workedAt: string): string => TeammateIssues.listOf([TeammateIssuesTests.named("ann", "", 1, namedAt)],
      [TeammateIssuesTests.work("ann", 1, "2"), TeammateIssuesTests.work("ann", 1, workedAt)], TeammateIssuesTests.none)
      .map(t => `${t.namedAt} ${t.newestAt}`).join();

    Assert.areEqual("1 5", newest("1", "5"));
    Assert.areEqual("6 6", newest("6", "5"));
  }

  @TestMethod
  public givesAnIssueOfTwoTeammatesToTheOneNamedItLast(): void {
    const works = [TeammateIssuesTests.work("ann", 1, "5"), TeammateIssuesTests.work("bob", 1, "6"), TeammateIssuesTests.work("cat", 1, "7")];
    const mentions = [TeammateIssuesTests.named("ann", "", 1, "1"), TeammateIssuesTests.named("ann", "app", 1, "4"), TeammateIssuesTests.named("bob", "", 1, "3"),
      TeammateIssuesTests.named("cat", "o/app", 1, "2")];

    Assert.areEqual("ann:1", TeammateIssuesTests.listOf(mentions, works));
    Assert.areEqual("ann:1", TeammateIssuesTests.listOf(mentions, works.toReversed()));
  }

  @TestMethod
  public leavesASettledIssueOutUntilItIsNamedLater(): void {
    const settled = new Map([[IssueWork.keyOf("GitHub.com", "O/app", 1), "5"]]);
    const early = [TeammateIssuesTests.named("ann", "", 1, "4")];

    Assert.areEqual("", TeammateIssuesTests.listOf(early, [TeammateIssuesTests.work("ann", 1, "5")], settled));
    Assert.areEqual("ann:1", TeammateIssuesTests.listOf(early, [TeammateIssuesTests.work("ann", 1, "6")], settled));
    Assert.areEqual("ann:1", TeammateIssuesTests.listOf([TeammateIssuesTests.named("ann", "", 1, "6")], [TeammateIssuesTests.work("ann", 1, "5")], settled));
  }

  @TestMethod
  public putsTheOneNamedLastFirstAndThenTheHigherNumber(): void {
    const mentions = [TeammateIssuesTests.named("ann", "", 1, "1"), TeammateIssuesTests.named("ann", "", 2, "3"), TeammateIssuesTests.named("ann", "", 3, "1")];

    Assert.areEqual("ann:2 ann:3 ann:1", TeammateIssuesTests.listOf(mentions, [1, 2, 3].map(t => TeammateIssuesTests.work("ann", t, "5"))));
  }

  private static listOf(mentions: readonly IssueMention[], works: readonly IssueWork[], settled: ReadonlyMap<string, string> = TeammateIssuesTests.none): string {
    return TeammateIssues.listOf(mentions, works, settled).map(t => `${t.teammateId}:${t.number}`).join(" ");
  }

  private static named(teammateId: string, repository: string, number: number, namedAt: string, host: string = String.empty): IssueMention {
    return new IssueMention(teammateId, new IssueName(host, repository, number), namedAt);
  }

  private static work(teammateId: string, number: number, namedAt: string): IssueWork {
    return new IssueWork(teammateId, "github.com", "o/app", number, namedAt);
  }
}
