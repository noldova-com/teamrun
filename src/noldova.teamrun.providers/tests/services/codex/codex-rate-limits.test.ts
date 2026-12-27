/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { PlanWindow } from "@noldova/teamrun.protocol";
import { CodexRateLimits } from "@noldova/teamrun.providers";

@TestClass
export class CodexRateLimitsTests {
  @TestMethod
  public namesTheFiveHourAndWeeklyWindowsByTheirLength(): void {
    const limits = new CodexRateLimits();

    const windows = limits.merge({ limitId: "codex", primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1_792_656_000 },
      secondary: { usedPercent: 40.5, windowDurationMins: 10080, resetsAt: null } });

    Assert.areEqual("FiveHour 12 2026-10-22T08:00:00.000Z,Weekly 40.5 null", CodexRateLimitsTests.format(windows));
  }

  @TestMethod
  public namesTheDailyMonthlyAndYearlyWindowsAlsoWhereTheirLengthIsALittleOff(): void {
    const named = (minutes: number): string =>
      CodexRateLimitsTests.format(new CodexRateLimits().merge({ primary: { usedPercent: 100, windowDurationMins: minutes } }));

    Assert.areEqual("Daily 100 null,Monthly 100 null,Yearly 100 null", [1440, 43_200, 525_600].map(named).join(","));
    Assert.areEqual("FiveHour 100 null,Weekly 100 null,Monthly 100 null,Yearly 100 null", [299, 10_079, 44_640, 527_040].map(named).join(","));
    Assert.areEqual(",,", [284, 316, 20_160].map(named).join(","));
  }

  @TestMethod
  public keepsEarlierWindowsThatALaterReportLeavesOut(): void {
    const limits = new CodexRateLimits();

    limits.merge({ limitId: null, primary: { usedPercent: 12, windowDurationMins: 300 }, secondary: null });
    const merged = limits.merge({ secondary: { usedPercent: 41, windowDurationMins: 10080 } });
    const replaced = limits.merge({ primary: { usedPercent: 15, windowDurationMins: 300 } });

    Assert.areEqual("FiveHour 12 null,Weekly 41 null", CodexRateLimitsTests.format(merged));
    Assert.areEqual("FiveHour 15 null,Weekly 41 null", CodexRateLimitsTests.format(replaced));
  }

  @TestMethod
  public dropsOtherLimitsAndWindowsItCannotName(): void {
    const limits = new CodexRateLimits();

    const other = limits.merge({ limitId: "codex_other_model", primary: { usedPercent: 90, windowDurationMins: 300 } });
    const unnamed = limits.merge({ primary: { usedPercent: 5, windowDurationMins: 60 }, secondary: { usedPercent: "5", windowDurationMins: 10080 } });

    Assert.isNull(other);
    Assert.isNull(limits.merge("rate limits"));
    Assert.isNull(limits.merge(undefined));
    Assert.areEqual("", CodexRateLimitsTests.format(unnamed));
  }

  @TestMethod
  public readsTheCreditsAsUnlimitedOrTheirBalanceAndHidesThemWithoutCredits(): void {
    const limits = new CodexRateLimits();

    const unlimited = limits.merge({ primary: { usedPercent: 12, windowDurationMins: 300 }, credits: { hasCredits: true, unlimited: true, balance: null } });
    const balance = limits.merge({ credits: { hasCredits: true, unlimited: false, balance: " 12.5 " } });
    const kept = limits.merge({ credits: null });
    const none = limits.merge({ credits: { hasCredits: false, unlimited: false, balance: "40" } });

    Assert.areEqual("FiveHour 12 null,Credits unlimited", CodexRateLimitsTests.formatCredits(unlimited));
    Assert.areEqual("FiveHour 12 null,Credits 12.5", CodexRateLimitsTests.formatCredits(balance));
    Assert.areEqual("FiveHour 12 null,Credits 12.5", CodexRateLimitsTests.formatCredits(kept));
    Assert.areEqual("FiveHour 12 null", CodexRateLimitsTests.formatCredits(none));
  }

  @TestMethod
  public replacesTheWindowsWithAWholeReadAndKeepsThemWhenItCannotReadIt(): void {
    const limits = new CodexRateLimits();
    limits.merge({ primary: { usedPercent: 100, windowDurationMins: 300 }, secondary: { usedPercent: 60, windowDurationMins: 10080 } });

    const read = limits.read({ limitId: "codex", primary: null, secondary: { usedPercent: 0, windowDurationMins: 10080 } });
    const unread = limits.read("rate limits");
    const kept = limits.merge({});

    Assert.areEqual("Weekly 0 null", CodexRateLimitsTests.format(read));
    Assert.isNull(unread);
    Assert.areEqual("Weekly 0 null", CodexRateLimitsTests.format(kept));
  }

  @TestMethod
  public readsTheResetsItCanUseAndNoneWithoutACount(): void {
    const credits = [{ id: "a", status: "available", expiresAt: 1_792_656_000 }, { id: "b", status: "redeemed", expiresAt: 1_792_656_000 }, { id: " ", status: "available" },
      { status: "available" }, "c", { id: "d", status: "available", expiresAt: null }];
    const format = (value: JsonValue | undefined): string => {
      const resets = CodexRateLimits.resetsOf(value);
      return Object.isNull(resets) ? "none" : `${resets.available} ${resets.known.map(t => `${t.id} ${t.expiresAt}`).join(",")}`;
    };

    Assert.areEqual("2 a 2026-10-22T08:00:00.000Z,d null", format({ availableCount: 2, credits }));
    Assert.areEqual("3 ", format({ availableCount: 3, credits: null }));
    const dated = [{ id: "open", status: "available", expiresAt: null }, { id: "plain", status: "available", expiresAt: null }, { id: "late", status: "available", expiresAt: 1_793_260_800 },
      { id: "early", status: "available", expiresAt: 1_792_656_000 }];
    Assert.areEqual("5 early 2026-10-22T08:00:00.000Z,late 2026-10-29T08:00:00.000Z,open null,plain null", format({ availableCount: 5, credits: dated }));
    Assert.areEqual("1 early 2026-10-22T08:00:00.000Z", format({ availableCount: 1, credits: dated }));
    Assert.areEqual("none|none|none|none", [undefined, null, { availableCount: 0, credits: [] }, { availableCount: "2", credits: null }].map(format).join("|"));
  }

  @TestMethod
  public readsWhatCodexCallsAResetAndWhatItSaysItGivesBack(): void {
    const read = (title: JsonValue, description: JsonValue): string => {
      const reset = CodexRateLimits.resetsOf({ availableCount: 1, credits: [{ id: "a", status: "available", expiresAt: null, title, description }] })?.next;
      return `${reset?.title}|${reset?.description}`;
    };

    Assert.areEqual("5-hour reset|Resets your 5-hour limit.", read(" 5-hour reset ", "Resets your 5-hour limit."));
    Assert.areEqual("null|null", read(null, null));
    Assert.areEqual("null|null", read(" ", 5));
  }

  @TestMethod
  public hidesCreditsWhoseBalanceItCannotRead(): void {
    for (const balance of [null, "", " ", "plenty", "-3", 12]) {
      const limits = new CodexRateLimits();
      limits.merge({ credits: { hasCredits: true, unlimited: false, balance: "1" } });

      Assert.areEqual("", CodexRateLimitsTests.formatCredits(limits.merge({ credits: { hasCredits: true, unlimited: false, balance } })), String(balance));
    }
  }

  private static formatCredits(windows: readonly PlanWindow[] | null): string {
    return (windows ?? []).map(t => t.name === "Credits" ? `${t.name} ${t.unlimited ? "unlimited" : t.balance}` : `${t.name} ${t.usedPercent} ${t.resetsAt}`)
      .join(",");
  }

  private static format(windows: readonly PlanWindow[] | null): string {
    return (windows ?? []).map(t => `${t.name} ${t.usedPercent} ${t.resetsAt}`).join(",");
  }
}
