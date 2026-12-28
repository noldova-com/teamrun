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
import { type Message, MessageAuthor, Resources as ProtocolResources, ShortDatePattern, WrittenTime } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { WakeTask } from "../models/wake-task";

@Injectable({ providedIn: "root" })
export class TimeFormatService {
  private static readonly timePattern: WritableSignal<string> = signal(Resources.defaultTimeFormat);
  private static readonly dateTimePattern: WritableSignal<string> = signal(Resources.defaultDateTimeFormat);
  public static readonly formats: Signal<string> = computed(() => TimeFormatService.timePattern() + TimeFormatService.dateTimePattern());
  private static readonly shortDateTimePattern: Signal<string> = computed(() => ShortDatePattern.dateTimeOf(TimeFormatService.dateTimePattern()));
  private static readonly shortDatePattern: Signal<string> = computed(() => ShortDatePattern.without(TimeFormatService.dateTimePattern(),
    [...ProtocolResources.yearAndWeekdayTokens, ...Resources.timeTokens]));
  private static readonly datePattern: Signal<string> = computed(() => ShortDatePattern.without(TimeFormatService.dateTimePattern(), Resources.timeTokens));
  private static readonly weekdayTimePattern: Signal<string> = computed(() => Resources.formatWeekdayTimePattern(TimeFormatService.timePattern()));
  private static readonly periodlessTimePattern: Signal<string> = computed(() => ShortDatePattern.without(TimeFormatService.timePattern(),
    [Resources.dayPeriodToken]));
  private static readonly startsWithPeriod: Signal<boolean> = computed(() => TimeFormatService.timePattern().split(ProtocolResources.datePatternToken)
    .find((text, index) => index % 2 === 1 && !text.startsWith(ProtocolResources.datePatternQuote)) === Resources.dayPeriodToken);
  private static readonly watches: WeakMap<IWindowPartContext, readonly (() => void)[]> = new WeakMap();

  public static messageTime(message: Message): string {
    return message.author === MessageAuthor.Provider ? message.startedAt ?? message.endedAt ?? message.createdAt : message.createdAt;
  }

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

  public dayAndTime(at: string | number, now: number): string {
    const time = new Date(at);
    return time.getFullYear() === new Date(now).getFullYear()
      ? Resources.formatDayAndTime(DatePattern.format(time, Resources.shortWeekdayToken), this.shortDateTime(at)) : this.dateTime(at);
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

  public agoOrDate(at: string | number, now: number): string {
    const time = new Date(at);
    const today = new Date(now);
    const dayBefore = (days: number): Date => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
    if (time >= dayBefore(0))
      return Resources.formatSince(Math.max(0, now - time.getTime()));
    if (time >= dayBefore(1))
      return Resources.yesterdayLabel;
    const days = Array.from({ length: Resources.daysPerWeek - 1 }, (_, i) => i + 1).findLast(t => time < dayBefore(t - 1));
    return Object.isUndefined(days) || time < dayBefore(Resources.daysPerWeek - 1) ? this.date(at) : Resources.formatDaysAgo(days);
  }

  public upcoming(at: string | number, now: number): string {
    const time = new Date(at);
    const today = new Date(now);
    const dayAhead = (days: number): Date => new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
    if (time.toDateString() === today.toDateString())
      return this.time(at);
    if (time < today || time >= dayAhead(Resources.daysPerWeek))
      return this.shortDateTime(at);
    return time < dayAhead(2) ? Resources.formatTomorrow(this.time(at)) : Resources.formatDayAndTime(DatePattern.format(time, Resources.shortWeekdayToken), this.time(at));
  }

  public weekdayTime(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.weekdayTimePattern());
  }

  public shortDate(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.shortDatePattern());
  }

  public date(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.datePattern());
  }

  private static periodless(at: string | number): string {
    return DatePattern.format(new Date(at), TimeFormatService.periodlessTimePattern());
  }

  private static follow(context: IWindowPartContext, name: string, pattern: WritableSignal<string>, fallback: string): () => void {
    const apply = (value: JsonValue | undefined): void => pattern.set(Object.isString(value) && value.trim().length > 0 ? value : fallback);
    apply(context.readSetting(name));
    return context.onSettingChanged(name, t => apply(t));
  }
}
