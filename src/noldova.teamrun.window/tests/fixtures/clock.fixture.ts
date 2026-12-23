/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../src/resources";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";

export class Clock {
  public static readonly all: readonly Clock[] = [
    new Clock("24 hours", "HH:mm", "d MMM yyyy, HH:mm", true),
    new Clock("AM and PM", "h:mm a", "MMM d, yyyy, h:mm a", false)
  ];

  public readonly name: string;
  public readonly timeFormat: string;
  public readonly dateTimeFormat: string;
  private readonly isWholeDay: boolean;

  private constructor(name: string, timeFormat: string, dateTimeFormat: string, isWholeDay: boolean) {
    this.name = name;
    this.timeFormat = timeFormat;
    this.dateTimeFormat = dateTimeFormat;
    this.isWholeDay = isWholeDay;
  }

  public choose(context: FakeWindowPartContext): void {
    context.changeSetting(Resources.timeFormatSetting, this.timeFormat);
    context.changeSetting(Resources.dateTimeFormatSetting, this.dateTimeFormat);
  }

  public pick(wholeDay: string, halfDay: string): string {
    return this.isWholeDay ? wholeDay : halfDay;
  }
}
