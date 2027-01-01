/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PlanUsage, PlanUsageParams, PlanWindow, PlanWindowName } from "@noldova/teamrun.protocol";

@TestClass
export class PlanUsageTests {
  private static readonly usage: object = {
    kind: "codex", providerId: "acc-1",
    windows: [
      { name: "FiveHour", usedPercent: 42.5, resetsAt: "2026-10-22T05:00:00.000Z", used: null, allowance: null, unlimited: false, balance: null, pool: null },
      { name: "MonthlyPremiumRequests", usedPercent: 101, resetsAt: null, used: 303.5, allowance: 300, unlimited: false, balance: null, pool: null },
      { name: "MonthlyChatRequests", usedPercent: null, resetsAt: null, used: null, allowance: null, unlimited: true, balance: null, pool: null },
      { name: "Credits", usedPercent: null, resetsAt: null, used: null, allowance: null, unlimited: false, balance: 12.5, pool: null }
    ],
    readAt: "2026-10-22T01:00:00.000Z",
    plan: "pro",
    usedUp: true,
    usedUpUntil: "2026-10-22T05:00:00.000Z",
    pool: null,
    resets: null,
    refusedWindow: null
  };

  @TestMethod
  public roundTripsThroughJson(): void {
    const usage = PlanUsage.fromJson(PlanUsageTests.usage);
    const params = { kind: "claude", providerId: null };

    Assert.areEqual(JSON.stringify(PlanUsageTests.usage), JSON.stringify(usage.toJson()));
    Assert.areEqual(PlanWindowName.FiveHour, usage.windows[0]!.name);
    Assert.areEqual(300, usage.windows[1]!.allowance);
    Assert.isTrue(usage.windows[2]!.unlimited);
    Assert.areEqual(12.5, usage.windows[3]!.balance);
    Assert.areEqual("true 2026-10-22T05:00:00.000Z", `${usage.usedUp} ${usage.usedUpUntil}`);
    Assert.areEqual(JSON.stringify(params), JSON.stringify(PlanUsageParams.fromJson(params).toJson()));
  }

  @TestMethod
  public readsAnOlderReportWithNoPlanAsNoneAndRefusesABlankOne(): void {
    const { plan, ...older } = PlanUsageTests.usage as { plan: string };

    Assert.areEqual("pro", plan);
    Assert.isNull(PlanUsage.fromJson(older).plan);
    Assert.isNull(new PlanUsage("codex", null, [], "2026-10-22T01:00:00.000Z").plan);
    Assert.isNull(PlanUsage.fromJson({ ...older, plan: null }).plan);
    Assert.throws(() => new PlanUsage("codex", null, [], "2026-10-22T01:00:00.000Z", " "), ArgumentException);
    Assert.throws(() => PlanUsage.fromJson({ ...older, plan: 1 }), JsonException);
  }

  @TestMethod
  public readsAnOlderReportWithoutTheUsedUpStateAsNotUsedUpAndRefusesAnEndWithoutIt(): void {
    const { usedUp, usedUpUntil, ...older } = PlanUsageTests.usage as { usedUp: boolean; usedUpUntil: string };
    const unknown = PlanUsage.fromJson({ ...older, usedUp: true, usedUpUntil: null });

    Assert.isTrue(usedUp);
    Assert.areEqual("false null", `${PlanUsage.fromJson(older).usedUp} ${PlanUsage.fromJson(older).usedUpUntil}`);
    Assert.areEqual("false null", `${new PlanUsage("codex", null, [], "2026-10-22T01:00:00.000Z").usedUp} ${new PlanUsage("codex", null, [], "2026-10-22T01:00:00.000Z").usedUpUntil}`);
    Assert.areEqual("true null", `${unknown.usedUp} ${unknown.usedUpUntil}`);
    Assert.throws(() => new PlanUsage("codex", null, [], "2026-10-22T01:00:00.000Z", null, false, usedUpUntil), ArgumentException);
    Assert.throws(() => new PlanUsage("codex", null, [], "2026-10-22T01:00:00.000Z", null, true, " "), ArgumentException);
    Assert.throws(() => PlanUsage.fromJson({ ...older, usedUp: "yes" }), JsonException);
  }

