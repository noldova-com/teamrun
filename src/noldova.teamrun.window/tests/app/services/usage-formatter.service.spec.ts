/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { StatusBarItemState } from "@noldova/desktop.window";
import {
  ContextUsage, Message, MessageAuthor, MessageStatus, ObservedSettings, PlanUsage, PlanWindow, PlanWindowName, Provenance, ReplyUsage, RequestedSettings,
  UsageReset, UsageResets
} from "@noldova/teamrun.protocol";

import { UsageLevel } from "../../../src/app/enums/usage-level";
import type { ReplyStats } from "../../../src/app/models/reply-stats";
import { ClockService } from "../../../src/app/services/clock.service";
import { TimeFormatService } from "../../../src/app/services/time-format.service";
import { UsageFormatterService } from "../../../src/app/services/usage-formatter.service";
import { Resources } from "../../../src/resources";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("UsageFormatterService", () => {
  const now = new Date(2026, 9, 22, 9, 30);
  const at = (day: number, hour: number, minute: number): string => new Date(2026, 9, day, hour, minute).toISOString();
  const formatter = (): UsageFormatterService => {
    TestBed.configureTestingModule({ providers: [{ provide: ClockService, useValue: new FakeClock(now.getTime()) }] });
    return TestBed.inject(UsageFormatterService);
  };
  const reply = (usage: ReplyUsage | null, startedAt: string | null = "2026-10-22T08:00:00.000Z", endedAt: string | null = "2026-10-22T08:01:05.000Z"): Message =>
    new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", Object.isNull(endedAt) ? MessageStatus.Running : MessageStatus.Completed, [],
      new Provenance("a1", SampleData.provenance.requested, SampleData.provenance.observed, "s1", false, null, null, usage), SampleData.timestamp, startedAt, endedAt);
  const ofKind = (kind: string, usage: ReplyUsage | null, observed: string | null = kind): Message =>
    new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed, [], new Provenance("a1", new RequestedSettings(kind, null, null),
      new ObservedSettings(observed, null, null, "1.0"), "s1", false, null, null, usage), SampleData.timestamp, null, "2026-10-22T08:01:05.000Z");
  const rowsOf = (stats: ReplyStats | null): string[] => stats?.rows.map(t => `${t.isPart ? "  " : ""}${t.label}: ${t.value}`) ?? [];
  const plan = (...windows: PlanWindow[]): PlanUsage => new PlanUsage("claude", "a1", windows, "2026-10-22T09:00:00.000Z");
  const limits = (usage: UsageFormatterService, shown: PlanUsage): readonly (readonly unknown[])[] =>
    usage.limitsOf(shown).map(t => [t.label, t.percent, t.text, t.level, t.description]);

  it("says at what time the next reset expires within a day, today or tomorrow, and its date before that", () => {
    const usage = formatter();
    const now = new Date(2026, 11, 24, 9, 0).getTime();
    const said = (day: number, hour: number, minute: number): string =>
      usage.resetsLine(new UsageResets(2, [new UsageReset("r1", new Date(2026, 11, day, hour, minute).toISOString())]), now);

    expect([said(24, 20, 26), said(25, 8, 59), said(25, 9, 0)])
      .toEqual(["2 free resets, use one by 8:26 PM today", "2 free resets, use one by 8:59 AM tomorrow", "2 free resets, use one by Dec 25"]);
  });

  it("says before a reset is used what it is, what the provider says it gives back and what is left, and nothing left once a limit is used up or none is known", () => {
    const usage = formatter();
    const short = new UsageReset("r1", new Date(2026, 11, 25, 12).toISOString(), "5-hour reset", "Resets your 5-hour limit");
    const asked = (reset: UsageReset, ...windows: PlanWindow[]): string => usage.resetQuestion(plan(...windows), reset, new Date(2026, 11, 1).getTime());
    const week = new PlanWindow(PlanWindowName.Weekly, 62, null);
    const five = (used: number): PlanWindow => new PlanWindow(PlanWindowName.FiveHour, used, null);

    expect(asked(short, five(100), week)).toBe("Use this reset now? 5-hour reset, ends Dec 25. Resets your 5-hour limit. You can't undo this.");
    expect(asked(new UsageReset("r2", null, null, "Does it all!"))).toBe("Use this reset now? Full reset, no end date. Does it all! You can't undo this.");
    expect(asked(new UsageReset("r2", null), week, five(12)))
      .toBe("Use this reset now? Full reset, no end date. You still have 88% of these 5 hours and 38% of this week left. You can't undo this.");

    const counted = (available: number, ...windows: PlanWindow[]): string => usage.unnamedResetQuestion(plan(...windows), available);
    const plain = "Use your free reset now? You can't undo this.";
    expect(counted(1, five(12))).toBe("Use your free reset now? You still have 88% of these 5 hours left. You can't undo this.");
    expect(counted(1, new PlanWindow(PlanWindowName.WeeklyOpus, 40, null))).toBe("Use your free reset now? You still have 60% of the Weekly Opus limit left. You can't undo this.");
    expect([counted(1, week, five(100)), counted(1, new PlanWindow(PlanWindowName.MonthlyCompletions, null, null, null, null, true)),
      usage.unnamedResetQuestion(new PlanUsage("codex", "a1", [week], SampleData.timestamp, null, true), 1)]).toEqual([plain, plain, plain]);
    expect(counted(2, week)).toBe("Use one free reset now? You still have 38% of this week left. You can't undo this.");
    expect(counted(3)).toBe("Use one free reset now? You'll have 2 left. You can't undo this.");
    expect(counted(1, ...[PlanWindowName.Yearly, PlanWindowName.Monthly, PlanWindowName.Daily].map(t => new PlanWindow(t, 40, null))))
      .toContain("60% of today and 60% of this month and 60% of this year left");
    expect(limits(usage, plan(new PlanWindow(PlanWindowName.Monthly, 40, null), new PlanWindow(PlanWindowName.Daily, 40, null))).map(t => t[0]))
      .toEqual(["Day", "Month"]);
  });

  it("names a reset by its kind and its end, and the only one in the row by its kind when the provider names it", () => {
    const usage = formatter();
    const now = new Date(2026, 11, 24, 9).getTime();
    const ends = (day: number, hour: number, title: string | null = null): UsageReset => new UsageReset(`${day}`, new Date(2026, 11, day, hour, 30).toISOString(), title);

    expect([usage.resetName(ends(30, 9), now), usage.resetName(ends(24, 20, "5-hour reset"), now), usage.resetName(new UsageReset("open", null), now)])
      .toEqual(["Full reset, ends Dec 30", "5-hour reset, ends 8:30 PM today", "Full reset, no end date"]);
    const line = (available: number, ...known: UsageReset[]): string => usage.resetsLine(new UsageResets(available, known), now);
    expect([line(1, ends(30, 9)), line(1, ends(30, 9, "5-hour reset")), line(1, new UsageReset("open", null, "5-hour reset"))])
      .toEqual(["1 free reset, use it by Dec 30", "5-hour reset, use it by Dec 30", "5-hour reset"]);
    expect([line(2, new UsageReset("open", null), ends(27, 9, "5-hour reset")), line(2, new UsageReset("open", null))]).toEqual(["2 free resets, use one by Dec 27", "2 free resets"]);
  });

  it("rounds the context in use to a percent of the window, caps it at full, and places the compact point the same way", () => {
    const usage = formatter();

    expect([usage.contextPercent(new ContextUsage(86_400, 100_000, null)), usage.compactPercent(new ContextUsage(86_400, 100_000, null))]).toEqual([86, null]);
    expect([usage.contextPercent(new ContextUsage(250_000, 200_000, 180_000)), usage.compactPercent(new ContextUsage(250_000, 200_000, 180_000))])
      .toEqual([100, 90]);
  });

  it("says whose session holds how many tokens, and where it compacts only when the provider sends it", () => {
    const usage = formatter();

    expect(usage.contextDetail(new ContextUsage(172_000, 200_000, 180_000), "Ada")).toBe("Ada's session holds 172,000 of 200,000 tokens. It compacts at 90%.");
    expect(usage.contextDetail(new ContextUsage(9_500, 128_000, null), "Codex")).toBe("Codex's session holds 9,500 of 128,000 tokens.");
  });

  it("shows the last question's reported cost even without token counts", () => {
    const usage = formatter();
    expect(usage.questionUsage(new ReplyUsage(null, null, 0.0421, null))).toBe("Last question from another program · No token counts · $0.04");
  });

  it("joins the reply's tokens, time and cost, and leaves out each figure the provider didn't send", () => {
    const usage = formatter();

    expect(usage.replyStats(reply(new ReplyUsage(12_345, 678, 0.0421, null)))).toBe("12,345 tokens in · 678 tokens out · 1m 5s · $0.04");
    expect(usage.replyStats(reply(new ReplyUsage(null, 40, 0.0031, null)))).toBe("40 tokens out · 1m 5s · $0.0031");
    expect(usage.replyStats(reply(new ReplyUsage(10, null, null, null), null))).toBe("10 tokens in");
    expect(usage.replyStats(reply(new ReplyUsage(null, null, 0, null), "2026-10-22T08:00:00.000Z", null))).toBe("$0.00");
  });

  it("shows a finished reply's time alone when its provider sent no tokens or cost, and nothing for a person or a reply still working", () => {
    const usage = formatter();

    expect(usage.replyStats(reply(null))).toBe("1m 5s");
    expect(usage.replyStats(reply(new ReplyUsage(null, null, null, new ContextUsage(1, 2, null))))).toBe("1m 5s");
    expect(usage.replyStats(SampleData.userMessage)).toBeNull();
    expect(usage.replyStats(reply(null, "2026-10-22T08:00:00.000Z", null))).toBeNull();
  });

  it("labels the stats button with compact tokens in and out, else the context percentage, else nothing", () => {
    const usage = formatter();
    const context = new ContextUsage(84_000, 200_000, null);

    expect([new ReplyUsage(260_412, 1_534, null, context), new ReplyUsage(999, null, null, null), new ReplyUsage(null, 1_250_000, null, null),
      new ReplyUsage(null, null, 0.5, context), new ReplyUsage(null, null, 0.5, null)].map(t => usage.statsOf(reply(t), null)?.label))
      .toEqual(["260K in · 1.5K out", "999 in", "1.3M out", "42% context", null]);
  });

  it("lists each reported figure once, the cache and new input under tokens in and reasoning under tokens out, then cost, context, time and model", () => {
    const usage = formatter();
    const stats = usage.statsOf(reply(new ReplyUsage(260_000, 1_500, 0.0031, new ContextUsage(84_000, 200_000, null), 200_000, 10_000, 600)), "gpt-5 · high");

    expect([stats?.note, rowsOf(stats)]).toEqual([null, ["Tokens in: 260,000", "  From cache: 200,000", "  Written to cache: 10,000", "  New: 50,000",
      "Tokens out: 1,500", "  Reasoning: 600", "Cost: $0.0031", "Context: 42% of 200,000 tokens", "Time worked: 1m 5s", "Model: gpt-5 · high"]]);
    expect(rowsOf(usage.statsOf(reply(new ReplyUsage(500, null, null, null, null, 120)), null)))
      .toEqual(["Tokens in: 500", "  Written to cache: 120", "  New: 380", "Time worked: 1m 5s"]);
    expect(rowsOf(usage.statsOf(reply(new ReplyUsage(500, null, null, null, 200)), null)))
      .toEqual(["Tokens in: 500", "  From cache: 200", "  New: 300", "Time worked: 1m 5s"]);
    expect(rowsOf(usage.statsOf(reply(new ReplyUsage(500, 10, null, null)), null))).toEqual(["Tokens in: 500", "Tokens out: 10", "Time worked: 1m 5s"]);
    expect(rowsOf(usage.statsOf(reply(new ReplyUsage(500, 10, null, null)), "gpt-5", "8m 25s")).slice(2))
      .toEqual(["Time worked: 1m 5s", "Time in background: 8m 25s", "Model: gpt-5"]);
  });

  it("works out new input only for Claude and Codex, whose input holds the cache counts, and never below zero", () => {
    const usage = formatter();
    const cached = new ReplyUsage(1_000, 10, null, null, 900, 300);

    expect(["claude", "codex", "grok", "copilot"].map(t => rowsOf(usage.statsOf(ofKind(t, cached), null)).find(row => row.includes("New")) ?? null))
      .toEqual(["  New: 0", "  New: 0", null, null]);
    expect(rowsOf(usage.statsOf(ofKind("grok", cached, null), null)).slice(0, 4))
      .toEqual(["Tokens in: 1,000", "  From cache: 900", "  Written to cache: 300", "Tokens out: 10"]);
  });

  it("says no token counts were reported when neither tokens in nor out came, and keeps cache and reasoning counts as figures of their own then", () => {
    const usage = formatter();
    const stats = usage.statsOf(reply(new ReplyUsage(null, null, null, null, 40, null, 7)), null);

    expect([stats?.note, rowsOf(stats)]).toEqual([Resources.noTokensReportedText, ["From cache: 40", "Reasoning: 7", "Time worked: 1m 5s"]]);
    expect([usage.statsOf(reply(null), null)?.note, rowsOf(usage.statsOf(reply(null, null), null))]).toEqual([Resources.noTokensReportedText, []]);
    expect(usage.statsOf(SampleData.userMessage, null)).toBeNull();
  });

  it("adds up the replies under one header, with the last context, and lists each with its time, counts and cost", () => {
    const usage = formatter();
    const replies = [reply(new ReplyUsage(8_000, 600, 0.05, new ContextUsage(60_000, 200_000, null), 5_000, 1_000, 100)),
      reply(new ReplyUsage(4_000, 300, 0.03, new ContextUsage(84_000, 200_000, null), 3_000, null, null))];
    const stats = usage.groupStatsOf(replies, ["opus · high", "opus · high"]);

    expect([stats?.note, rowsOf(stats)]).toEqual([null, ["Tokens in: 12,000", "  From cache: 8,000", "  Written to cache: 1,000 from 1 of 2 replies", "  New: 3,000",
      "Tokens out: 900", "  Reasoning: 100 from 1 of 2 replies", "Cost: $0.08", "Context: 42% of 200,000 tokens", "Time worked: 2m 10s", "Model: opus · high"]]);
    expect(stats?.replies.map(t => t.value)).toEqual(["8,000 tokens in · 600 tokens out · 1m 5s · $0.05", "4,000 tokens in · 300 tokens out · 1m 5s · $0.03"]);
    expect(stats?.replies.map(t => t.label)).toEqual([1, 2].map(() => TestBed.inject(TimeFormatService).time(Date.parse(SampleData.timestamp))));
  });

  it("says how many replies a total comes from when some reported no cost or no tokens", () => {
    const usage = formatter();
    const stats = usage.groupStatsOf([reply(new ReplyUsage(8_000, 600, 0.05, null)), reply(new ReplyUsage(4_000, 300, null, null)), reply(null, null)], [null, null, null]);

    expect([stats?.note, rowsOf(stats)]).toEqual([null, ["Tokens in: 12,000 from 2 of 3 replies", "Tokens out: 900 from 2 of 3 replies",
      "Cost: $0.05 from 1 of 3 replies", "Time worked: 2m 10s from 2 of 3 replies"]]);
    expect(stats?.replies.map(t => t.value)).toEqual(["8,000 tokens in · 600 tokens out · 1m 5s · $0.05", "4,000 tokens in · 300 tokens out · 1m 5s", "No token counts"]);
  });

  it("names each reply's model on its own line when the replies used different ones, and works out no new input across providers that count it differently", () => {
    const usage = formatter();
    const cached = new ReplyUsage(1_000, 10, null, null, 900);
    const mixed = usage.groupStatsOf([ofKind("claude", cached), ofKind("grok", cached)], ["opus · high", null]);

    expect(rowsOf(mixed)).toEqual(["Tokens in: 2,000", "  From cache: 1,800", "Tokens out: 20"]);
    expect(mixed?.replies.map(t => t.value)).toEqual(["opus · high · 1,000 tokens in · 10 tokens out", "1,000 tokens in · 10 tokens out"]);
    expect(rowsOf(usage.groupStatsOf([ofKind("claude", cached), ofKind("codex", cached), ofKind("grok", null)], [null, null, null])))
      .toEqual(["Tokens in: 2,000 from 2 of 3 replies", "  From cache: 1,800 from 2 of 3 replies", "  New: 200 from 2 of 3 replies", "Tokens out: 20 from 2 of 3 replies"]);
  });

  it("leaves new input out when a reply reported its input without any cache count, and takes no cached input from another reply's", () => {
    const usage = formatter();
    const cached = new ReplyUsage(1_000, 10, null, null, 900);
    const totalsWith = (other: ReplyUsage): readonly string[] => rowsOf(usage.groupStatsOf([ofKind("claude", cached), ofKind("claude", other)], [null, null]));

    expect(totalsWith(new ReplyUsage(4_000, 20, null, null))).toEqual(["Tokens in: 5,000", "  From cache: 900 from 1 of 2 replies", "Tokens out: 30"]);
    expect(totalsWith(new ReplyUsage(null, 20, null, null, 5_000)))
      .toEqual(["Tokens in: 1,000 from 1 of 2 replies", "  From cache: 5,900", "  New: 100 from 1 of 2 replies", "Tokens out: 30"]);
  });

  it("dates each reply's line when the replies are from more than one day, and says which had no text", () => {
    const usage = formatter();
    const startedOn = (id: string, day: number): Message => new Message(id, "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed, [],
      SampleData.provenance, at(21, 23, 49), at(day, 23, 50), at(day, 23, 51));
    const stats = usage.groupStatsOf([startedOn("m2", 21), startedOn("m3", 22)], [null, null], new Set(["m3"]));

    expect(stats?.replies.map(t => `${t.label}: ${t.value}`)).toEqual(["Oct 21, 11:50 PM: 1m 0s", "Oct 22, 11:50 PM: No text · 1m 0s"]);
  });

  it("says no reply under the header reported token counts, and shows no totals when none carries settings", () => {
    const usage = formatter();

    expect([usage.groupStatsOf([reply(null), reply(null)], [null, null])].map(t => [t?.note, rowsOf(t)]))
      .toEqual([[Resources.noTokensReportedByAnyText, ["Time worked: 2m 10s"]]]);
    expect(usage.groupStatsOf([SampleData.userMessage, SampleData.userMessage], [null, null])).toBeNull();
    expect(rowsOf(usage.groupStatsOf([SampleData.userMessage, ofKind("claude", new ReplyUsage(10, null, null, null))], [null, null]))).toEqual(["Tokens in: 10 from 1 of 2 replies"]);
  });

  it("lists the plan's windows in a fixed order with a time for a reset today and a date for a later one", () => {
    const usage = formatter();
    const windows = plan(
      new PlanWindow(PlanWindowName.Weekly, 41.6, at(27, 14, 0)),
      new PlanWindow(PlanWindowName.FiveHour, 12.2, at(22, 13, 5)),
      new PlanWindow(PlanWindowName.MonthlyPremiumRequests, 3, null));

    expect(usage.planLines(windows))
      .toEqual(["5-hour: 12% used, resets 1:05 PM", "Weekly: 42% used, resets Oct 27, 2026, 2:00 PM", "Monthly premium requests: 3% used, no reset time reported"]);
  });

  it("writes a reset in Noldova Desktop's time and date-and-time formats, as a 24-hour setting gives them", () => {
    const usage = formatter();
    const context = new FakeWindowPartContext();
    context.changeSetting("desktop.timeFormat", "HH:mm");
    context.changeSetting("desktop.dateTimeFormat", "d MMM yyyy, HH:mm");
    TimeFormatService.register(context);
    const windows = plan(new PlanWindow(PlanWindowName.Weekly, 91.6, at(23, 8, 0)), new PlanWindow(PlanWindowName.FiveHour, 80, at(22, 13, 5)));
    const later = plan(new PlanWindow(PlanWindowName.Weekly, 95, at(27, 14, 0)));
    const shown = [usage.planLines(windows), ...usage.limitsOf(windows).map(t => t.text), ...usage.limitsOf(later).map(t => t.text)];
    TimeFormatService.release(context);

    expect(shown).toEqual([["5-hour: 80% used, resets 13:05", "Weekly: 92% used, resets 23 Oct 2026, 08:00"], "20% left · 13:05", "8% left · 23 Oct, 08:00",
      "5% left · 27 Oct"]);
  });

  it("says a used-up provider is Used up and when it's back, its weekday within a week and its date after, Used up alone with no reset, and nothing otherwise",
    () => {
      const usage = formatter();
      const usedUp = (until: string | null): PlanUsage => new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.Weekly, 100, until)],
        "2026-10-22T09:00:00.000Z", null, true, until);
      const context = new FakeWindowPartContext();
      const before = [usage.usedUpLabel(usedUp(at(22, 15, 0))), usage.usedUpLabel(usedUp(at(23, 8, 0))), usage.usedUpLabel(usedUp(at(27, 14, 0))),
        usage.usedUpLabel(usedUp(at(30, 14, 0))), usage.usedUpLabel(usedUp(null)), usage.usedUpLabel(plan(new PlanWindow(PlanWindowName.FiveHour, 100, at(22, 15, 0)))), usage.usedUpLabel(null)];
      context.changeSetting("desktop.timeFormat", "HH:mm");
      TimeFormatService.register(context);
      const twentyFour = [usage.usedUpLabel(usedUp(at(22, 15, 0))), usage.usedUpLabel(usedUp(at(23, 8, 0)))];
      TimeFormatService.release(context);

      expect(before)
        .toEqual(["Used up, back at 3:00 PM", "Used up, back Fri 8:00 AM", "Used up, back Tue 2:00 PM", "Used up, back Oct 30", "Used up", null, null]);
      expect(twentyFour).toEqual(["Used up, back at 15:00", "Used up, back Fri 08:00"]);
    });

  it("gives the time a used-up plan has room again, and none without one, without a time or once it has passed", () => {
    const usage = formatter();
    const until = (time: string | null): PlanUsage => new PlanUsage("claude", "a1", [], at(22, 9, 0), null, true, time);

    expect([until(at(22, 18, 0)), until(at(22, 9, 0)), until(null), null].map(t => usage.usedUpTimeOf(t))).toEqual(["6:00 PM", null, null, null]);
  });

  it("says on a used-up plan's meter when it's back, from the plan's wait or else the window's reset", () => {
    const usage = formatter();
    const usedUp = (until: string | null, ...windows: PlanWindow[]): PlanUsage => new PlanUsage("codex", "a1", windows, "2026-10-22T09:00:00.000Z", null, true, until);

    expect([
      usedUp(at(27, 9, 0), new PlanWindow(PlanWindowName.FiveHour, 30, at(22, 13, 0)), new PlanWindow(PlanWindowName.Weekly, 100, at(27, 14, 0))),
      usedUp(at(22, 13, 0), new PlanWindow(PlanWindowName.FiveHour, 97, at(22, 13, 0)), new PlanWindow(PlanWindowName.Weekly, 40, at(27, 14, 0))),
      usedUp(null, new PlanWindow(PlanWindowName.FiveHour, 100, at(22, 15, 0))),
      usedUp(at(22, 15, 0), new PlanWindow(PlanWindowName.FiveHour, 40, null)),
      usedUp(null)
    ].map(t => usage.limitsOf(t).filter(m => m.percent === 0).map(m => `${m.label}: ${m.text}`))).toEqual([["Week: Used up, back Tue 9:00 AM"],
      ["5h: Used up, back at 1:00 PM"], ["5h: Used up, back at 3:00 PM"], ["Limit: Used up, back at 3:00 PM"], ["Limit: Used up"]]);
  });

  it("says how much of its most used window a provider has left, Used up once it is, and nothing for no usage or only unlimited or balance windows", () => {
    const usage = formatter();
    const usedUp = new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, 100, null)], "2026-10-22T09:00:00.000Z", null, true, null);

    expect([usage.leftLabel(plan(new PlanWindow(PlanWindowName.Weekly, 41.6, null), new PlanWindow(PlanWindowName.FiveHour, 12.2, null))),
      usage.leftLabel(plan(new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, 30, 120))), usage.leftLabel(usedUp), usage.leftLabel(null), usage.leftLabel(plan()),
      usage.leftLabel(plan(new PlanWindow(PlanWindowName.Weekly, null, null, null, null, true))), usage.leftLabel(plan(new PlanWindow(PlanWindowName.Weekly, null, null, null, null, false, 5)))])
      .toEqual(["58% left", "75% left", "5-hour limit used up", null, null, null, null]);
  });

  it("says a reset that has passed, or is now, as Was used up until its time, and one still ahead as Used up, back at", () => {
    const usage = formatter();

    expect([usage.usedUpState(at(22, 8, 0)), usage.usedUpState(at(20, 14, 0)), usage.usedUpState(at(22, 9, 30)), usage.usedUpState(at(22, 9, 31))])
      .toEqual(["Was used up until 8:00 AM", "Was used up until Oct 20, 2:00 PM", "Was used up until 9:30 AM", "Used up, back at 9:31 AM"]);
  });

  it("warns from a shown 75% of any window, not below it", () => {
    const usage = formatter();
    const rounded = plan(new PlanWindow(PlanWindowName.FiveHour, 74.6, null));

    expect(usage.isNearLimit(plan(new PlanWindow(PlanWindowName.FiveHour, 74.4, null), new PlanWindow(PlanWindowName.Weekly, 20, null)))).toBe(false);
    expect(usage.isNearLimit(plan(new PlanWindow(PlanWindowName.FiveHour, 10, null), new PlanWindow(PlanWindowName.Weekly, 75, null)))).toBe(true);
    expect([usage.planLines(rounded), usage.isNearLimit(rounded)]).toEqual([["5-hour: 75% used, no reset time reported"], true]);
  });

  it("warns from 75% of a count window's allowance when the provider gives no percent", () => {
    const usage = formatter();
    const unlimited = new PlanWindow(PlanWindowName.MonthlyCompletions, null, null, null, null, true);

    expect(usage.isNearLimit(plan(new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, 74, 100), unlimited))).toBe(false);
    expect(usage.isNearLimit(plan(new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, 75, 100), unlimited))).toBe(true);
    expect(usage.isNearLimit(plan(new PlanWindow(PlanWindowName.MonthlyChatRequests, 10, null, 45, 50)))).toBe(false);
  });

  it("puts the first two windows in the status bar, the provider and every window in its tooltip, and opens the providers on a click", () => {
    const usage = formatter();
    const state = usage.planStatus(plan(
      new PlanWindow(PlanWindowName.WeeklyOpus, 5, null),
      new PlanWindow(PlanWindowName.Weekly, 30, null),
      new PlanWindow(PlanWindowName.FiveHour, 64, at(22, 11, 0))), "Claude Code · Work");

    expect(state).toEqual(new StatusBarItemState("5h 64% · Week 30%", {
      icon: "data_usage",
      tooltip: "Claude Code · Work. 5-hour: 64% used, resets 11:00 AM. Weekly: 30% used, no reset time reported. Weekly Opus: 5% used, no reset time reported.",
      command: "teamrun.showProviders"
    }));
  });

  it("puts the account's name before the figures, and lists the accounts in the tooltip, a line each, once there are several", () => {
    const usage = formatter();
    const shown = plan(new PlanWindow(PlanWindowName.Weekly, 80, at(22, 11, 0)));
    const several = usage.planStatus(shown, "Claude Code · Tuesday", "Tuesday", ["Tuesday, in use: week 80%", "Monday: full"]);

    expect([several.text, several.icon, several.tooltip]).toEqual(["Tuesday · Week 80%", "warning", "Tuesday, in use: week 80%\nMonday: full"]);
    expect(usage.planStatus(shown, "Claude Code", null, ["Claude Code, in use: week 80%"]).tooltip)
      .toBe("Claude Code. Near the plan limit. Weekly: 80% used, resets 11:00 AM.");
  });

  it("keeps the item and the accounts' lines while the account in use has no figures", () => {
    const usage = formatter();
    const lines = ["Personal, in use: no usage reported.", "Work: full."];
    const seen = (read: PlanUsage | null, account: string | null): unknown => {
      const state = usage.planStatus(read, "Claude Code · Personal", account, lines);
      return [state.text, state.icon, state.tooltip, state.command, state.isHidden];
    };
    const said = ["data_usage", lines.join("\n"), "teamrun.showProviders", false];

    expect([seen(null, "Personal"), seen(null, null), seen(new PlanUsage("claude", "a1", [], "2026-10-22T09:00:00.000Z", "pro"), "Personal")])
      .toEqual([["Personal · No usage reported", ...said], ["No usage reported", ...said], ["Personal · No usage reported", ...said]]);
  });

  it("says on an account's line its limits, with the reset of the fullest right after it, and when a used-up one is back with its last percentage", () => {
    const usage = formatter();
    const line = (...windows: readonly PlanWindow[]): string => usage.accountLine(plan(...windows), "Tuesday");
    const full = (until: string | null, ...windows: readonly PlanWindow[]): string =>
      usage.accountLine(new PlanUsage("claude", "a1", windows, "2026-10-22T09:00:00.000Z", null, true, until), "Monday");

    expect([
      line(new PlanWindow(PlanWindowName.FiveHour, 12, at(22, 11, 0)), new PlanWindow(PlanWindowName.Weekly, 77, at(27, 9, 0))),
      line(new PlanWindow(PlanWindowName.FiveHour, 90, at(22, 11, 0)), new PlanWindow(PlanWindowName.Weekly, 20, at(27, 9, 0))),
      line(new PlanWindow(PlanWindowName.FiveHour, 12, at(22, 11, 0)), new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, at(27, 9, 0), 90, 120)),
      line(new PlanWindow(PlanWindowName.FiveHour, 10, at(22, 11, 0)), new PlanWindow(PlanWindowName.Weekly, 20, at(27, 9, 0)),
        new PlanWindow(PlanWindowName.WeeklyOpus, 90, at(25, 9, 0))),
      line(new PlanWindow(PlanWindowName.FiveHour, 10, null), new PlanWindow(PlanWindowName.Weekly, 90, null),
        new PlanWindow(PlanWindowName.WeeklyOpus, 20, null)),
      line(new PlanWindow(PlanWindowName.Weekly, 55, null)),
      line(),
      usage.accountLine(null, "Sunday")
    ]).toEqual([
      "Tuesday: 5-hour 12%, week 77%, resets Oct 27.",
      "Tuesday: 5-hour 90%, resets 11:00 AM, week 20%.",
      "Tuesday: 5-hour 12%, premium 90/120, resets Oct 27.",
      "Tuesday: 5-hour 10%, week 20%, Opus week 90%, resets Oct 25.",
      "Tuesday: 5-hour 10%, week 90%.",
      "Tuesday: week 55%.",
      "Tuesday: no usage reported.",
      "Sunday: no usage reported."
    ]);
    expect([
      full(at(28, 6, 0)), full(at(22, 11, 0)), full(at(21, 6, 0)), full(null),
      full(null, new PlanWindow(PlanWindowName.FiveHour, 10, at(22, 11, 0)), new PlanWindow(PlanWindowName.Weekly, 100, at(28, 6, 0))),
      full(at(27, 9, 0), new PlanWindow(PlanWindowName.FiveHour, 10, at(22, 11, 0)), new PlanWindow(PlanWindowName.Weekly, 99, at(27, 9, 0))),
      full(at(22, 11, 0), new PlanWindow(PlanWindowName.FiveHour, 98, at(22, 11, 0)), new PlanWindow(PlanWindowName.Weekly, 40, at(27, 9, 0))),
      full(at(25, 9, 0), new PlanWindow(PlanWindowName.FiveHour, 10, at(22, 11, 0)), new PlanWindow(PlanWindowName.Weekly, 40, at(27, 9, 0)))
    ]).toEqual([
      "Monday: used up, back Wed 6:00 AM.", "Monday: used up, back at 11:00 AM.", "Monday: used up.", "Monday: used up.", "Monday: used up, back Wed 6:00 AM.",
      "Monday: used up, back Tue 9:00 AM, week 99%.", "Monday: 5-hour used up, back at 11:00 AM, 5-hour 98%.",
      "Monday: used up, back Sun 9:00 AM, 5-hour 10%, week 40%."
    ]);
  });

  it("says what is left of an account's limits, with the figures of the Providers page, or that it is used up", () => {
    const usage = formatter();
    const five = new PlanWindow(PlanWindowName.FiveHour, 34, at(22, 11, 0));
    const windows = [five, new PlanWindow(PlanWindowName.Weekly, 77, at(27, 9, 0))];
    const premium = new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, at(27, 9, 0), 90, 120);

    expect([usage.leftState(plan(...windows)), usage.leftState(plan(five, premium)), usage.leftState(plan()), usage.leftState(null),
      usage.leftState(new PlanUsage("claude", "a1", windows, "2026-10-22T09:00:00.000Z", null, true, at(28, 6, 0)))])
      .toEqual(["5-hour 66% left, week 23% left, resets Oct 27", "5-hour 66% left, premium 30 of 120 left, resets Oct 27",
        "no usage reported", "no usage reported", "used up, back Wed 6:00 AM"]);
    for (const shown of [[windows, ["66% left", "23% left"]], [[five, premium], ["66% left", "30 of 120 left"]]] as const)
      expect(usage.limitsOf(plan(...shown[0])).map(t => t.text.split(Resources.titleSeparator).at(0))).toEqual(shown[1]);
  });

  const refused = (until: string | null, fiveHour: number, weekly: number, opus: number = 5): PlanUsage => new PlanUsage("claude", "a1",
    [new PlanWindow(PlanWindowName.FiveHour, fiveHour, at(22, 13, 0)), new PlanWindow(PlanWindowName.Weekly, weekly, at(27, 9, 0)),
      new PlanWindow(PlanWindowName.WeeklyOpus, opus, at(25, 9, 0))], "2026-10-22T09:00:00.000Z", null, true, until);

  it.each([
    ["a whole account", refused(at(27, 9, 0), 12, 99), "used up, back Tue 9:00 AM", "Used up, back Tue 9:00 AM",
      "Weekly: 99% used, resets Oct 27, 2026, 9:00 AM."],
    ["a few hours", refused(at(22, 13, 0), 97, 40), "5h used up, back at 1:00 PM", "5-hour limit used up, back at 1:00 PM",
      "5-hour: 97% used, resets 1:00 PM."],
    ["one group of models", refused(at(25, 9, 0), 12, 40, 98), "Opus week used up, back Sun 9:00 AM", "Weekly Opus limit used up, back Sun 9:00 AM",
      "Weekly Opus: 98% used, resets Oct 25, 2026, 9:00 AM."],
    ["a full window", refused(at(27, 9, 0), 12, 100), "used up, back Tue 9:00 AM", "Used up, back Tue 9:00 AM",
      "Weekly: 100% used, resets Oct 27, 2026, 9:00 AM."],
    ["no window of its own", refused(at(24, 9, 0), 12, 40), "used up, back Sat 9:00 AM", "Used up, back Sat 9:00 AM",
      "Weekly: 40% used, resets Oct 27, 2026, 9:00 AM."],
    ["no known reset", refused(null, 12, 40), "used up", "Used up", "Weekly: 40% used, resets Oct 27, 2026, 9:00 AM."]
  ] as const)("says a refused account is used up in the status bar and keeps the exact figures in its tooltip: %s", (_name, shown, short, full, figure) => {
    const usage = formatter();
    const named = usage.planStatus(shown, "Claude Code \u00B7 Tuesday", "Tuesday");
    const alone = usage.planStatus(shown, "Claude Code");

    expect([named.text, alone.text, named.icon]).toEqual([`Tuesday \u00B7 ${short}`, Resources.formatSentenceStart(short), "warning"]);
    expect(named.tooltip?.startsWith(`Claude Code \u00B7 Tuesday. ${full}. `)).toBe(true);
    expect(named.tooltip).toContain(figure);
    expect([usage.usedUpLabel(shown), usage.leftLabel(shown)]).toEqual([full, full]);
  });

  it("shows the limit a refusal is for as used up on its meter, in the limits' own order, with its exact figure in the hover text, and the others as they are", () => {
    const usage = formatter();
    const shown = refused(at(25, 9, 0), 12, 40, 98);

    expect(limits(usage, shown)).toEqual([["5h", 88, "88% left", UsageLevel.Normal, "5-hour: 12% used, resets 1:00 PM"],
      ["Opus week", 0, "Used up, back Sun 9:00 AM", UsageLevel.Warning, "Weekly Opus: 98% used, resets Oct 25, 2026, 9:00 AM"]]);
    expect(usage.limitsOf(refused(at(27, 9, 0), 12, 99)).map(t => t.label)).toEqual(["5h", "Week"]);
    expect(usage.otherLines(shown)).toEqual(["Weekly: 40% used, resets Oct 27, 2026, 9:00 AM"]);
  });

  it.each([
    ["a read without it", [new PlanWindow(PlanWindowName.Weekly, 40, at(27, 9, 0))], ["5h", "Week"], " Weekly: 40% used, resets Oct 27, 2026, 9:00 AM."],
    ["a restart", [], ["5h"], ""]
  ] as const)("names the limit a refusal is for with its last figure, and says that figure is an earlier one, after %s", (_name, windows, labels, others) => {
    const usage = formatter();
    const last = new PlanWindow(PlanWindowName.FiveHour, 99, at(22, 13, 0));
    const shown = PlanUsage.fromJson(new PlanUsage("claude", "a1", windows, "2026-10-22T09:00:00.000Z", null, true, at(22, 13, 0), null, null, last).toJson());
    const state = usage.planStatus(shown, "Claude Code");

    expect([state.text, usage.usedUpLabel(shown)]).toEqual(["5h used up, back at 1:00 PM", "5-hour limit used up, back at 1:00 PM"]);
    expect(state.tooltip).toBe(`Claude Code. 5-hour limit used up, back at 1:00 PM. 5-hour: 99% used when last read, resets 1:00 PM.${others}`);
    expect(usage.usedUpDetail(shown)).toBe("5-hour limit used up, back at 1:00 PM \u00B7 5h 99% when last read");
    expect(usage.limitsOf(shown).map(t => t.label)).toEqual(labels);
    expect(limits(usage, shown)[0]).toEqual(["5h", 0, "Used up, back at 1:00 PM", UsageLevel.Warning, "5-hour: 99% used when last read, resets 1:00 PM"]);
  });

  it.each([[0, "5h"], [1, "Week"], [2, "Opus week"]] as const)(
    "keeps the limit that stops the account among its meters when all three are full: %s", (last, label) => {
    const usage = formatter();
    const resets = [at(22, 13, 0), at(27, 9, 0), at(25, 9, 0)].map((t, i) => i === last ? at(30, 9, 0) : t);
    const windows = [PlanWindowName.FiveHour, PlanWindowName.Weekly, PlanWindowName.WeeklyOpus].map((t, i) => new PlanWindow(t, 100, Required.of(resets[i])));
    const meters = usage.limitsOf(new PlanUsage("claude", "a1", windows, "2026-10-22T09:00:00.000Z", null, true, at(30, 9, 0)));

    expect(meters).toHaveLength(2);
    expect(meters.filter(t => t.text.startsWith("Used up")).map(t => [t.label, t.text])).toEqual([[label, "Used up, back Oct 30"]]);
  });

  it("names the limit and the pool a plan is used up for with its end, and the usage limit alone when neither is known", () => {
    const usage = formatter();
    const stopped = refused(at(22, 13, 0), 97, 40);

    expect([usage.limitUntil(stopped), usage.limitUntil(stopped, "Gemini"), usage.limitUntil(refused(at(27, 9, 0), 12, 99)),
      usage.limitUntil(refused(null, 12, 40), "Gemini"), usage.limitUntil(null), usage.limitUntil(plan())])
      .toEqual(["5-hour limit until 1:00 PM", "Gemini 5-hour limit until 1:00 PM", "Usage limit until Tue 9:00 AM", "Gemini limit",
        "Usage limit", "Usage limit"]);
  });

  it("gives a used-up account's last figure in its details, and nothing for one with room", () => {
    const usage = formatter();
    const shown = [refused(at(27, 9, 0), 12, 99), refused(at(22, 13, 0), 97, 40), refused(at(27, 9, 0), 12, 100), refused(null, 12, 40), plan()];

    expect(shown.map(t => usage.usedUpDetail(t)))
      .toEqual(["Used up, back Tue 9:00 AM \u00B7 Week 99%", "5-hour limit used up, back at 1:00 PM \u00B7 5h 97%", "Used up, back Tue 9:00 AM",
        "Used up \u00B7 5h 12% \u00B7 Week 40%", null]);
  });

  it("swaps the status bar icon for a warning and says so first near the limit, from 75%", () => {
    const usage = formatter();
    const stateOf = (percent: number): readonly unknown[] => {
      const state = usage.planStatus(plan(new PlanWindow(PlanWindowName.FiveHour, percent, null)), "Claude Code");
      return [state.text, state.icon, state.tooltip];
    };

    expect([74, 75, 92].map(t => stateOf(t))).toEqual([["5h 74%", "data_usage", "Claude Code. 5-hour: 74% used, no reset time reported."],
      ["5h 75%", "warning", "Claude Code. Near the plan limit. 5-hour: 75% used, no reset time reported."],
      ["5h 92%", "warning", "Claude Code. Near the plan limit. 5-hour: 92% used, no reset time reported."]]);
  });

  it("shows a count window's used of allowance beside its percent when both are given, and the count alone when the percent isn't", () => {
    const usage = formatter();
    const state = usage.planStatus(plan(
      new PlanWindow(PlanWindowName.MonthlyChatRequests, null, at(22, 23, 0), 12, 50),
      new PlanWindow(PlanWindowName.MonthlyPremiumRequests, 40.5, at(31, 17, 0), 1_215.5, 3_000)), "GitHub Copilot");

    expect([state.text, state.tooltip]).toEqual(["Premium 1,215.5/3,000 (41%) · Chat 12/50",
      "GitHub Copilot. Monthly premium requests: 1,215.5 of 3,000 used (41%), resets Oct 31, 2026, 5:00 PM. Monthly chat requests: 12 of 50 used, resets 11:00 PM."]);
  });

  it("shows an unlimited window as Unlimited and a balance as what is left, with no reset for either", () => {
    const usage = formatter();
    const copilot = usage.planStatus(plan(
      new PlanWindow(PlanWindowName.MonthlyCompletions, null, at(31, 17, 0), null, null, true),
      new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, null, null, true),
      new PlanWindow(PlanWindowName.MonthlyPremiumRequests, 95, null, 285, 300)), "GitHub Copilot");
    const codex = usage.planStatus(plan(new PlanWindow(PlanWindowName.Credits, null, null, null, null, false, 12.5),
      new PlanWindow(PlanWindowName.FiveHour, 20, null)), "Codex");

    expect([copilot.text, copilot.icon, copilot.tooltip]).toEqual(["Premium 285/300 (95%) · Chat Unlimited", "warning",
      "GitHub Copilot. Near the plan limit. Monthly premium requests: 285 of 300 used (95%), no reset time reported. Monthly chat requests: Unlimited. "
      + "Monthly completions: Unlimited."]);
    expect([codex.text, codex.icon, codex.tooltip]).toEqual(["5h 20% · Credits 12 left", "data_usage",
      "Codex. 5-hour: 20% used, no reset time reported. Credits: 12 left."]);
  });

  it("shows a window used in full in the status bar rather than an unlimited one, in the windows' own order, and keeps the tooltip in the windows' order", () => {
    const usage = formatter();
    const copilot = usage.planStatus(plan(
      new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, null, null, true),
      new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, null, null, true),
      new PlanWindow(PlanWindowName.Quota, 100, at(31, 17, 0)),
      new PlanWindow(PlanWindowName.MonthlyCredits, null, null, 1_000, 1_000)), "GitHub Copilot");
    const claude = usage.planStatus(plan(new PlanWindow(PlanWindowName.FiveHour, 99.4, null), new PlanWindow(PlanWindowName.Weekly, 30, null),
      new PlanWindow(PlanWindowName.WeeklyOpus, 99.6, null)), "Claude Code");

    expect([copilot.text, copilot.icon, copilot.tooltip]).toEqual(["Credits month 1,000/1,000 · Quota 100%", "warning",
      "GitHub Copilot. Near the plan limit. Monthly premium requests: Unlimited. Monthly chat requests: Unlimited. Monthly credits: 1,000 of 1,000 used, "
      + "no reset time reported. Quota: 100% used, resets Oct 31, 2026, 5:00 PM."]);
    expect(claude.text).toBe("5h 99% · Opus week 100%");
  });

  it("shows the first two windows as meters of their short label and what's left, with the reset on the meter only when the window is near its limit: " +
    "a time today, a date and time within a day and a date after that; one meter for one window and none for none", () => {
    const usage = formatter();
    const soon = plan(new PlanWindow(PlanWindowName.FiveHour, 80, at(22, 13, 5)), new PlanWindow(PlanWindowName.Weekly, 91.6, at(23, 8, 0)));
    const later = plan(new PlanWindow(PlanWindowName.Weekly, 95, at(27, 14, 0)), new PlanWindow(PlanWindowName.FiveHour, 3, null));

    expect(limits(usage, soon)).toEqual([["5h", 20, "20% left · 1:05 PM", UsageLevel.Warning, "5-hour: 80% used, resets 1:05 PM"],
      ["Week", 8, "8% left · Oct 23, 8:00 AM", UsageLevel.Critical, "Weekly: 92% used, resets Oct 23, 2026, 8:00 AM"]]);
    expect(limits(usage, later)).toEqual([["5h", 97, "97% left", UsageLevel.Normal, "5-hour: 3% used, no reset time reported"],
      ["Week", 5, "5% left · Oct 27", UsageLevel.Critical, "Weekly: 95% used, resets Oct 27, 2026, 2:00 PM"]]);
    expect(limits(usage, plan(new PlanWindow(PlanWindowName.Weekly, 41.6, at(23, 8, 0)))))
      .toEqual([["Week", 58, "58% left", UsageLevel.Normal, "Weekly: 42% used, resets Oct 23, 2026, 8:00 AM"]]);
    expect(limits(usage, plan())).toEqual([]);
  });

  it("picks the windows the status bar shows, a used-up one before the others, for a provider's own windows such as Copilot's premium requests and quota", () => {
    const usage = formatter();
    const copilot = plan(new PlanWindow(PlanWindowName.MonthlyPremiumRequests, null, null, null, null, true),
      new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, null, null, true), new PlanWindow(PlanWindowName.Quota, 100, null),
      new PlanWindow(PlanWindowName.MonthlyCredits, null, null, 1_000, 1_000));
    const claude = plan(new PlanWindow(PlanWindowName.FiveHour, 99.4, null), new PlanWindow(PlanWindowName.Weekly, 30, null), new PlanWindow(PlanWindowName.WeeklyOpus, 99.6, null));
    const premium = plan(new PlanWindow(PlanWindowName.MonthlyPremiumRequests, 42, null), new PlanWindow(PlanWindowName.MonthlyChatRequests, null, null, null, null, true));

    expect(limits(usage, copilot))
      .toEqual([["Credits month", 0, "0 of 1,000 left", UsageLevel.Critical, "Monthly credits: 1,000 of 1,000 used, no reset time reported"],
      ["Quota", 0, "0% left", UsageLevel.Critical, "Quota: 100% used, no reset time reported"]]);
    expect(limits(usage, claude).map(t => t[0])).toEqual(["5h", "Opus week"]);
    expect(limits(usage, premium)).toEqual([["Premium", 58, "58% left", UsageLevel.Normal, "Monthly premium requests: 42% used, no reset time reported"],
      ["Chat", null, "Unlimited", UsageLevel.Normal, "Monthly chat requests: Unlimited"]]);
    for (const shown of [copilot, claude, premium])
      expect(usage.limitsOf(shown).map(t => t.label).join(" "))
        .toBe(usage.planStatus(shown, "Provider").text.split(" · ").map(t => t.replace(/ [^ ]+$/u, "")).join(" "));
  });

  it("marks a meter as a warning from a shown 75% and critical from 90%, or from those shares of a count's allowance, and shows an unlimited window or a " +
    "balance as words with no bar", () => {
    const usage = formatter();
    const levelOf = (percent: number): readonly unknown[] | undefined => limits(usage, plan(new PlanWindow(PlanWindowName.FiveHour, percent, null)))[0]?.slice(1);
    const counted = (used: number): unknown => limits(usage, plan(new PlanWindow(PlanWindowName.Weekly, null, null, used, 300)))[0]?.[3];
    const words = plan(new PlanWindow(PlanWindowName.FiveHour, null, at(22, 13, 5), null, null, true),
      new PlanWindow(PlanWindowName.Weekly, null, at(23, 8, 0), null, null, false, 12.5));

    expect([74, 74.4, 74.6, 75, 89, 89.4, 89.6, 90, 100].map(t => levelOf(t))).toEqual([
      [26, "26% left", UsageLevel.Normal, "5-hour: 74% used, no reset time reported"], [26, "26% left", UsageLevel.Normal, "5-hour: 74% used, no reset time reported"],
      [25, "25% left", UsageLevel.Warning, "5-hour: 75% used, no reset time reported"], [25, "25% left", UsageLevel.Warning, "5-hour: 75% used, no reset time reported"],
      [11, "11% left", UsageLevel.Warning, "5-hour: 89% used, no reset time reported"], [11, "11% left", UsageLevel.Warning, "5-hour: 89% used, no reset time reported"],
      [10, "10% left", UsageLevel.Critical, "5-hour: 90% used, no reset time reported"], [10, "10% left", UsageLevel.Critical, "5-hour: 90% used, no reset time reported"],
      [0, "0% left", UsageLevel.Critical, "5-hour: 100% used, no reset time reported"]]);
    expect([0, 222, 225, 267, 270].map(t => counted(t)))
      .toEqual([UsageLevel.Normal, UsageLevel.Normal, UsageLevel.Warning, UsageLevel.Warning, UsageLevel.Critical]);
    expect(limits(usage, plan(new PlanWindow(PlanWindowName.Weekly, null, null, 225, 300))))
      .toEqual([["Week", 25, "75 of 300 left", UsageLevel.Warning, "Weekly: 225 of 300 used, no reset time reported"]]);
    expect(limits(usage, words))
      .toEqual([["5h", null, "Unlimited", UsageLevel.Normal, "5-hour: Unlimited"], ["Week", null, "12 left", UsageLevel.Normal, "Weekly: 12 left"]]);
  });

  it("shows credits whole, rounded down, says less than 1 for a part of one, and repeats neither them nor Unlimited in the hover text", () => {
    const usage = formatter();
    const credits = (balance: number | null): unknown =>
      limits(usage, plan(new PlanWindow(PlanWindowName.Credits, null, null, null, null, Object.isNull(balance), balance)))[0];

    expect([0, 0.004, 0.999, 1, 1_234.567, 1_234_567, null].map(t => credits(t)))
      .toEqual(["0 left", "Less than 1 left", "Less than 1 left", "1 left", "1,234 left", "1,234,567 left", "Unlimited"]
        .map(t => ["Credits", null, t, UsageLevel.Normal, ""]));
    expect(usage.planStatus(plan(new PlanWindow(PlanWindowName.Credits, null, null, null, null, false, 1_234.567)), "Codex").text).toBe("Credits 1,234 left");
  });

  it("names the pool a limit belongs to on its meters and its other lines", () => {
    const usage = formatter();
    const shown = new PlanUsage("antigravity", "a1", [new PlanWindow(PlanWindowName.FiveHour, 100, at(22, 15, 0)), new PlanWindow(PlanWindowName.Weekly, 20, null),
      new PlanWindow(PlanWindowName.WeeklyOpus, 5, null)], "2026-10-22T09:00:00.000Z", null, true);

    expect(usage.limitsOf(shown, "Gemini").map(t => [t.label, t.description])).toEqual([["Gemini 5h", "Gemini: 5-hour: 100% used, resets 3:00 PM"],
      ["Gemini week", "Gemini: Weekly: 20% used, no reset time reported"]]);
    expect(usage.otherLines(shown, "Gemini")).toEqual(["Gemini: Weekly Opus: 5% used, no reset time reported"]);
  });

  const pooled = (name: PlanWindowName, used: number, resetsAt: string | null): PlanWindow =>
    new PlanWindow(name, used, resetsAt, null, null, false, null, "gemini");
  const readings = new Map<string, readonly PlanWindow[]>([
    ["none, as after a restart or a failed read", []],
    ["only the five-hour one, with room", [pooled(PlanWindowName.FiveHour, 20, at(22, 11, 0))]],
    ["only the weekly one, with room", [pooled(PlanWindowName.Weekly, 20, at(27, 14, 0))]]
  ]);
  const placesOf = (shown: PlanUsage): readonly string[] => {
    const usage = formatter();
    const meters = usage.limitsOf(shown, "Gemini");
    const state = usage.planStatus(shown, "Antigravity", null, [], "Gemini");
    return [meters.map(t => `${t.label} ${t.percent} ${t.text} ${t.description}`).join(), usage.otherLines(shown, "Gemini").join(),
      usage.usedUpLabel(shown, "Gemini"), usage.usedUpTimeOf(shown), usage.leftLabel(shown, "Gemini"), state.text, state.tooltip].map(t => t ?? "-");
  };

  it.each([...readings].flatMap(([name, windows]) => [[name, null, windows], [name, at(22, 15, 0), windows]] as const))(
    "says a pool's stop in every place, over windows that don't show it: %s, until %s", (_name, until, windows) => {
      const back = Object.isNull(until) ? String.empty : ", back at 3:00 PM";
      const [said, named] = [`Used up${back}`, `Gemini limit used up${back}`];
      const places = placesOf(new PlanUsage("antigravity", "a1", windows, at(22, 9, 0), "pro", true, until, "gemini"));

      expect([places[0], ...places.slice(2, 6)]).toEqual([`Gemini limit 0 ${said} Gemini: ${said}`, named, Object.isNull(until) ? "-" : "3:00 PM", named,
        `Gemini used up${back}`]);
      expect(places[1]?.split(",").filter(t => t.includes("% used"))).toHaveLength(windows.length);
      expect(places[6]?.startsWith(`Antigravity. ${named}.`)).toBe(true);
      expect(places.join().includes("% left")).toBe(false);
    });

  it("leaves the reset of a pool's stop unknown where a used-up window says none, and counts the window used up", () => {
    const windows = [pooled(PlanWindowName.FiveHour, 100, null), pooled(PlanWindowName.Weekly, 25, null)];
    const places = placesOf(new PlanUsage("antigravity", "a1", windows, at(22, 9, 0), "pro", true, null, "gemini"));

    expect(places.slice(2, 6)).toEqual(["Gemini 5-hour limit used up", "-", "Gemini 5-hour limit used up", "Gemini 5h used up"]);
    expect(places.join().includes("resets")).toBe(false);
  });

  it("takes a pool's reset from its stop alone, also where a used-up window names one", () => {
    const usage = formatter();
    const shown = new PlanUsage("antigravity", "a1", [pooled(PlanWindowName.FiveHour, 100, at(22, 11, 0))], at(22, 9, 0), "pro", true, null, "gemini");

    expect(usage.limitsOf(shown, "Gemini").map(t => `${t.label}: ${t.text}`)).toEqual(["Gemini 5h: Used up"]);
  });

  it.each([...readings])("leaves nothing of a pool's stop in any place once it's over: %s", (_name, windows) => {
    const places = placesOf(new PlanUsage("antigravity", "a1", windows, at(22, 9, 0), "pro", false, null, "gemini"));

    expect([places.slice(2, 4), /\b0% left|Used up/.test(places.join())]).toEqual([["-", "-"], false]);
    expect(places[4]).toBe(windows.length === 0 ? "-" : "80% left");
  });

  it("names only the resets still ahead for an account of the order, and nothing when none is known", () => {
    const usage = formatter();
    const week = at(24, 8, 0);

    expect(usage.resetTimes(plan(new PlanWindow(PlanWindowName.FiveHour, 10, at(22, 9, 30)), new PlanWindow(PlanWindowName.Weekly, 20, week))))
      .toBe(`Resets week ${new TimeFormatService().weekdayTime(Date.parse(week))}`);
    expect(usage.resetTimes(plan(new PlanWindow(PlanWindowName.FiveHour, 10, null), new PlanWindow(PlanWindowName.Weekly, 20, at(21, 8, 0))))).toBeNull();
  });

  it("lists the windows the Limits column doesn't show, in the fixed order, for the account's details", () => {
    const usage = formatter();

    expect(usage.otherLines(plan(new PlanWindow(PlanWindowName.Credits, null, null, null, null, false, 12.5), new PlanWindow(PlanWindowName.Weekly, 20, null),
      new PlanWindow(PlanWindowName.WeeklyOpus, 5, null), new PlanWindow(PlanWindowName.FiveHour, 10, null))))
      .toEqual(["Weekly Opus: 5% used, no reset time reported", "Credits: 12 left"]);
    expect(usage.otherLines(plan(new PlanWindow(PlanWindowName.FiveHour, 10, null), new PlanWindow(PlanWindowName.Weekly, 20, null), new PlanWindow(PlanWindowName.WeeklyOpus, 100, null))))
      .toEqual(["Weekly: 20% used, no reset time reported"]);
    expect(usage.otherLines(plan(new PlanWindow(PlanWindowName.FiveHour, 10, null)))).toEqual([]);
  });

  it("says No usage reported for a provider that reports no windows, and hides the item while no figures are known or a read named only the plan", () => {
    const usage = formatter();

    expect(usage.planStatus(plan(), "Antigravity")).toEqual(new StatusBarItemState("No usage reported", {
      icon: "data_usage",
      tooltip: "Antigravity. No usage reported.",
      command: "teamrun.showProviders"
    }));
    expect(usage.planLines(plan())).toEqual(["No usage reported"]);
    expect(usage.planStatus(null, "Codex")).toBe(UsageFormatterService.hidden);
    expect(usage.planStatus(new PlanUsage("copilot", "a2", [], "2026-10-22T09:00:00.000Z", "free"), "GitHub Copilot")).toBe(UsageFormatterService.hidden);
    expect(usage.planStatus(new PlanUsage("copilot", "a2", [new PlanWindow(PlanWindowName.Quota, 10, null)], "2026-10-22T09:00:00.000Z", "pro"), "GitHub Copilot").text)
      .toBe("Quota 10%");
    expect([UsageFormatterService.hidden.text, UsageFormatterService.hidden.isHidden]).toEqual(["Plan usage", true]);
  });
});
