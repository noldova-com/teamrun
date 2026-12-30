/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import { WakeTask } from "../../../src/app/models/wake-task";
import { TimeFormatService } from "../../../src/app/services/time-format.service";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";

describe("TimeFormatService", () => {
  const at = new Date(2026, 9, 22, 13, 5).getTime();
  let context: FakeWindowPartContext;

  beforeEach(() => {
    context = new FakeWindowPartContext();
  });

  afterEach(() => {
    TimeFormatService.release(context);
  });

  it("writes times in Noldova Desktop's 12-hour defaults until a window part registers, then in its formats, as a 24-hour setting and a change back to 12-hour", () => {
    const times = TestBed.inject(TimeFormatService);
    const shown = computed(() => [times.time(at), times.dateTime(at)]);
    const before = shown();
    context.changeSetting("desktop.timeFormat", "HH:mm");
    context.changeSetting("desktop.dateTimeFormat", "d MMM yyyy, HH:mm");
    TimeFormatService.register(context);
    const twentyFourHour = shown();
    context.changeSetting("desktop.timeFormat", "h:mm:ss a");
    context.changeSetting("desktop.dateTimeFormat", "MMM d, yyyy, h:mm a");

    expect([before, twentyFourHour, shown()])
      .toEqual([["1:05 PM", "Oct 22, 2026, 1:05 PM"], ["13:05", "22 Oct 2026, 13:05"], ["1:05:00 PM", "Oct 22, 2026, 1:05 PM"]]);
    expect(context.watchedSettings).toEqual(["desktop.timeFormat", "desktop.dateTimeFormat"]);
  });

  it("writes a time range with the day period once when both times share it, on the side the format writes it, and a single time when both read the same", () => {
    const times = TestBed.inject(TimeFormatService);
    TimeFormatService.register(context);
    const before = new Date(2026, 9, 22, 11, 58).getTime();
    const ranges = ["h:mm a", "a h:mm", "HH:mm", "'at' h:mm:ss a"].map(t => {
      context.changeSetting("desktop.timeFormat", t);
      return [times.timeRange(at, at + 60_000), times.timeRange(before, at), times.timeRange(at, at + 1_000)];
    });

    expect(ranges).toEqual([
      ["1:05–1:06 PM", "11:58 AM–1:05 PM", "1:05 PM"], ["PM 1:05–1:06", "AM 11:58–PM 1:05", "PM 1:05"], ["13:05–13:06", "11:58–13:05", "13:05"],
      ["at 1:05:00–at 1:06:00 PM", "at 11:58:00 AM–at 1:05:00 PM", "at 1:05:00–at 1:05:01 PM"]]);
  });

  it("writes a short date, and a short date and time, in the date-and-time format's order without its year or weekday", () => {
    const times = TestBed.inject(TimeFormatService);
    const short = (pattern: string): readonly string[] => {
      context.changeSetting("desktop.dateTimeFormat", pattern);
      return [times.shortDateTime(at), times.shortDate(at)];
    };
    const before = [times.shortDateTime(at), times.shortDate(at)];
    TimeFormatService.register(context);

    expect([before, short("d MMM yyyy, HH:mm"), short("yyyy-MM-dd HH:mm"), short("EEE, dd/MM/yy 'at' HH:mm"), short("HH:mm, d MMMM yyyy"), short("HH:mm")])
      .toEqual([
        ["Oct 22, 1:05 PM", "Oct 22"], ["22 Oct, 13:05", "22 Oct"], ["10-22 13:05", "10-22"], ["22/10 at 13:05", "22/10"], ["13:05, 22 October", "22 October"],
        ["13:05", "22 Oct"]]);
  });

  it("writes the day and the time with the weekday this year, and with the year in another one", () => {
    const times = TestBed.inject(TimeFormatService);
    const written = [times.dayAndTime(at, at), times.dayAndTime(at, new Date(2027, 0, 1).getTime())];
    context.changeSetting("desktop.dateTimeFormat", "EEE, d MMM yyyy, HH:mm");
    TimeFormatService.register(context);

    expect([...written, times.dayAndTime(at, at)]).toEqual(["Thu, Oct 22, 1:05 PM", "Oct 22, 2026, 1:05 PM", "Thu, 22 Oct, 13:05"]);
  });

  it("writes a date in the date-and-time format's order without its time", () => {
    const times = TestBed.inject(TimeFormatService);
    TimeFormatService.register(context);
    const dates = ["MMM d, yyyy, h:mm a", "d MMM yyyy, HH:mm", "yyyy-MM-dd HH:mm:ss"].map(t => {
      context.changeSetting("desktop.dateTimeFormat", t);
      return times.date(at);
    });

    expect(dates).toEqual(["Oct 22, 2026", "22 Oct 2026", "2026-10-22"]);
  });

  it("writes a reminder's due time alone on the day its message was sent and with its date on another, and leaves other names as they are", () => {
    const times = TestBed.inject(TimeFormatService);
    const due = new Date(at).toISOString();
    const named = (kind: string, name: string | null, days: number): string | null =>
      times.wakeTaskName(new WakeTask(kind, name, null, null), new Date(2026, 9, 22 + days, 23, 50).toISOString());

    expect([named("reminder", due, 0), named("reminder", due, 1), named("reminder", null, 0), named("command", "npm test", 0)])
      .toEqual(["1:05 PM", "Oct 22, 1:05 PM", null, "npm test"]);
  });

  it("writes the times a text's payload holds in the person's format, with the date on another day, and keeps the words of a text stored without them", () => {
    const times = TestBed.inject(TimeFormatService);
    const text = "A resets at 13:05, B on Oct 24 at 09:00.";
    const payload = { times: [{ start: 9, text: "at 13:05", at: new Date(at).toISOString() },
      { start: 21, text: "on Oct 24 at 09:00", at: new Date(2026, 9, 24, 9, 0).toISOString() }] };
    const writtenAt = new Date(2026, 9, 22, 8, 0).toISOString();
    const twelveHour = times.writtenText(text, payload, writtenAt);
    context.changeSetting("desktop.timeFormat", "HH:mm");
    context.changeSetting("desktop.dateTimeFormat", "d MMM yyyy, HH:mm");
    TimeFormatService.register(context);

    expect([twelveHour, times.writtenText(text, payload, writtenAt), times.writtenText(text, null, writtenAt)])
      .toEqual(["A resets at 1:05 PM, B on Oct 24, 9:00 AM.", "A resets at 13:05, B on 24 Oct, 09:00.", text]);
  });

  it("writes a time to come alone today, with Tomorrow or the weekday in the next days, and with its date from a week ahead or when its day has passed", () => {
    const times = TestBed.inject(TimeFormatService);
    const day = (days: number): number => new Date(2026, 9, 22 + days, 9, 15).getTime();

    expect([0, 1, 2, 6, 7, -1].map(t => times.upcoming(day(t), at)))
      .toEqual(["9:15 AM", "Tomorrow, 9:15 AM", "Sat, 9:15 AM", "Wed, 9:15 AM", "Oct 29, 9:15 AM", "Oct 21, 9:15 AM"]);
  });

  it("writes how long ago today, then Yesterday, the days in the last week, and the date from a week back", () => {
    const times = TestBed.inject(TimeFormatService);
    const day = (days: number): number => new Date(2026, 9, 22 - days, 9, 15).getTime();

    expect([at, at + 1000, ...[0, 1, 2, 6, 7].map(t => day(t))].map(t => times.agoOrDate(t, at)))
      .toEqual(["Just now", "Just now", "3 hours ago", "Yesterday", "2 days ago", "6 days ago", "Oct 15, 2026"]);
  });

  it("writes the next time with its day in words, and a past time and its day with Today or Yesterday", () => {
    const times = TestBed.inject(TimeFormatService);
    const day = (days: number): number => new Date(2026, 9, 22 + days, 9, 15).getTime();

    expect([0, 1, 2].map(t => times.next(day(t), at))).toEqual(["today, 9:15 AM", "tomorrow, 9:15 AM", "Sat, 9:15 AM"]);
    expect([0, -1, -2].map(t => times.past(day(t), at))).toEqual(["today, 9:15 AM", "yesterday, 9:15 AM", "Oct 20, 9:15 AM"]);
    expect([0, -1, -2].map(t => times.day(day(t), at))).toEqual(["Today", "Yesterday", "Oct 20, 2026"]);
  });

  it("keeps the defaults for a blank or missing format, and goes back to them and stops listening once released", () => {
    const times = TestBed.inject(TimeFormatService);
    context.changeSetting("desktop.timeFormat", " ");
    TimeFormatService.register(context);
    const blank = [times.time(at), times.dateTime(at)];
    context.changeSetting("desktop.dateTimeFormat", 12);
    const missing = times.dateTime(at);
    context.changeSetting("desktop.timeFormat", "HH:mm");
    TimeFormatService.release(context);
    context.changeSetting("desktop.timeFormat", "HH:mm:ss");

    expect([blank, missing, times.time(at)]).toEqual([["1:05 PM", "Oct 22, 2026, 1:05 PM"], "Oct 22, 2026, 1:05 PM", "1:05 PM"]);
    expect(context.watchedSettings).toEqual([]);
  });
});