  @TestMethod
  public findsAWindowUsedUpWhenItsPercentRoundsToAWholeWindowOrElseItsCountReachesItsAllowance(): void {
    const windows = [new PlanWindow(PlanWindowName.FiveHour, 99.4, null), new PlanWindow(PlanWindowName.FiveHour, 99.5, null), new PlanWindow(PlanWindowName.Weekly, 140, null),
      new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, 299, 300), new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, 300, 300),
      new PlanWindow(PlanWindowName.MonthlyPremiumRequests, 50, null, 300, 300), new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, 0, 0),
      new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, null, null, true), new PlanWindow(PlanWindowName.Credits, null, null, null, null, false, 0)];

    Assert.areEqual("false,true,true,false,true,false,false,false,false", windows.map(t => t.isUsedUp).join());
    Assert.areEqual("99,100,140,100,100,50,0,0,0", windows.map(t => t.percent).join());
  }

  @TestMethod
  public namesTheWindowAStopIsFor(): void {
    const { FiveHour, Weekly, WeeklyOpus } = PlanWindowName;
    const at = (hour: number, seconds: number = 0): string => new Date(Date.UTC(2026, 9, 22, hour, 0, seconds)).toISOString();
    const stopped = (until: string | null, usedUp: boolean, ...windows: PlanWindow[]): string =>
      new PlanUsage("codex", "a1", windows, at(0), null, usedUp, until).stoppedWindow?.name ?? "-";
    const five = (percent: number, reset: string | null = at(5)): PlanWindow => new PlanWindow(FiveHour, percent, reset);
    const week = (percent: number): PlanWindow => new PlanWindow(Weekly, percent, at(9));

    Assert.areEqual("FiveHour,Weekly,FiveHour,Weekly", [stopped(at(5), true, week(99), five(97)), stopped(at(9), true, five(100), week(100)),
      stopped(at(5, 59), true, five(97), week(20)), stopped(null, true, five(20), week(100))].join());
    Assert.areEqual("Weekly", stopped(at(9), true, new PlanWindow(WeeklyOpus, 40, at(9)), week(98)));
    Assert.areEqual("-,-,-,-", [stopped(at(6), true, five(97), week(20)), stopped(null, true, five(97, null)), stopped(at(5), true),
      stopped(null, false, five(100))].join());
  }

  @TestMethod
  public namesThePoolOfItsWindowsAndRefusesWindowsOfTwo(): void {
    const of = (name: PlanWindowName, pool: string | null): PlanWindow => new PlanWindow(name, 1, null, null, null, false, null, pool);
    const at = "2026-10-22T01:00:00.000Z";
    const usage = new PlanUsage("antigravity", "a1", [of(PlanWindowName.FiveHour, "gemini"), of(PlanWindowName.Weekly, "gemini")], at);

    Assert.areEqual("gemini", PlanUsage.fromJson(usage.toJson()).pool);
    Assert.areEqual("null,null", [[], [of(PlanWindowName.Weekly, null)]].map(t => String(new PlanUsage("codex", null, t, at).pool)).join(","));
    Assert.isNull(PlanWindow.fromJson({ name: "Weekly", usedPercent: 1, resetsAt: null, used: null, allowance: null, unlimited: false, balance: null }).pool);
    Assert.throws(() => new PlanUsage("antigravity", "a1", [of(PlanWindowName.FiveHour, "gemini"), of(PlanWindowName.Weekly, "3p")], at), ArgumentException);
    Assert.throws(() => of(PlanWindowName.Weekly, " "), ArgumentException);
    Assert.throws(() => new PlanUsage("antigravity", "a1", [], at, null, true, null, " "), ArgumentException);
    Assert.throws(() => new PlanUsage("antigravity", "a1", [of(PlanWindowName.FiveHour, "gemini")], at, null, true, null, "3p"), ArgumentException);
  }

  @TestMethod
  public namesTheRefusedWindowAsLastReadWhereItsWindowsLackItAndAsTheyHaveItOtherwise(): void {
    const [at, until] = ["2026-10-22T01:00:00.000Z", "2026-10-22T05:00:00.000Z"];
    const refused = new PlanWindow(PlanWindowName.FiveHour, 99, until);
    const week = new PlanWindow(PlanWindowName.Weekly, 100, until);
    const read = (...windows: PlanWindow[]): PlanUsage =>
      PlanUsage.fromJson(new PlanUsage("codex", "a1", windows, at, null, true, until, null, null, refused).toJson());
    const { refusedWindow, ...older } = read().toJson();

    Assert.areEqual("FiveHour 99,FiveHour 99,FiveHour 97", [read(), read(week), read(week, new PlanWindow(PlanWindowName.FiveHour, 97, until))]
      .map(t => `${t.stoppedWindow?.name} ${t.stoppedWindow?.percent}`).join());
    Assert.areEqual(JSON.stringify(refused.toJson()), JSON.stringify(refusedWindow));
    Assert.isNull(PlanUsage.fromJson(older).stoppedWindow);
    Assert.throws(() => new PlanUsage("codex", "a1", [], at, null, false, null, null, null, refused), ArgumentException);
  }

  @TestMethod
  public keepsThePoolOfAReportWithoutWindowsAndReadsAnOlderReportsFromItsWindows(): void {
    const at = "2026-10-22T01:00:00.000Z";
    const stopped = new PlanUsage("antigravity", "a1", [], at, null, true, null, "gemini");
    const { pool, ...older } = new PlanUsage("antigravity", "a1", [new PlanWindow(PlanWindowName.Weekly, 1, null, null, null, false, null, "3p")], at).toJson();

    Assert.areEqual("gemini 3p 3p", `${PlanUsage.fromJson(stopped.toJson()).pool} ${String(pool)} ${PlanUsage.fromJson(older).pool}`);
  }

  @TestMethod
  public countsOnlyAResetThatIsStillToCome(): void {
    const at = (time: number | null): PlanWindow => new PlanWindow(PlanWindowName.Weekly, 1, Object.isNull(time) ? null : new Date(time).toISOString());
    const usageOf = (...windows: readonly PlanWindow[]): PlanUsage => new PlanUsage("codex", null, windows, "2026-10-22T01:00:00.000Z");
    const both = usageOf(at(1000), new PlanWindow(PlanWindowName.FiveHour, 1, new Date(3000).toISOString()));

    Assert.areEqual("1000,3000,3000,Infinity", [999, 1000, 2999, 3000].map(t => both.soonestResetAfter(t)).join());
    Assert.areEqual("false,true,true", [999, 1000, 3000].map(t => both.hasPassedReset(t)).join());
    Assert.areEqual("Infinity,false", [usageOf(at(null)).soonestResetAfter(0), usageOf().hasPassedReset(0)].join());
  }

  @TestMethod
  public refusesBadWindowsAndNames(): void {
    const week = new PlanWindow(PlanWindowName.Weekly, 1, null);

    Assert.throws(() => new PlanWindow(PlanWindowName.Weekly, -1, null), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.Weekly, Number.POSITIVE_INFINITY, null), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.Weekly, 1, " "), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.Weekly, null, null), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.Weekly, 1, null, null, null, true), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.Credits, null, null, null, null, true, 1), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, 1, null), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, null, 1), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, -1, 1), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, 1, Number.POSITIVE_INFINITY), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.Credits, null, null, null, null, false, -1), ArgumentException);
    Assert.throws(() => new PlanWindow(PlanWindowName.Credits, null, null, null, null, false, Number.NaN), ArgumentException);
    Assert.throws(() => new PlanUsage("codex", null, [week, week], "2026-10-22T01:00:00.000Z"), ArgumentException);
    Assert.throws(() => new PlanUsage("codex", " ", [], "2026-10-22T01:00:00.000Z"), ArgumentException);
    Assert.throws(() => new PlanUsage("codex", null, [], " "), ArgumentException);
    Assert.throws(() => new PlanUsageParams("codex", " "), ArgumentException);
    Assert.throws(() => PlanWindow.fromJson({ name: "Hourly", usedPercent: 1, resetsAt: null, used: null, allowance: null, unlimited: false, balance: null }),
      JsonException);
    Assert.throws(() => PlanWindow.fromJson({ name: "Weekly", usedPercent: 1, resetsAt: null }), JsonException);
  }
}
