/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { AutomationRepeat } from "../enums/automation-repeat.js";
import { Resources } from "../resources.js";
import { ZoneClock } from "./zone-clock.js";

export class AutomationTime {
  public readonly repeat: AutomationRepeat;
  public readonly time: string | null;
  public readonly date: string | null;
  public readonly days: readonly number[];
  public readonly hours: number | null;

  public constructor(repeat: AutomationRepeat, time: string | null, date: string | null, days: readonly number[], hours: number | null) {
    const isHourly = repeat === AutomationRepeat.Hours;
    if (isHourly !== Object.isNull(time) || (!Object.isNull(time) && !Resources.automationTimePattern.test(time)))
      throw new ArgumentException(Resources.automationTimeInvalid, Resources.timeField);
    if ((repeat === AutomationRepeat.Once) !== !Object.isNull(date) || (!Object.isNull(date) && !AutomationTime.isDate(date)))
      throw new ArgumentException(Resources.automationDateInvalid, Resources.dateField);
    if ((repeat === AutomationRepeat.Weekdays) !== days.length > 0 || days.some(t => !Number.isInteger(t) || t < 0 || t > 6) || new Set(days).size !== days.length)
      throw new ArgumentException(Resources.automationDaysInvalid, Resources.daysField);
    if (isHourly !== !Object.isNull(hours) || (!Object.isNull(hours)
      && (!Number.isInteger(hours) || hours < Resources.minimumAutomationHours || hours > Resources.maximumAutomationHours)))
      throw new ArgumentException(Resources.automationHoursInvalid, Resources.hoursField);

    this.repeat = repeat;
    this.time = time;
    this.date = date;
    this.days = days.toSorted((t, u) => t - u);
    this.hours = hours;
  }

  public static fromReader(reader: JsonReader): AutomationTime {
    return new AutomationTime(reader.readOneOf(Resources.repeatField, Object.values(AutomationRepeat)), reader.readNullableString(Resources.timeField),
      reader.readNullableString(Resources.dateField), reader.readNumberArray(Resources.daysField), reader.readNullableInteger(Resources.hoursField));
  }

  public nextAfter(time: number, zone: string): number | null {
    if (!Object.isNull(this.hours))
      return time + this.hours * Resources.millisecondsInHour;
    const clock = new ZoneClock(zone);
    const [hour = 0, minute = 0] = String(this.time).split(Resources.automationTimeSeparator).map(Number);
    if (!Object.isNull(this.date)) {
      const [year = 0, month = 1, day = 1] = this.date.split(Resources.automationDateSeparator).map(Number);
      const at = clock.timeOf(year, month - 1, day, hour, minute);
      return at > time ? at : null;
    }
    const from = clock.wallOf(time);
    const starts = Array.from({ length: Resources.daysInWeek + 2 }, (_, index) => index - 1)
      .filter(t => this.repeat === AutomationRepeat.Daily || this.days.includes((from.getUTCDay() + t + Resources.daysInWeek) % Resources.daysInWeek))
      .map(t => clock.timeOf(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + t, hour, minute));
    return Math.min(...starts.filter(t => t > time));
  }

  public toJson(): JsonObject {
    return {
      [Resources.repeatField]: this.repeat,
      [Resources.timeField]: this.time,
      [Resources.dateField]: this.date,
      [Resources.daysField]: [...this.days],
      [Resources.hoursField]: this.hours
    };
  }

  private static isDate(date: string): boolean {
    const at = new Date(`${date}T00:00:00Z`);
    return Resources.automationDatePattern.test(date) && !Number.isNaN(at.getTime()) && at.toISOString().startsWith(date);
  }
}
