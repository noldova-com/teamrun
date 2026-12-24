/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DatePattern } from "@noldova/desktop.protocol";
import type { IModuleSettings } from "@noldova/desktop.runtime";
import { type MessageDetail, Resources as ProtocolResources, ShortDatePattern, WrittenTime } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class WrittenTimes {
  private readonly settings: IModuleSettings;

  public constructor(settings: IModuleSettings) {
    this.settings = settings;
  }

  public textOf(detail: MessageDetail): string {
    return WrittenTime.rewrite(detail.text, WrittenTime.ofPayload(detail.payload), t => {
      const isSameDay = t.isOn(detail.createdAt);
      const pattern = isSameDay ? this.patternOf(Resources.timeFormatSetting, Resources.defaultTimeFormat)
        : ShortDatePattern.dateTimeOf(this.patternOf(Resources.dateTimeFormatSetting, Resources.defaultDateTimeFormat));
      return ProtocolResources.formatWrittenTime(DatePattern.format(new Date(t.at), pattern), isSameDay);
    });
  }

  public dateTimeOf(at: string): string {
    return DatePattern.format(new Date(at), this.patternOf(Resources.dateTimeFormatSetting, Resources.defaultDateTimeFormat));
  }

  private patternOf(setting: string, fallback: string): string {
    const pattern = this.settings.read(setting);
    return Object.isString(pattern) && !String.isNullOrWhitespace(pattern) ? pattern : fallback;
  }
}
