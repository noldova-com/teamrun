/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AutomationRepeat, AutomationTime } from "@noldova/teamrun.protocol";

@TestClass
export class AutomationTimeTests {
  private static readonly zone: string = Intl.DateTimeFormat().resolvedOptions().timeZone;
  private static readonly daily: AutomationTime = new AutomationTime(AutomationRepeat.Daily, "09:00", null, [], null);
  private static readonly workDays: AutomationTime = new AutomationTime(AutomationRepeat.Weekdays, "09:00", null, [5, 1, 3], null);

  @TestMethod
  public readsBackWhatItWrites(): void {
    for (const time of [AutomationTimeTests.daily, AutomationTimeTests.workDays, new AutomationTime(AutomationRepeat.Once, "23:59", "2028-02-29", [], null),
      new AutomationTime(AutomationRepeat.Hours, null, null, [], 168)])
      Assert.areEqual(JSON.stringify(time.toJson()), JSON.stringify(AutomationTime.fromReader(JsonReader.fromValue(time.toJson())).toJson()));
    Assert.areEqual("1,3,5", AutomationTimeTests.workDays.days.join());
  }

  @TestMethod
  public refusesAValueThatDoesNotFitItsFieldAndNamesTheField(): void {
    const { Once, Hours, Daily, Weekdays } = AutomationRepeat;
    const refused: readonly [string, AutomationRepeat, string | null, string | null, number[], number | null][] = [
      ["time", Daily, null, null, [], null], ["time", Daily, "24:00", null, [], null], ["time", Daily, "9:00", null, [], null], ["time", Daily, "09:60", null, [], null],
      ["time", Hours, "09:00", null, [], 1],
      ["date", Once, "09:00", null, [], null], ["date", Daily, "09:00", "2026-12-28", [], null], ["date", Once, "09:00", "2026-02-29", [], null],
      ["date", Once, "09:00", "2026-13-01", [], null], ["date", Once, "09:00", "28.12.2026", [], null],
      ["days", Weekdays, "09:00", null, [], null], ["days", Daily, "09:00", null, [1], null], ["days", Weekdays, "09:00", null, [7], null],
      ["days", Weekdays, "09:00", null, [-1], null], ["days", Weekdays, "09:00", null, [1.5], null], ["days", Weekdays, "09:00", null, [1, 1], null],
      ["hours", Hours, null, null, [], null], ["hours", Daily, "09:00", null, [], 1], ["hours", Hours, null, null, [], 0], ["hours", Hours, null, null, [], 169],
      ["hours", Hours, null, null, [], 1.5]
    ];

    for (const [field, repeat, time, date, days, hours] of refused)
      Assert.areEqual(field, Assert.throws(() => new AutomationTime(repeat, time, date, days, hours), ArgumentException).parameterName);
  }

  @TestMethod
  public startsEachDayAlsoOverTheEndOfAMonthAndAYear(): void {
    Assert.areEqual(AutomationTimeTests.at(2026, 12, 28, 9),
      AutomationTimeTests.daily.nextAfter(AutomationTimeTests.at(2026, 12, 28, 8, 59), AutomationTimeTests.zone));
    Assert.areEqual(AutomationTimeTests.at(2026, 12, 29, 9),
      AutomationTimeTests.daily.nextAfter(AutomationTimeTests.at(2026, 12, 28, 9), AutomationTimeTests.zone));
    Assert.areEqual(AutomationTimeTests.at(2027, 1, 1, 9),
      AutomationTimeTests.daily.nextAfter(AutomationTimeTests.at(2026, 12, 31, 9), AutomationTimeTests.zone));
    Assert.areEqual(AutomationTimeTests.at(2028, 2, 29, 9),
      AutomationTimeTests.daily.nextAfter(AutomationTimeTests.at(2028, 2, 28, 9), AutomationTimeTests.zone));
  }

  @TestMethod
  public startsOnItsWeekdaysOnlyAndAWeekLaterWhenThereIsOne(): void {
    Assert.areEqual(AutomationTimeTests.at(2026, 12, 30, 9),
      AutomationTimeTests.workDays.nextAfter(AutomationTimeTests.at(2026, 12, 28, 9), AutomationTimeTests.zone));
    Assert.areEqual(AutomationTimeTests.at(2027, 1, 4, 9),
      AutomationTimeTests.workDays.nextAfter(AutomationTimeTests.at(2027, 1, 1, 9), AutomationTimeTests.zone));
    const mondays = new AutomationTime(AutomationRepeat.Weekdays, "09:00", null, [1], null);
    Assert.areEqual(AutomationTimeTests.at(2027, 1, 4, 9), mondays.nextAfter(AutomationTimeTests.at(2026, 12, 28, 9), AutomationTimeTests.zone));
  }

  @TestMethod
  public startsOnceAndNeverAgain(): void {
    const once = new AutomationTime(AutomationRepeat.Once, "18:30", "2026-12-31", [], null);

    Assert.areEqual(AutomationTimeTests.at(2026, 12, 31, 18, 30), once.nextAfter(AutomationTimeTests.at(2026, 12, 28, 9), AutomationTimeTests.zone));
    Assert.isNull(once.nextAfter(AutomationTimeTests.at(2026, 12, 31, 18, 30), AutomationTimeTests.zone));
  }

