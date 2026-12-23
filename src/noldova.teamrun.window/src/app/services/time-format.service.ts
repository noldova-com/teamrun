/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable, type Signal, type WritableSignal, computed, signal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { DatePattern } from "@noldova/desktop.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { Resources as ProtocolResources, WrittenTime } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { WakeTask } from "../models/wake-task";

@Injectable({ providedIn: "root" })
export class TimeFormatService {
  private static readonly timePattern: WritableSignal<string> = signal(Resources.defaultTimeFormat);
  private static readonly dateTimePattern: WritableSignal<string> = signal(Resources.defaultDateTimeFormat);
  public static readonly formats: Signal<string> = computed(() => TimeFormatService.timePattern() + TimeFormatService.dateTimePattern());
  private static readonly shortDateTimePattern: Signal<string> = computed(() => TimeFormatService.shorten(TimeFormatService.dateTimePattern(),
    Resources.yearAndWeekdayTokens));
  private static readonly shortDatePattern: Signal<string> = computed(() => TimeFormatService.shorten(TimeFormatService.dateTimePattern(),
    [...Resources.yearAndWeekdayTokens, ...Resources.timeTokens]));
  private static readonly weekdayTimePattern: Signal<string> = computed(() => Resources.formatWeekdayTimePattern(TimeFormatService.timePattern()));
  private static readonly periodlessTimePattern: Signal<string> = computed(() => TimeFormatService.shorten(TimeFormatService.timePattern(),
    [Resources.dayPeriodToken]));
  private static readonly startsWithPeriod: Signal<boolean> = computed(() => TimeFormatService.timePattern().split(Resources.datePatternToken)
    .find((text, index) => index % 2 === 1 && !text.startsWith(Resources.datePatternQuote)) === Resources.dayPeriodToken);
  private static readonly watches: WeakMap<IWindowPartContext, readonly (() => void)[]> = new WeakMap();

  public static register(context: IWindowPartContext): void {
    TimeFormatService.watches.set(context, [
      TimeFormatService.follow(context, Resources.timeFormatSetting, TimeFormatService.timePattern, Resources.defaultTimeFormat),
      TimeFormatService.follow(context, Resources.dateTimeFormatSetting, TimeFormatService.dateTimePattern, Resources.defaultDateTimeFormat)
    ]);
  }

  public static release(context: IWindowPartContext): void {
    for (const unwatch of TimeFormatService.watches.get(context) ?? [])
      unwatch();
    TimeFormatService.watches.delete(context);
    TimeFormatService.timePattern.set(Resources.defaultTimeFormat);
    TimeFormatService.dateTimePattern.set(Resources.defaultDateTimeFormat);
  }

  public time(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.timePattern());
  }

  public timeRange(start: string | number, end: string | number): string {
    const first = this.time(start);
    const last = this.time(end);
    if (first === last)
      return first;
    const [firstPeriod, lastPeriod] = [start, end].map(t => DatePattern.format(new Date(t), Resources.dayPeriodToken));
    if (firstPeriod !== lastPeriod)
      return `${first}${Resources.timeRangeMark}${last}`;
    return TimeFormatService.startsWithPeriod() ? `${first}${Resources.timeRangeMark}${TimeFormatService.periodless(end)}`
      : `${TimeFormatService.periodless(start)}${Resources.timeRangeMark}${last}`;
  }

  public dateTime(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.dateTimePattern());
  }

  public shortDateTime(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.shortDateTimePattern());
  }

  public timeOn(at: string | number, day: string | number): string {
    return new Date(at).toDateString() === new Date(day).toDateString() ? this.time(at) : this.shortDateTime(at);
  }

  public wakeTaskName(task: WakeTask, sentAt: string): string | null {
    return task.kind === ProtocolResources.wakeReminderTask && !Object.isNull(task.name) ? this.timeOn(task.name, sentAt) : task.name;
  }

  public writtenText(text: string, payload: JsonValue, writtenAt: string): string {
    return WrittenTime.rewrite(text, WrittenTime.ofPayload(payload), t => ProtocolResources.formatWrittenTime(this.timeOn(t.at, writtenAt), t.isOn(writtenAt)));
  }

  public weekdayTime(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.weekdayTimePattern());
  }

  public shortDate(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.shortDatePattern());
  }

  private static periodless(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.periodlessTimePattern());
  }

  private static shorten(pattern: string, dropped: readonly string[]): string {
    const parts: { text: string; isToken: boolean }[] = [];
    pattern.split(Resources.datePatternToken).forEach((text, index) => {
      const isToken = index % 2 === 1 && !text.startsWith(Resources.datePatternQuote);
      const last = parts.at(-1);
      if (!isToken && !Object.isUndefined(last) && !last.isToken)
        last.text += text;
      else if (isToken || text.length > 0)
        parts.push({ text, isToken });
    });
    for (let at = parts.findIndex(t => t.isToken && dropped.includes(t.text)); at >= 0; at = parts.findIndex(t => t.isToken && dropped.includes(t.text))) {
      const before = at > 0 && !parts[at - 1]!.isToken;
      const after = at + 1 < parts.length && !parts[at + 1]!.isToken;
      parts.splice(before ? at - 1 : at, before || after ? 2 : 1);
    }
    return parts.some(t => t.isToken) ? parts.map(t => t.text).join("") : Resources.defaultShortDateFormat;
  }

  private static follow(context: IWindowPartContext, name: string, pattern: WritableSignal<string>, fallback: string): () => void {
    const apply = (value: JsonValue | undefined): void => pattern.set(Object.isString(value) && value.trim().length > 0 ? value : fallback);
    apply(context.readSetting(name));
    return context.onSettingChanged(name, t => apply(t));
  }
}
