/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  AccountOrder, AuthStatus, ChatMemberSettings, Harness, Provider, SustainEntry, SustainOrder, Teammate, TeammateFallback
} from "@noldova/teamrun.protocol";

@TestClass
export class AccountOrderTests {
  @TestMethod
  public keepsItsFieldsThroughJsonAndNamesABlankOrMissingOne(): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a1", "a3"], ["a3", "gone"], false, "a2");
    const json = { kind: "claude", enabled: true, providerIds: ["a1", "a2", "a3"], leftOut: ["a3"], resetsSoonestFirst: false, inUse: "a2" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(AccountOrder.fromJson(order.toJson()).toJson()));
    Assert.areEqual("a1,a2", order.accounts.join());
    Assert.areEqual("kind", Assert.throws(() => new AccountOrder(" ", true, []), ArgumentException).parameterName);
    Assert.areEqual("providerIds", Assert.throws(() => new AccountOrder("claude", true, [" "]), ArgumentException).parameterName);
    Assert.areEqual("$.kind", Assert.throws(() => AccountOrder.fromJson({ ...json, kind: null }), JsonException).path);
  }

  @TestMethod
  @TestData("a1", "a2,a3")
  @TestData("a2", "a3,a1")
  @TestData("a3", "a1,a2")
  @TestData("gone", "a1,a2,a3")
  public goesRoundTheOtherAccounts(from: string, others: string): void {
    Assert.areEqual(others, new AccountOrder("claude", true, ["a1", "out", "a2", "a3"], ["out"]).after(from).join());
  }

  @TestMethod
  @TestData(true, "a2", "a1,a2,a3,a4", "a1,a2,a3 a4 a2")
  @TestData(false, "a2", "a1,a2,a3,a4", "a1,a2,a3,a4  a2")
  @TestData(true, "a2", "a1,a3", "a1,a3  a3")
  @TestData(true, "a3", "a1,a2", "a1,a2  a1")
  @TestData(true, null, "a2,a3", "a2,a3  a2")
  @TestData(true, "a1", "", "  null")
  @TestData(true, "a1", "a4", " a4 null")
  @TestData(false, "a1", "a4", "a4  a4")
  public fitsTheProvidersThereAreAndLetsTheNextOneTakeAGoneOnesPlace(enabled: boolean, inUse: string | null, ids: string, fitted: string): void {
    const order = new AccountOrder("claude", enabled, ["a1", "a2", "a3"], [], true, inUse).fittedTo(ids.split(",").filter(t => t.length > 0));

    Assert.areEqual(fitted, `${order.accounts.join()} ${order.leftOut.join()} ${order.inUse}`);
  }

  @TestMethod
  public letsTheNextAccountTakeThePlaceOfOneThePersonLeavesOut(): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a3"], [], true, "a2").with({ leftOut: ["a2"] }).fittedTo(["a1", "a2", "a3"]);

    Assert.areEqual("a3", order.inUse);
  }

  @TestMethod
  public sortsTheProvidersOfAKindInThePlacesThatKindHas(): void {
    const providers = [["a1", "claude"], ["c1", "codex"], ["a2", "claude"], ["a3", "claude"]]
      .map(([id, kind]) => new Provider(String(id), String(kind), String(id), "/home", AuthStatus.LoggedIn, null, null, null, null, "t"));

    const sorted = [true, false].map(t => AccountOrder.sort(providers, [new AccountOrder("claude", t, ["a2", "a1"])]).map(u => u.id).join());

    Assert.areEqual("a2,c1,a1,a3|a1,c1,a2,a3", sorted.join("|"));
  }

  @TestMethod
  public isFollowedByATeammateOnOneOfItsAccountsUnlessItsChatChoseAnother(): void {
    const alice = AccountOrderTests.teammate("a1");
    const order = new AccountOrder("claude", true, ["a1", "a2"]);

    Assert.isTrue(AccountOrderTests.isFollowed(order, alice));
    Assert.isFalse(AccountOrderTests.isFollowed(order.with({ enabled: false }), alice));
    Assert.isFalse(AccountOrderTests.isFollowed(order.with({ leftOut: ["a2"] }), alice));
    Assert.isFalse(AccountOrderTests.isFollowed(order.with({ providerIds: ["a2", "a3"] }), alice));
    Assert.isFalse(AccountOrderTests.isFollowed(order, alice.inChat(new ChatMemberSettings(null, null, null, "a2"))));
    Assert.isTrue(alice.inOrder(order.with({ enabled: false })) === alice);
    Assert.isTrue(alice.inOrder(null) === alice);
  }

  @TestMethod
  public putsItsAccountsBeforeTheTeammatesOwnListWithTheTeammatesModel(): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a3"], [], false, "a2");
    const list = [new TeammateFallback("a3", "model-a", "high"), new TeammateFallback("a3", "model-b"), new TeammateFallback("c1", "gpt")];

    const off = AccountOrderTests.teammate("a1", list, false).inOrder(order);
    const on = AccountOrderTests.teammate("a1", list, true).inOrder(order);

    Assert.areEqual("a2 model-a low,a3 model-a low", AccountOrderTests.entriesOf(off));
    Assert.areEqual("a2 model-a low,a3 model-a low,a3 model-b null,c1 gpt null", AccountOrderTests.entriesOf(on));
    Assert.areEqual("true,false,a2,2,true", [on.sustain, on.resetsSoonestFirst, on.worksOn?.providerId, on.ownList?.entries.length,
      on.ownList?.resetsSoonestFirst].join());
  }

  @TestMethod
  public keepsTheAccountTheTeammateWasMovedToByHand(): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a3"], [], true, "a2");
    const moved = AccountOrderTests.teammate("a1").withWorksOn(new TeammateFallback("a3"), true).inOrder(order);
    const none = AccountOrderTests.teammate("a1").inOrder(new AccountOrder("claude", true, ["a1", "a2"]));

    Assert.areEqual("a3,true", [moved.worksOn?.providerId, moved.worksOnChosen].join());
    Assert.isNull(none.worksOn);
  }

  @TestMethod
  @TestData(true, "a1,a2,x2,x1")
  @TestData(false, "a1,a2,x1,x2")
  public goesOnWithTheTeammatesOwnListOnlyAfterTheOrdersAccountsInTheListsOwnWay(soonest: boolean, expected: string): void {
    const list = ["x1", "x2"].map(t => new TeammateFallback(t, "model-a", "low"));
    const alice = new Teammate("id-1", "Alice", null, "a1", Harness.Provider, "model-a", "low", "t", "u", null, null, null, [], true, list, soonest)
      .inOrder(new AccountOrder("claude", true, ["a1", "a2"], [], true, "a1"));
    const first = AccountOrderTests.entryOf(new TeammateFallback("a1", "model-a", "low"));
    const order = new SustainOrder(first, alice.takeOvers.map(t => AccountOrderTests.entryOf(t)), null, alice.resetsSoonestFirst, alice.ownList);

    Assert.areEqual(expected, order.leftFrom("a1/").map(t => t.entry.providerId).join());
  }

  @TestMethod
  @TestData(true, "x1", "a1,a2,x1,x3,x2")
  @TestData(true, "x2", "a1,a2,x2,x3,x1")
  @TestData(false, "x2", "a1,a2,x2,x3,x1")
  @TestData(false, null, "a1,a2,x1,x2,x3")
  public staysOnTheEntryOfTheOwnListTheTeammateWentOnWith(soonest: boolean, on: string | null, expected: string): void {
    const list = ["x1", "x2", "x3"].map(t => new TeammateFallback(t, "model-a", "low"));
    const alice = new Teammate("id-1", "Alice", null, "a1", Harness.Provider, "model-a", "low", "t", "u", null, null, null, [], true, list, soonest)
      .withWorksOn(Object.isNull(on) ? null : new TeammateFallback(on, "model-a", "low"))
      .inOrder(new AccountOrder("claude", true, ["a1", "a2"], [], true, "a1"));
    const first = AccountOrderTests.entryOf(new TeammateFallback("a1", "model-a", "low"));
    const order = new SustainOrder(first, alice.takeOvers.map(t => AccountOrderTests.entryOf(t)), null, alice.resetsSoonestFirst, alice.ownList);

    Assert.areEqual(expected, order.leftFrom("a1/").map(t => t.entry.providerId).join());
    Assert.areEqual(on, alice.ownList?.worksOn?.providerId ?? null);
  }

  @TestMethod
  public findsAnEntryOfTheOwnListOnlyWhereTheTeammateFollowsAnOrder(): void {
    const [listed, moved] = [new TeammateFallback("x1", "model-a", "low"), new TeammateFallback("x1", "model-a", "low")];
    const alice = AccountOrderTests.teammate("a1", [listed], true);
    const following = alice.inOrder(new AccountOrder("claude", true, ["a1", "a2"]));
    const chosen = alice.withWorksOn(moved, true).inOrder(new AccountOrder("claude", true, ["a1", "a2"]));

    Assert.isTrue(following.ownListEntry(moved) === listed);
    Assert.isNull(following.ownListEntry(new TeammateFallback("a2", "model-a", "low")));
    Assert.isNull(following.ownListEntry(null));
    Assert.isNull(alice.ownListEntry(moved));
    Assert.isNull(chosen.ownList?.worksOn);
  }

  @TestMethod
  @TestData("a2", "a3", "a2", "a3")
  @TestData("a2", "a1", "a2", "a1")
  @TestData("a2", "a3", "a2,a3", "a2")
  @TestData("a2", "x1", "a2", "a2")
  @TestData("a2", null, "a2", "a2")
  @TestData("a2", "a3", "", "a2")
  @TestData(null, "a3", "a2", null)
  public keepsTheAccountTheTeammateWentOnWithOnlyWhileItPassesTheOneInUseOver(inUse: string | null, on: string | null, passedOver: string,
    expected: string | null): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a3"], [], false, inUse);

    Assert.areEqual(expected, order.accountFor(Object.isNull(on) ? null : new TeammateFallback(on), passedOver.split(",")));
  }

  @TestMethod
  public worksOnTheAccountItWentOnWithWithItsOwnModelWhileTheOneInUseLacksIt(): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a3"], [], false, "a2");
    const alice = AccountOrderTests.teammate("a1").withWorksOn(new TeammateFallback("a3", "another"));

    Assert.areEqual("a3,model-a", [alice.inOrder(order, [], ["a2"]).worksOn].map(t => [t?.providerId, t?.model].join()).join());
    Assert.areEqual("a2", alice.inOrder(order).worksOn?.providerId);
  }

  @TestMethod
  @TestData("a2", null, "a2,a3")
  @TestData("a3", null, "a2")
  @TestData("a2", "a3", "a2")
  @TestData("a3", "a2", "")
  public passesOverAccountsWithoutReadableLimitsOrTheModelUnlessInUseItsOwnOrChosen(inUse: string, chosen: string | null, expected: string): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a3"], [], false, inUse);
    const alice = AccountOrderTests.teammate("a1").withWorksOn(Object.isNull(chosen) ? null : new TeammateFallback(chosen), true);

    const following = alice.inOrder(order, ["a3"], ["a1", "a2"]);

    Assert.areEqual(expected, following.passedOver.join());
    Assert.areEqual(expected.includes("a2"), following.passesOver(new TeammateFallback("a2", "model-a", "low")));
    Assert.areEqual(0, alice.inOrder(order).passedOver.length);
  }

  @TestMethod
  public keepsAnEntryOfTheOwnListOnAnAccountItPassesOverForItsModel(): void {
    const listed = new TeammateFallback("a2", "model-b");
    const alice = AccountOrderTests.teammate("a1", [listed], true).inOrder(new AccountOrder("claude", true, ["a1", "a2"], [], false, "a1"), [], ["a2"]);

    Assert.isFalse(alice.passesOver(listed));
    Assert.areEqual("a1 model-a,a2 model-b", alice.restingEntries(new TeammateFallback("a1", "model-a", "low")).map(t => `${t.providerId} ${t.model}`).join());
  }

  @TestMethod
  @TestData("a1", "a1")
  @TestData("a2", "a3")
  @TestData(null, "a3")
  public putsNoAccountWithoutReadableLimitsInUseByItself(inUse: string | null, expected: string): void {
    const order = new AccountOrder("claude", true, ["a1", "a2", "a3"], inUse === "a2" ? ["a2"] : [], false, inUse);

    Assert.areEqual(expected, order.fittedTo(["a1", "a2", "a3"], ["a1", "a2"]).inUse);
    Assert.isNull(order.with({ inUse: null }).fittedTo(["a1", "a2"], ["a1", "a2"]).inUse);
  }

  private static isFollowed(order: AccountOrder, teammate: Teammate): boolean {
    return order.isFollowedBy(teammate) && teammate.inOrder(order) !== teammate;
  }

  private static entriesOf(teammate: Teammate): string {
    return teammate.fallbacks.map(t => `${t.providerId} ${t.model} ${t.effort}`).join();
  }

  private static entryOf(entry: TeammateFallback): SustainEntry {
    const resets = new Map([["a1", 9], ["a2", 8], ["x1", 2], ["x2", 1]]);
    return new SustainEntry(entry, `${entry.providerId}/`, "claude", true, resets.get(entry.providerId) ?? 0);
  }

  private static teammate(own: string, list: readonly TeammateFallback[] = [], sustain: boolean = false): Teammate {
    return new Teammate("id-1", "Alice", null, own, Harness.Provider, "model-a", "low", "t", "u", null, null, null, [], sustain, list);
  }
}
