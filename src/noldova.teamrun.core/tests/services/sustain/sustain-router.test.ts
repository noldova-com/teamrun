/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AccountLimits, LimitedAccount, SustainRouter } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import {
  AccountOrder, ChatMember, ChatMemberSettings, Harness, PlanUsage, PlanWindow, PlanWindowName, Teammate, TeammateFallback
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

class RouterSetup {
  public readonly limits: AccountLimits;
  public readonly router: SustainRouter;
  public readonly unusable: Set<string> = new Set<string>();

  public constructor(host: CoreHost, usages: readonly PlanUsage[]) {
    this.limits = new AccountLimits(host.context);
    this.router = new SustainRouter(this.limits, () => usages, t => Promise.resolve(!this.unusable.has(t)), new ManualTimer());
  }
}

@TestClass
export class SustainRouterTests {
  private static readonly hour: number = 3_600_000;

  @TestMethod
  public async keepsTheOwnEntryWhileItHasUsageOrWhileSustainIsOffAndElseTakesTheFirstUsableFallbackWithUsage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { limits, router, unusable } = new RouterSetup(host, []);
    const own = new TeammateFallback("work", "model-b", "low");
    const off = SustainRouterTests.teammate(false, false, ["off", "out", "spare", "other"]);
    const on = SustainRouterTests.teammate(true, false, ["off", "out", "spare", "other"]);

    const kept = await router.chooseAsync(on, own);
    await limits.recordAsync(new LimitedAccount("work"), new Date(0).toISOString(), null);
    await limits.recordAsync(new LimitedAccount("out"), new Date(0).toISOString(), null);
    unusable.add("off");

    Assert.areEqual(own, kept);
    Assert.areEqual(own, await router.chooseAsync(off, own));
    Assert.areEqual("spare", (await router.chooseAsync(on, own)).providerId);
  }

  @TestMethod
  public async staysOnTheOwnEntryAndCallsTheTeammateOutWhenNoFallbackIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { limits, router } = new RouterSetup(host, []);
    const own = new TeammateFallback("work", null, null);
    const on = SustainRouterTests.teammate(true, false, ["spare"]);
    const off = SustainRouterTests.teammate(false, false, ["spare"]);

    const before = [await router.isOutAsync(on), await router.isOutAsync(off)];
    await limits.recordAsync(new LimitedAccount("work"), new Date(0).toISOString(), null);
    const after = [await router.isOutAsync(on), await router.isOutAsync(off)];
    await limits.recordAsync(new LimitedAccount("spare"), new Date(0).toISOString(), null);

    Assert.areEqual("false,false", before.join(","));
    Assert.areEqual("false,true", after.join(","));
    Assert.isTrue(await router.isOutAsync(on));
    Assert.areEqual(own, await router.chooseAsync(on, own));
  }

  @TestMethod
  public async takesTheFallbackWhosePlanResetsSoonestKeepingTheListOrderForEqualResetsAndUnreadPlansLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const hour = SustainRouterTests.hour;
    const usages = [SustainRouterTests.usage("late", [5 * hour]), SustainRouterTests.usage("soon", [3 * hour, hour]), SustainRouterTests.usage("tied", [hour]),
      SustainRouterTests.usage("unset", [null])];
    const { limits, router } = new RouterSetup(host, usages);
    await limits.recordAsync(new LimitedAccount("work"), new Date(0).toISOString(), null);
    const own = new TeammateFallback("work", null, null);
    const choice = async (entries: readonly string[]): Promise<string> => (await router.chooseAsync(SustainRouterTests.teammate(true, true, entries), own)).providerId;

    Assert.areEqual("soon,soon,tied,late,unread", [await choice(["late", "soon", "tied"]), await choice(["soon", "late"]), await choice(["unread", "tied", "soon"]),
      await choice(["unset", "late"]), await choice(["unread", "unset"])].join(","));
  }

  @TestMethod
  public async namesAChatsAccountChosenByHandBeforeTheTeammatesAndNoneWhileSustainIsOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { router } = new RouterSetup(host, []);
    const member = new ChatMember("chat-1", "teammate-1", new Date(0).toISOString(), null, false);
    const [chosen, followed, off] = [[true, true], [true, false], [false, true]].map(([sustain = false, isChosen = false]) =>
      SustainRouterTests.teammate(sustain, true, ["spare", "other"]).withWorksOn(new TeammateFallback("spare"), isChosen));
    Assert.isDefined(chosen);
    Assert.isDefined(followed);
    Assert.isDefined(off);
    const moved = member.withWorksOn(new TeammateFallback("other"));
    const idsOf = (teammate: Teammate, at: ChatMember | null): string => router.pinnedOf(teammate, at).map(t => t.providerId).join();

    Assert.areEqual("other,spare", idsOf(chosen, moved));
    Assert.areEqual("other", idsOf(followed, moved));
    Assert.areEqual("spare", idsOf(chosen, null));
    Assert.areEqual(String.empty, idsOf(followed, member));
    Assert.areEqual(String.empty, idsOf(off, moved));
    Assert.areEqual("true,false", [await router.isPinnedAsync(chosen, moved, new TeammateFallback("spare", "model-a")),
      await router.isPinnedAsync(followed, moved, new TeammateFallback("spare"))].join());
  }

  @TestMethod
  public async neverLetsAResetThatHasPassedDecideTheOrderAndTakesAnAccountWithoutAKnownOneLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const hour = SustainRouterTests.hour;
    const { limits, router } = new RouterSetup(host, [SustainRouterTests.usage("passed", [-hour, 90 * hour]), SustainRouterTests.usage("unread", [-hour]),
      SustainRouterTests.usage("days", [72 * hour])]);
    const own = new TeammateFallback("work", "model-b", "low");
    const teammate = SustainRouterTests.teammate(true, true, ["unread", "passed", "days"]);
    const chosen: string[] = [];

    for (const id of ["work", "days", "passed"]) {
      await limits.recordAsync(new LimitedAccount(id), new Date(0).toISOString(), null);
      chosen.push((await router.chooseAsync(teammate, own)).providerId);
    }

    Assert.areEqual("days,passed,unread", chosen.join());
  }

  @TestMethod
  public async takesTheTeammatesOwnEntryBeforeTheListWhereTheChatChoseAnotherProviderThoughAnEntryResetsSooner(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const hour = SustainRouterTests.hour;
    const { limits, router } = new RouterSetup(host, [SustainRouterTests.usage("late", [5 * hour]), SustainRouterTests.usage("soon", [hour])]);
    const moved = SustainRouterTests.teammate(true, true, ["late", "soon"]).inChat(new ChatMemberSettings(null, null, null, "chat"));
    const first = new TeammateFallback("chat", null, null);
    await limits.recordAsync(new LimitedAccount("chat"), new Date(0).toISOString(), null);

    const own = await router.chooseAsync(moved, first);
    const next = await router.nextAsync(moved, first, new Set(["chat", "work"]));

    Assert.areEqual("work,soon", [own.providerId, next?.providerId].join(","));
  }

  @TestMethod
  public async skipsTheAccountsAChainTriedAndReadsEachAccountsResetFromItsLimitOrItsUsedUpPlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const until = new Date(SustainRouterTests.hour).toISOString();
    const used = new PlanUsage("fake", "full", [new PlanWindow(PlanWindowName.FiveHour, 100, until)], new Date(0).toISOString(), null, true, until);
    const { limits, router } = new RouterSetup(host, [used, SustainRouterTests.usage("spare", [null])]);
    await limits.recordAsync(new LimitedAccount("work"), new Date(0).toISOString(), new Date(2 * SustainRouterTests.hour).toISOString());
    const own = new TeammateFallback("work", null, null);
    const on = SustainRouterTests.teammate(true, false, ["spare", "other"]);

    Assert.areEqual("other", (await router.chooseAsync(on, own, new Set(["spare"]))).providerId);
    Assert.areEqual(own, await router.chooseAsync(on, own, new Set(["spare", "other"])));
    Assert.isNull(await router.nextAsync(on, own, new Set(["spare", "other"])));
    const free = new TeammateFallback("free", null, null);
    Assert.areEqual(free, await router.nextAsync(on, free, new Set<string>()));
    Assert.areEqual("true,false", [await router.isEntryOutAsync(new TeammateFallback("work", null, null)), await router.isEntryOutAsync(new TeammateFallback("other", null, null))].join(","));
    Assert.areEqual("spare", (await router.chooseAsync(SustainRouterTests.teammate(true, false, ["spare"]), new TeammateFallback("free", null, null), new Set(["free"]))).providerId);
    Assert.areEqual([new Date(2 * SustainRouterTests.hour).toISOString(), until, "null"].join(","), [await router.resetOfAsync(new TeammateFallback("work", null, null)), await router.resetOfAsync(new TeammateFallback("full", null, null)), await router.resetOfAsync(new TeammateFallback("spare", null, null))]
      .map(t => String(t)).join(","));
  }

  @TestMethod
  public async keepsTheFallbackTheSessionIsOnWhileItHasUsageAndTheChainHasntTriedItThoughAnotherResetsSooner(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const hour = SustainRouterTests.hour;
    const { limits, router, unusable } = new RouterSetup(host, [SustainRouterTests.usage("late", [5 * hour]), SustainRouterTests.usage("soon", [hour]),
      SustainRouterTests.usage("gone", [2 * hour])]);
    await limits.recordAsync(new LimitedAccount("work"), new Date(0).toISOString(), null);
    const own = new TeammateFallback("work", null, null);
    const on = SustainRouterTests.teammate(true, true, ["soon", "late", "gone"]);
    const choice = async (current: string | null, tried: ReadonlySet<string> = new Set<string>()): Promise<string> =>
      (await router.chooseAsync(on, own, tried, current)).providerId;

    const kept = [await choice("late"), await choice(null), await choice("work"), await choice("late", new Set(["late"])),
      String((await router.nextAsync(on, own, new Set<string>(), "late"))?.providerId)];
    unusable.add("gone");
    await limits.recordAsync(new LimitedAccount("late"), new Date(0).toISOString(), null);

    Assert.areEqual("late,soon,soon,soon,late", kept.join(","));
    Assert.areEqual("soon,soon", [await choice("late"), await choice("gone")].join(","));
  }

  @TestMethod
  public async movesBetweenTheLimitPoolsOfOneAccountByEachEntrysModel(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const until = new Date(SustainRouterTests.hour).toISOString();
    const usedUp = new PlanUsage("fake", "work", [new PlanWindow(PlanWindowName.FiveHour, 100, until, null, null, false, null, "gemini")], new Date(0).toISOString(), null, true, until);
    const room = new PlanUsage("fake", "work", [new PlanWindow(PlanWindowName.FiveHour, 10, until, null, null, false, null, "3p")], new Date(0).toISOString());
    const router = new SustainRouter(new AccountLimits(host.context), () => [usedUp, room], () => Promise.resolve(true), new ManualTimer(),
      (_providerId, model) => Promise.resolve(model === "claude" ? "3p" : "gemini"));
    const rested = new SustainRouter(new AccountLimits(host.context), () => [room], () => Promise.resolve(true), new ManualTimer(),
      (_providerId, model) => Promise.resolve(model === "claude" ? "3p" : "gemini"));
    const own = new TeammateFallback("work", "gemini-pro", null);
    const fallback = new TeammateFallback("work", "claude", null);
    const now = new Date(0).toISOString();
    const teammate = new Teammate("teammate-1", "Bob", "Implement", "work", Harness.Provider, "gemini-pro", null, now, now, null, null, null, [], true, [fallback]);

    Assert.areEqual(fallback, await router.chooseAsync(teammate, own));
    Assert.areEqual(own, await rested.chooseAsync(teammate.withWorksOn(fallback), own, new Set<string>(), await rested.currentOfAsync(teammate.withWorksOn(fallback), null)));
    Assert.isNull(await router.nextAsync(teammate, own, new Set([new LimitedAccount("work", "3p").key])));
    Assert.areEqual("true,false", [await router.isEntryOutAsync(own), await router.isEntryOutAsync(fallback)].join(","));
    Assert.areEqual("true,false,true", [await router.isTriedAsync(own, new Set(["work/gemini"])), await router.isTriedAsync(fallback, new Set(["work/gemini"])),
      await router.isTriedAsync(fallback, new Set(["work"]))].join(","));
    Assert.areEqual(`${until},null`, [await router.resetOfAsync(own), await router.resetOfAsync(fallback)].map(t => String(t)).join(","));
    Assert.isFalse(await router.isOutAsync(teammate));
  }

  @TestMethod
  @TestData("", "work,spare,extra", "spare", "", "")
  @TestData("spare", "work,spare,extra", "work", "", "")
  @TestData("spare,work,extra", "work,spare,extra", "work", "", "")
  @TestData("", "work,spare,extra", "extra", "spare", "work")
  @TestData("spare,extra", "work,spare,extra", "extra", "spare", "work")
  @TestData("", "work", "work", "spare,extra", "work")
  public async staysWhereTheOrderIsOrOnTheOwnAccountWhenNoneIsLeft(unusable: string, out: string, expected: string, lacking: string,
    unread: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const setup = new RouterSetup(host, []);
    for (const id of unusable.split(","))
      setup.unusable.add(id);
    for (const id of out.split(","))
      await setup.limits.recordAsync(new LimitedAccount(id), new Date(0).toISOString(), null);
    const order = new AccountOrder("fake", true, ["work", "spare", "extra"], [], false, "spare");
    const teammate = SustainRouterTests.teammate(false, false, []).inOrder(order, unread.split(","), lacking.split(","));
    const own = new TeammateFallback("work", "model-b", "low");

    Assert.areEqual(expected, (await setup.router.chooseAsync(teammate, own)).providerId);
    Assert.isTrue(await setup.router.isOutAsync(teammate));
  }

  @TestMethod
  public async takesAnAccountTheOrderPassesOverOnlyWhereThePersonChoseIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { limits, router } = new RouterSetup(host, []);
    await limits.recordAsync(new LimitedAccount("work"), new Date(0).toISOString(), null);
    const teammate = SustainRouterTests.teammate(false, false, []).inOrder(new AccountOrder("fake", true, ["work", "spare"], [], false, "work"), ["spare"]);
    const own = new TeammateFallback("work", "model-b", "low");
    const pinned = [new TeammateFallback("spare", "model-b", "low")];

    Assert.isNull(await router.nextAsync(teammate, own, new Set<string>()));
    Assert.areEqual("spare", (await router.nextAsync(teammate, own, new Set<string>(), null, undefined, pinned))?.providerId);
    Assert.areEqual("true,false", [await router.isOutAsync(teammate), await router.isOutAsync(teammate, undefined, pinned)].join());
  }

  private static teammate(sustain: boolean, resetsSoonestFirst: boolean, fallbacks: readonly string[]): Teammate {
    const now = new Date(0).toISOString();
    return new Teammate("teammate-1", "Bob", "Implement", "work", Harness.Provider, "model-b", "low", now, now, null, null, null, [], sustain,
      fallbacks.map(t => new TeammateFallback(t, null, null)), resetsSoonestFirst);
  }

  private static usage(providerId: string, resets: readonly (number | null)[]): PlanUsage {
    const names = [PlanWindowName.FiveHour, PlanWindowName.Weekly];
    const windows = resets.map((t, index) => new PlanWindow(names[index] ?? PlanWindowName.WeeklyOpus, 10, Object.isNull(t) ? null : new Date(t).toISOString()));
    return new PlanUsage("fake", providerId, windows, new Date(0).toISOString());
  }
}
