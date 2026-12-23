/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CronSchedule } from "@noldova/teamrun.core";

@TestClass
export class CronScheduleTests {
  @TestMethod
  @TestData("* * * * *", "2026-12-22 07:04")
  @TestData("3 7 22 12 *", "2027-12-22 07:03")
  @TestData("5 7 22 12 *", "2026-12-22 07:05")
  @TestData("*/15 * * * *", "2026-12-22 07:15")
  @TestData("10/20 * * * *", "2026-12-22 07:10")
  @TestData("0 9-17/4 * * *", "2026-12-22 09:00")
  @TestData("30 6,8 * * *", "2026-12-22 08:30")
  @TestData("0 7 * * 1-5", "2026-12-23 07:00")
  @TestData("0 7 * * 7", "2026-12-27 07:00")
  @TestData("0 7 1 * *", "2027-01-01 07:00")
  @TestData("0 7 24 * 3", "2026-12-23 07:00")
  @TestData("0 7 */2 * 3", "2026-12-23 07:00")
  @TestData("0 7 29 2 *", "2028-02-29 07:00")
  public findsTheNextRunInLocalTime(schedule: string, expected: string): void {
    const next = CronSchedule.parse(schedule)?.nextAfter(new Date(2026, 11, 22, 7, 3, 20).getTime()) ?? null;

    Assert.isNotNull(next);
    Assert.areEqual(expected, CronScheduleTests.shown(new Date(next)));
  }

  @TestMethod
  public findsNoRunOnADayThatNeverComes(): void {
    Assert.isNull(CronSchedule.parse("0 7 31 2 *")?.nextAfter(new Date(2026, 11, 22).getTime()) ?? null);
  }

  @TestMethod
  @TestData("")
  @TestData("* * * *")
  @TestData("* * * * * *")
  @TestData("60 * * * *")
  @TestData("* 24 * * *")
  @TestData("* * 0 * *")
  @TestData("* * * 13 *")
  @TestData("* * * * 8")
  @TestData("5-3 * * * *")
  @TestData("*/0 * * * *")
  @TestData("noon * * * *")
  public readsNoScheduleFromAnythingElse(schedule: string): void {
    Assert.isNull(CronSchedule.parse(schedule));
  }

  private static shown(at: Date): string {
    const two = (value: number): string => String(value).padStart(2, "0");
    return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}`;
  }
}
