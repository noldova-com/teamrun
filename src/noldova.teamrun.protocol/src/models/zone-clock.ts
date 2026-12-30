/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";

export class ZoneClock {
  private readonly format: Intl.DateTimeFormat;

  public constructor(zone: string) {
    this.format = new Intl.DateTimeFormat(Resources.zoneClockLocale, {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"
    });
  }

  public wallOf(time: number): Date {
    return new Date(time + this.offsetAt(time));
  }

  public timeOf(year: number, month: number, day: number, hour: number, minute: number): number {
    const wall = Date.UTC(year, month, day, hour, minute);
    const [before, after] = [this.offsetAt(wall - Resources.millisecondsInDay), this.offsetAt(wall + Resources.millisecondsInDay)];
    return this.offsetAt(wall - before) !== before && this.offsetAt(wall - after) === after ? wall - after : wall - before;
  }

  private offsetAt(time: number): number {
    const parts = new Map(this.format.formatToParts(time).map(t => [t.type, Number(t.value)]));
    const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] =
      (["year", "month", "day", "hour", "minute", "second"] as const).map(t => parts.get(t));
    return Date.UTC(year, month - 1, day, hour, minute, second) - Math.floor(time / Resources.millisecondsInSecond) * Resources.millisecondsInSecond;
  }
}
