/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { SustainEntry, SustainOrder, TeammateFallback } from "@noldova/teamrun.protocol";

@TestClass
export class SustainOrderTests {
  @TestMethod
  @TestData("a1", "a1,a3,a2")
  @TestData("a2", "a2,a1,a3")
  @TestData("a3", "a3,a1,a2")
  public staysOnTheAccountInUseAndThenGoesByTheSoonestReset(current: string, order: string): void {
    const own = SustainOrderTests.entry("a1", 2);
    const entries = [SustainOrderTests.entry("a2", 3), SustainOrderTests.entry("a3", current === "a1" ? 1 : 3)];

    Assert.areEqual(order, SustainOrderTests.idsOf(new SustainOrder(own, entries, null, true).leftFrom(current)));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public staysOnTheEntryInUseWhereTheListNamesItsAccountTwiceAndElseOnTheFirst(resetsSoonestFirst: boolean): void {
    const [low, high] = ["low", "high"].map(t => new TeammateFallback("a2", "model-a", t));
    Assert.isDefined(low);
    Assert.isDefined(high);
    const entries = [low, high].map(t => new SustainEntry(t, "a2/", "claude", true, 3));
    const order = new SustainOrder(SustainOrderTests.entry("a1", 2), entries, null, resetsSoonestFirst);
    const effortsOf = (worksOn: readonly TeammateFallback[], pinned: readonly string[] = []): string =>
      order.leftFrom("a2/", pinned, worksOn).map(t => t.entry.effort ?? t.entry.providerId).join(" ");
    const gone = new TeammateFallback("a2", "model-z");

    Assert.areEqual("low high a1", effortsOf([]));
    Assert.areEqual("low high a1", effortsOf([gone]));
    Assert.areEqual("high low a1", effortsOf([high]));
    Assert.areEqual("high low a1", effortsOf([high, low], ["a2/"]));
    Assert.areEqual("low high a1", effortsOf([low, high], ["a2/"]));
  }

  @TestMethod
  public goesOnWithTheEntryThatResetsSoonestOfAllOnceTheOneInUseIsUsedUpTheOwnOneIncluded(): void {
    const order = (own: number, spare: number): string => SustainOrderTests.idsOf(new SustainOrder(SustainOrderTests.entry("a1", own),
      [SustainOrderTests.entry("a2", 1, false), SustainOrderTests.entry("a3", spare)], null, true).leftFrom("a2"));

    Assert.areEqual("a1,a3|a3,a1|a3,a1", [order(2, 3), order(3, 2), order(2, 2)].join("|"));
  }

  @TestMethod
  @TestData("a1", "a2,a3,a4")
  @TestData("a2", "a3,a4,a1")
  @TestData("a3", "a4,a1,a2")
  @TestData("a4", "a1,a2,a3")
  public goesRoundTheListFromTheUsedUpEntryWithThatOptionOff(current: string, order: string): void {
    const own = SustainOrderTests.entry("a1", 9, current !== "a1");
    const entries = ["a2", "a3", "a4"].map((t, index) => SustainOrderTests.entry(t, 8 - index, t !== current));

    Assert.areEqual(order, SustainOrderTests.idsOf(new SustainOrder(own, entries, null, false).leftFrom(current)));
  }

  @TestMethod
  public goesBackToTheOwnKindFromAnotherOneAsSoonAsAnAccountOfThatKindIsLeftTheOwnAccountFirst(): void {
    const order = (own: boolean, spare: boolean): string => SustainOrderTests.idsOf(new SustainOrder(SustainOrderTests.entry("a1", 5, own),
      [SustainOrderTests.entry("a2", 4, spare), SustainOrderTests.entry("c1", 1, true, "codex")], null, true).leftFrom("c1"));

    Assert.areEqual("a1,a2,c1|a2,c1|c1", [order(true, true), order(false, true), order(false, false)].join("|"));
  }

  @TestMethod
  public keepsToTheOwnKindBeforeAnotherOneThatResetsSooner(): void {
    const entries = [SustainOrderTests.entry("c1", 1, true, "codex"), SustainOrderTests.entry("a2", 5)];

    Assert.areEqual("a2,c1", SustainOrderTests.idsOf(new SustainOrder(SustainOrderTests.entry("a1", 2, false), entries, null, true).leftFrom("a1")));
  }

  @TestMethod
  @TestData(null)
  @TestData("gone")
  public beginsWithTheOwnEntryWhereNoListedAccountIsInUse(current: string | null): void {
    Assert.areEqual("a1,a2", SustainOrderTests.idsOf(new SustainOrder(SustainOrderTests.entry("a1", 5), [SustainOrderTests.entry("a2", 1)], null, true).leftFrom(current)));
  }

  @TestMethod
  @TestData("claude", "a1,a2,c2")
  @TestData("codex", "c2,a1,a2")
  public takesTheTeammatesOwnEntryFirstOfItsKindWhereTheChatChoseAnotherProvider(kind: string, order: string): void {
    const elsewhere = SustainOrderTests.entry("a1", 9);
    const entries = [SustainOrderTests.entry("a2", 1), SustainOrderTests.entry("c2", 2, true, "codex"), elsewhere];
    const left = new SustainOrder(SustainOrderTests.entry("chosen", 1, false, kind), entries, elsewhere.entry, true).leftFrom("chosen");

    Assert.areEqual(order, SustainOrderTests.idsOf(left));
  }

  @TestMethod
  @TestData("a1/3p", "a1 gemini,a2 gemini,a1 claude")
  @TestData("a2/gemini", "a2 gemini,a1 gemini,a1 claude")
  @TestData("a1", "a1 gemini,a2 gemini,a1 claude")
  public goesBackFromAnotherLimitOfItsOwnAccountLikeFromAnotherKindAndStaysOnAnotherAccount(current: string, order: string): void {
    const entry = (id: string, model: string, pool: string, resetsAt: number): SustainEntry =>
      new SustainEntry(new TeammateFallback(id, model), `${id}/${pool}`, "antigravity", true, resetsAt);
    const left = new SustainOrder(entry("a1", "gemini", "gemini", 3), [entry("a1", "claude", "3p", 1), entry("a2", "gemini", "gemini", 4)], null, true).leftFrom(current);

    Assert.areEqual(order, left.map(t => `${t.entry.providerId} ${t.entry.model}`).join(","));
  }

  @TestMethod
  public keepsTheListsOrderForEntriesWhoseResetIsUnknown(): void {
    const entries = ["a2", "a3"].map(t => SustainOrderTests.entry(t, Number.POSITIVE_INFINITY));

    Assert.areEqual("a2,a3", SustainOrderTests.idsOf(new SustainOrder(SustainOrderTests.entry("a1", 1, false), entries, null, true).leftFrom("a1")));
  }

  @TestMethod
  public putsTheFirstAccountChosenByHandThatHasUsageFirstAlsoOnAnotherKind(): void {
    const [left, out] = [true, false].map(t => new SustainOrder(SustainOrderTests.entry("a1", 5),
      [SustainOrderTests.entry("a2", 4), SustainOrderTests.entry("c1", 1, t, "codex")], null, true));
    Assert.isDefined(left);
    Assert.isDefined(out);

    Assert.areEqual("c1,a1,a2", SustainOrderTests.idsOf(left.leftFrom("a1", ["c1/"])));
    Assert.areEqual("a2,a1", SustainOrderTests.idsOf(out.leftFrom("a1", ["c1/", "a2/"])));
    Assert.areEqual("a2,a1,c1", SustainOrderTests.idsOf(left.leftFrom("a1", ["a2/", "c1/"])));
    Assert.areEqual("a1,a2,c1", SustainOrderTests.idsOf(left.leftFrom("a1", ["gone/"])));
  }

  private static entry(id: string, resetsAt: number, isLeft: boolean = true, kind: string = "claude"): SustainEntry {
    return new SustainEntry(new TeammateFallback(id), `${id}/`, kind, isLeft, resetsAt);
  }

  private static idsOf(entries: readonly SustainEntry[]): string {
    return entries.map(t => t.entry.providerId).join(",");
  }
}
