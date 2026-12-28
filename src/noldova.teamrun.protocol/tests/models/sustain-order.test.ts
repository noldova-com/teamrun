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
    const entries = [SustainOrderTests.entry("a2", 3), SustainOrderTests.entry("a3", current === "a1" ? 1 : 2)];

    Assert.areEqual(order, SustainOrderTests.idsOf(new SustainOrder(own, entries, null, true).leftFrom(current)));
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
  public takesTheTeammatesOwnEntryFirstAmongTheOtherKindsWhereTheChatChoseAnotherProvider(): void {
    const elsewhere = SustainOrderTests.entry("a1", 9);
    const entries = [SustainOrderTests.entry("a2", 1), elsewhere];

    Assert.areEqual("a1,a2", SustainOrderTests.idsOf(new SustainOrder(SustainOrderTests.entry("c1", 1, false, "codex"), entries, elsewhere.entry, true).leftFrom("c1")));
  }

  @TestMethod
  public tellsTheLimitsOfOneAccountApartAndTakesAnAccountsIdForAnyOfThem(): void {
    const own = new SustainEntry(new TeammateFallback("a1", "gemini"), "a1/gemini", "antigravity", true, 1);
    const other = new SustainEntry(new TeammateFallback("a1", "claude"), "a1/3p", "antigravity", true, 2);
    const order = new SustainOrder(own, [other], null, true);

    Assert.areEqual("claude,gemini", order.leftFrom("a1/3p").map(t => t.entry.model).join(","));
    Assert.areEqual("gemini,claude", order.leftFrom("a1").map(t => t.entry.model).join(","));
  }

  @TestMethod
  public keepsTheListsOrderForEntriesWhoseResetIsUnknown(): void {
    const entries = ["a2", "a3"].map(t => SustainOrderTests.entry(t, Number.POSITIVE_INFINITY));

    Assert.areEqual("a2,a3", SustainOrderTests.idsOf(new SustainOrder(SustainOrderTests.entry("a1", 1, false), entries, null, true).leftFrom("a1")));
  }

  private static entry(id: string, resetsAt: number, isLeft: boolean = true, kind: string = "claude"): SustainEntry {
    return new SustainEntry(new TeammateFallback(id), `${id}/`, kind, isLeft, resetsAt);
  }

  private static idsOf(entries: readonly SustainEntry[]): string {
    return entries.map(t => t.entry.providerId).join(",");
  }
}
