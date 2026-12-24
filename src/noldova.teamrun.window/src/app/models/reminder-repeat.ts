/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class ReminderRepeat {
  public static textOf(schedule: string): string {
    const [minute, hour, day, month, weekday, ...others] = schedule.trim().split(/\s+/u);
    if (Object.isUndefined(minute) || Object.isUndefined(hour) || Object.isUndefined(day) || Object.isUndefined(weekday) || others.length > 0
      || month !== Resources.anyScheduleValue)
      return Resources.reminderRepeats;
    const isDaily = day === Resources.anyScheduleValue && weekday === Resources.anyScheduleValue;
    const minutes = ReminderRepeat.stepOf(minute, Resources.minutesPerHour);
    const hours = ReminderRepeat.stepOf(hour, Resources.hoursPerDay);
    if (isDaily && hours === 1 && !Object.isNull(minutes))
      return minutes === Resources.minutesPerHour ? Resources.formatRepeat(1, Resources.hourUnit) : Resources.formatRepeat(minutes, Resources.minuteUnit);
    if (minutes !== Resources.minutesPerHour || Object.isNull(hours))
      return Resources.reminderRepeats;
    if (isDaily)
      return hours === Resources.hoursPerDay ? Resources.formatRepeat(1, Resources.dayUnit) : Resources.formatRepeat(hours, Resources.hourUnit);
    if (hours !== Resources.hoursPerDay)
      return Resources.reminderRepeats;
    if (day === Resources.anyScheduleValue)
      return weekday === Resources.workdaySchedule ? Resources.formatRepeat(1, Resources.workdayUnit)
        : ReminderRepeat.isNumber(weekday) ? Resources.formatRepeat(1, Resources.weekUnit) : Resources.reminderRepeats;
    return weekday === Resources.anyScheduleValue && ReminderRepeat.isNumber(day) ? Resources.formatRepeat(1, Resources.monthUnit) : Resources.reminderRepeats;
  }

  private static stepOf(field: string, size: number): number | null {
    const values = field.split(",").flatMap(t => ReminderRepeat.valuesOf(t, size)).sort((a, b) => a - b);
    const [first] = values;
    const step = size / values.length;
    return !Object.isUndefined(first) && values.every((value, index) => value === first + index * step) ? step : null;
  }

  private static valuesOf(part: string, size: number): readonly number[] {
    if (ReminderRepeat.isNumber(part))
      return [Number(part)];
    const match = Resources.schedulePart.exec(part);
    if (Object.isNull(match))
      return [];
    const [, first, last, every] = match;
    const from = Number(first ?? 0);
    const to = Number(last ?? size - 1);
    const step = Math.max(1, Number(every ?? 1));
    return Array.from({ length: size }, (_, value) => value).filter(t => t >= from && t <= to && (t - from) % step === 0);
  }

  private static isNumber(field: string): boolean {
    return Resources.scheduleNumber.test(field);
  }
}