  @TestMethod
  public startsEverySoManyHoursAfterTheLastTime(): void {
    const start = AutomationTimeTests.at(2026, 12, 31, 22);

    Assert.areEqual(start + 4 * 3_600_000, new AutomationTime(AutomationRepeat.Hours, null, null, [], 4).nextAfter(start, AutomationTimeTests.zone));
  }

  @TestMethod
  public countsHoursFromTheTimeItGetsAndTheOtherRepeatsFromTheirTimeOfDayAfterASleep(): void {
    const hourly = new AutomationTime(AutomationRepeat.Hours, null, null, [], 4);
    const lastStart = AutomationTimeTests.at(2026, 12, 28, 9);
    const [wokenAfterOne, wokenAfterSeveral] = [AutomationTimeTests.at(2026, 12, 28, 14), AutomationTimeTests.at(2026, 12, 31, 22)];

    Assert.areEqual(AutomationTimeTests.at(2026, 12, 28, 13), hourly.nextAfter(lastStart, AutomationTimeTests.zone));
    Assert.areEqual(AutomationTimeTests.at(2026, 12, 28, 17), AutomationTimeTests.aheadOf(hourly, lastStart, wokenAfterOne));
    Assert.areEqual(AutomationTimeTests.at(2027, 1, 1, 1), AutomationTimeTests.aheadOf(hourly, lastStart, wokenAfterSeveral));
    Assert.areEqual(AutomationTimeTests.at(2026, 12, 29, 9), AutomationTimeTests.daily.nextAfter(wokenAfterOne, AutomationTimeTests.zone));
    Assert.areEqual(AutomationTimeTests.at(2027, 1, 1, 9), AutomationTimeTests.daily.nextAfter(wokenAfterSeveral, AutomationTimeTests.zone));
  }

  @TestMethod
  public startsOnTheChosenWeekdayWhenTheClocksChangePastMidnight(): void {
    const startsOf = (day: number, from: string): string =>
      AutomationTimeTests.startsOf(new AutomationTime(AutomationRepeat.Weekdays, "23:30", null, [day], null), from, 2, "America/Nuuk");

    Assert.areEqual("2027-03-28T01:30:00.000Z,2027-04-04T00:30:00.000Z", startsOf(6, "2027-03-22T12:00:00Z"));
    Assert.areEqual("2027-03-28T01:30:00.000Z,2027-04-04T00:30:00.000Z", startsOf(6, "2027-03-28T01:10:00Z"));
    Assert.areEqual("2027-03-29T00:30:00.000Z,2027-04-05T00:30:00.000Z", startsOf(0, "2027-03-22T12:00:00Z"));
  }

  @TestMethod
  public keepsTheTimeOfDayWhenTheClocksChangeAndStartsOnceInTheHourThatIsSkippedOrComesTwice(): void {
    const startsOf = (clock: string, from: string, zone: string = "America/New_York"): string =>
      AutomationTimeTests.startsOf(new AutomationTime(AutomationRepeat.Daily, clock, null, [], null), from, 3, zone);

    Assert.areEqual("2026-03-07T14:00:00.000Z,2026-03-08T13:00:00.000Z,2026-03-09T13:00:00.000Z", startsOf("09:00", "2026-03-07T12:00:00Z"));
    Assert.areEqual("2026-03-07T07:30:00.000Z,2026-03-08T07:30:00.000Z,2026-03-09T06:30:00.000Z", startsOf("02:30", "2026-03-07T06:00:00Z"));
    Assert.areEqual("2026-10-31T05:30:00.000Z,2026-11-01T05:30:00.000Z,2026-11-02T06:30:00.000Z", startsOf("01:30", "2026-10-31T04:00:00Z"));
    Assert.areEqual("2026-10-23T23:30:00.000Z,2026-10-24T23:30:00.000Z,2026-10-26T00:30:00.000Z", startsOf("01:30", "2026-10-23T12:00:00Z", "Europe/Berlin"));
  }

  @TestMethod
  public startsAtItsTimeInTheZoneItGetsWhateverThisProcessUses(): void {
    const once = new AutomationTime(AutomationRepeat.Once, "18:30", "2026-12-31", [], null);
    const from = Date.parse("2026-12-28T12:00:00Z");

    Assert.areEqual(["2026-12-31T09:30:00.000Z", "2026-12-31T18:30:00.000Z", "2027-01-01T02:30:00.000Z", "2026-12-31T12:45:00.000Z"].join(),
      ["Asia/Tokyo", "UTC", "America/Los_Angeles", "Asia/Kathmandu"].map(t => new Date(once.nextAfter(from, t) ?? 0).toISOString()).join());
  }

  private static aheadOf(time: AutomationTime, lastStart: number, now: number): number | null {
    let next = time.nextAfter(lastStart, AutomationTimeTests.zone);
    while (!Object.isNull(next) && next <= now)
      next = time.nextAfter(next, AutomationTimeTests.zone);
    return next;
  }

  private static startsOf(time: AutomationTime, from: string, count: number, zone: string): string {
    const starts = [Date.parse(from)];
    for (let index = 0; index < count; index++)
      starts.push(time.nextAfter(starts.at(-1) ?? 0, zone) ?? 0);
    return starts.slice(1).map(t => new Date(t).toISOString()).join();
  }

  private static at(year: number, month: number, day: number, hour: number, minute: number = 0): number {
    return new Date(year, month - 1, day, hour, minute).getTime();
  }
}
