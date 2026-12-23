/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class CronSchedule {
  private static readonly part: RegExp = /^(?:\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/u;
  private static readonly dayLimit: number = 366 * 5;
  private readonly minutes: readonly number[];
  private readonly hours: readonly number[];
  private readonly days: readonly number[];
  private readonly months: readonly number[];
  private readonly weekdays: readonly number[];
  private readonly takesEitherDay: boolean;

  private constructor(minutes: readonly number[], hours: readonly number[], days: readonly number[], months: readonly number[], weekdays: readonly number[],
    takesEitherDay: boolean) {
    this.minutes = minutes;
    this.hours = hours;
    this.days = days;
    this.months = months;
    this.weekdays = weekdays;
    this.takesEitherDay = takesEitherDay;
  }

  public static parse(text: string): CronSchedule | null {
    const [minute, hour, day, month, weekday, ...others] = text.trim().split(/\s+/u);
    if (Object.isUndefined(minute) || Object.isUndefined(hour) || Object.isUndefined(day) || Object.isUndefined(month) || Object.isUndefined(weekday)
      || others.length > 0)
      return null;
    const minutes = CronSchedule.valuesOf(minute, 0, 59);
    const hours = CronSchedule.valuesOf(hour, 0, 23);
    const days = CronSchedule.valuesOf(day, 1, 31);
    const months = CronSchedule.valuesOf(month, 1, 12);
    const weekdays = CronSchedule.valuesOf(weekday, 0, 7).map(t => t % 7);
    if ([minutes, hours, days, months, weekdays].some(t => t.length === 0))
      return null;
    return new CronSchedule(minutes, hours, days, months, weekdays, !day.startsWith("*") && !weekday.startsWith("*"));
  }

  public nextAfter(time: number): number | null {
    const from = new Date(time);
    for (let ahead = 0; ahead < CronSchedule.dayLimit; ahead++) {
      const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + ahead);
      if (!this.runsOn(day))
        continue;
      for (const hour of this.hours)
        for (const minute of this.minutes) {
          const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
          if (at.getTime() > time && at.getHours() === hour)
            return at.getTime();
        }
    }
    return null;
  }

  private runsOn(day: Date): boolean {
    if (!this.months.includes(day.getMonth() + 1))
      return false;
    const isDay = this.days.includes(day.getDate());
    const isWeekday = this.weekdays.includes(day.getDay());
    return this.takesEitherDay ? isDay || isWeekday : isDay && isWeekday;
  }

  private static valuesOf(field: string, least: number, most: number): readonly number[] {
    const values = new Set<number>();
    for (const part of field.split(",")) {
      const match = CronSchedule.part.exec(part);
      if (Object.isNull(match))
        return [];
      const [, first, last, every] = match;
      const from = Object.isUndefined(first) ? least : Number(first);
      const to = Object.isUndefined(last) ? Object.isUndefined(first) || !Object.isUndefined(every) ? most : from : Number(last);
      const step = Object.isUndefined(every) ? 1 : Number(every);
      if (from < least || to > most || from > to || step < 1)
        return [];
      for (let value = from; value <= to; value += step)
        values.add(value);
    }
    return [...values].toSorted((t, u) => t - u);
  }
}
