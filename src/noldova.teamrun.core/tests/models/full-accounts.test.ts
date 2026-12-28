/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FullAccounts, Resources } from "@noldova/teamrun.core";

@TestClass
export class FullAccountsTests {
  private static readonly now: Date = new Date(2026, 11, 27, 18, 0);
  private static readonly reset: string = new Date(2026, 11, 28, 6, 0).toISOString();

  @TestMethod
  public namesTheFullAccountsOrTheirWholeKindAndWhenTheFirstIsBack(): void {
    const { now, reset } = FullAccountsTests;
    const full = [FullAccounts.of(new Map([["m", "Monday"]]), null, reset, now),
      FullAccounts.of(new Map([["m", "Monday"], ["t", "Tuesday"], ["f", "Friday"]]), null, reset, now),
      FullAccounts.of(new Map([["t", "Tuesday"], ["m", "Monday"]]), "Claude Code", null, now)];

    Assert.areEqual("Monday is full.|Monday, Tuesday and Friday are full.|All Claude Code accounts are full.", full.map(t => t.title).join("|"));
    Assert.areEqual("It is back on Dec 28 at 06:00.|The first one is back on Dec 28 at 06:00.|null", full.map(t => String(t.back?.text ?? null)).join("|"));
    Assert.areEqual("m|f, m, t|m, t", full.map(t => t.key).join("|"));
    Assert.areEqual(`${reset}|${reset}|null`, full.map(t => String(t.backAt)).join("|"));
  }

  @TestMethod
  public readsWhatAnErrorKeepsAndNothingFromAnother(): void {
    const { now, reset } = FullAccountsTests;
    const kept = [reset, null].map(t => FullAccounts.of(new Map([["m", "Monday"]]), null, t, now));
    const read = kept.map(t => FullAccounts.ofPayload({ [Resources.accountsFullField]: t.toJson() }));
    const none = [null, "text", [], {}, { [Resources.accountsFullField]: "Monday" }, { [Resources.accountsFullField]: { key: "m", title: 3 } },
      { [Resources.accountsFullField]: { title: "Monday is full." } }].map(t => FullAccounts.ofPayload(t));

    Assert.areEqual(JSON.stringify(kept.map(t => [t.toJson(), t.backAt])), JSON.stringify(read.map(t => [t?.toJson(), t?.backAt])));
    Assert.isTrue(none.every(t => Object.isNull(t)));
  }
}
