/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable, inject } from "@angular/core";

import "@noldova/context.core";
import { StatusBarItemState } from "@noldova/desktop.window";
import { type ContextUsage, type Message, type PlanUsage, type PlanWindow, PlanWindowName, type Provenance, ReplyUsage, type UsageReset, type UsageResets } from "@noldova/teamrun.protocol";

import { UsageLevel } from "../enums/usage-level";
import { LimitLeft } from "../models/limit-left";
import { ReplyStatRow } from "../models/reply-stat-row";
import { ReplyStats } from "../models/reply-stats";
import { Resources } from "../../resources";
import { UsageMeter } from "../models/usage-meter";
import { ClockService } from "./clock.service";
import { TimeFormatService } from "./time-format.service";

@Injectable({ providedIn: "root" })
export class UsageFormatterService {
  public static readonly hidden: StatusBarItemState = new StatusBarItemState(Resources.planUsageLabel, { isHidden: true });
  private static readonly noUsage: ReplyUsage = new ReplyUsage(null, null, null, null);
  private static readonly compact: Intl.NumberFormat = new Intl.NumberFormat(Resources.usageNumberLocale, Resources.compactCountOptions);

  private readonly clock: ClockService = inject(ClockService);
  private readonly times: TimeFormatService = inject(TimeFormatService);

  public contextPercent(context: ContextUsage): number {
    return UsageFormatterService.percentOf(context.usedTokens, context.windowTokens);
  }

  public compactPercent(context: ContextUsage): number | null {
    return Object.isNull(context.compactAtTokens) ? null : UsageFormatterService.percentOf(context.compactAtTokens, context.windowTokens);
  }

  public contextDetail(context: ContextUsage, teammate: string): string {
    const compact = this.compactPercent(context);
    const detail = Resources.formatContextDetail(teammate, UsageFormatterService.count(context.usedTokens), UsageFormatterService.count(context.windowTokens));
    return Object.isNull(compact) ? detail : `${detail} ${Resources.formatCompactsAt(compact)}`;
  }

  public questionUsage(usage: ReplyUsage): string {
    const label = this.statsLabel(usage) ?? Resources.noTokensReportedLabel;
    const parts = [Resources.latestQuestionLabel, label];
    if (!Object.isNull(usage.costUsd))
      parts.push(UsageFormatterService.cost(usage.costUsd));
    return parts.join(Resources.titleSeparator);
  }

  public replyStats(message: Message): string | null {
    const usage = message.provenance?.usage ?? UsageFormatterService.noUsage;
    const parts: string[] = [];
    if (!Object.isNull(usage.inputTokens))
      parts.push(Resources.formatTokensIn(UsageFormatterService.count(usage.inputTokens)));
    if (!Object.isNull(usage.outputTokens))
      parts.push(Resources.formatTokensOut(UsageFormatterService.count(usage.outputTokens)));
    if (!Object.isNull(message.startedAt) && !Object.isNull(message.endedAt))
      parts.push(Resources.formatDuration(Date.parse(message.endedAt) - Date.parse(message.startedAt)));
    if (!Object.isNull(usage.costUsd))
      parts.push(UsageFormatterService.cost(usage.costUsd));
    return parts.length === 0 ? null : parts.join(Resources.titleSeparator);
  }

  public statsOf(message: Message, model: string | null, backgroundWork: string | null = null): ReplyStats | null {
    const provenance = message.provenance;
    if (Object.isNull(provenance))
      return null;
    const usage = provenance.usage ?? UsageFormatterService.noUsage;
    const rows = this.rowsOf(usage, UsageFormatterService.isInputTotalOf(provenance), [UsageFormatterService.workedOf(message)], backgroundWork, model, [usage]);
    return new ReplyStats(this.statsLabel(usage), UsageFormatterService.hasTokens(usage) ? null : Resources.noTokensReportedText, rows);
  }

  public groupStatsOf(messages: readonly Message[], models: readonly (string | null)[], quietIds: ReadonlySet<string> = new Set(),
    unreadNote: string | null = null, backgroundWork: string | null = null): ReplyStats | null {
    if (messages.every(t => Object.isNull(t.provenance)))
      return null;
    const usages = messages.map(t => t.provenance?.usage ?? UsageFormatterService.noUsage);
    const usage = new ReplyUsage(UsageFormatterService.sumOf(usages, t => t.inputTokens), UsageFormatterService.sumOf(usages, t => t.outputTokens),
      UsageFormatterService.sumOf(usages, t => t.costUsd), usages.findLast(t => !Object.isNull(t.context))?.context ?? null,
      UsageFormatterService.sumOf(usages, t => t.cacheReadTokens), UsageFormatterService.sumOf(usages, t => t.cacheWriteTokens),
      UsageFormatterService.sumOf(usages, t => t.reasoningTokens));
    const isInputTotal = messages.every(t => Object.isNull(t.provenance?.usage?.inputTokens ?? null) || UsageFormatterService.isInputTotalOf(t.provenance));
    const isOneModel = new Set(models).size === 1;
    const rows = this.rowsOf(usage, isInputTotal, messages.map(t => UsageFormatterService.workedOf(t)), backgroundWork, isOneModel ? models.at(0) ?? null : null, usages);
    const isOneDay = new Set(messages.map(t => new Date(TimeFormatService.messageTime(t)).toDateString())).size === 1;
    const replies = messages.map((t, index) => new ReplyStatRow(isOneDay ? this.times.time(TimeFormatService.messageTime(t)) : this.times.shortDateTime(TimeFormatService.messageTime(t)),
      [quietIds.has(t.id) ? Resources.quietReplyLabel : null, isOneModel ? null : models.at(index) ?? null, this.replyStats(t) ?? Resources.noTokensReportedLabel].filter(u => !Object.isNull(u)).join(Resources.titleSeparator)));
    return new ReplyStats(this.statsLabel(usage), UsageFormatterService.hasTokens(usage) ? null : Resources.noTokensReportedByAnyText, rows, replies, unreadNote);
  }

  public planLines(usage: PlanUsage): readonly string[] {
    const windows = UsageFormatterService.ordered(usage);
    return windows.length === 0 ? [Resources.noUsageReportedLabel] : windows.map(t => this.lineIn(usage, t));
  }

  public resetsLine(resets: UsageResets, now: number): string {
    const next = resets.next;
    const expires = Object.isNull(next) || Object.isNull(next.expiresAt) ? null : this.expiryOf(next.expiry, now);
    return Resources.formatUsageResets(resets.available, expires, resets.available === 1 ? next?.title ?? null : null);
  }

  public resetName(reset: UsageReset, now: number): string {
    return Resources.formatResetName(reset.kind, Object.isNull(reset.expiresAt) ? null : this.expiryOf(reset.expiry, now));
  }

  public resetQuestion(usage: PlanUsage, reset: UsageReset, now: number): string {
    return Resources.formatNamedResetQuestion(this.resetName(reset, now), reset.description, this.leftBeforeReset(usage));
  }

  public unnamedResetQuestion(usage: PlanUsage, available: number): string {
    return Resources.formatResetQuestion(available, this.leftBeforeReset(usage));
  }

  private leftBeforeReset(usage: PlanUsage): string | null {
    const counted = UsageFormatterService.ordered(usage).flatMap(t => {
      const percent = this.meterOf(t).percent;
      return Object.isNull(percent) ? [] : [new LimitLeft(t.name, percent)];
    });
    if (usage.usedUp || counted.length === 0 || counted.some(t => t.percent === 0))
      return null;
    const periods = counted.filter(t => Resources.planPeriods.has(t.name));
    return (periods.length === 0 ? counted.slice(0, 1) : periods)
      .map(t => Resources.formatLeftOf(t.percent, Resources.planPeriods.get(t.name) ?? Resources.formatLimitName(Resources.planWindowLabels[t.name])))
      .join(Resources.andSeparator);
  }

  public limitsOf(usage: PlanUsage, pool: string | null = null): readonly UsageMeter[] {
    const meters = UsageFormatterService.isStoppedUnread(usage) ? [this.stopMeterOf(usage)]
      : UsageFormatterService.shownOf(usage).map(t => this.meterIn(usage, t));
    return Object.isNull(pool) ? meters : meters.map(t => new UsageMeter(Resources.formatPoolLimit(pool, t.label), t.percent, t.text, t.level,
      Resources.formatPoolLine(pool, t.description)));
  }

  public otherLines(usage: PlanUsage, pool: string | null = null): readonly string[] {
    const shown = UsageFormatterService.isStoppedUnread(usage) ? [] : UsageFormatterService.shownOf(usage);
    const lines = UsageFormatterService.ordered(usage).filter(t => !shown.includes(t)).map(t => this.lineOf(t));
    return Object.isNull(pool) ? lines : lines.map(t => Resources.formatPoolLine(pool, t));
  }

  public isNearLimit(usage: PlanUsage): boolean {
    return usage.windows.some(t => (UsageFormatterService.shownPercent(t) ?? UsageFormatterService.countPercent(t)) >= Resources.planWarningPercent);
  }

  public usedUpLabel(usage: PlanUsage | null, pool: string | null = null): string | null {
    if (Object.isNull(usage) || !usage.usedUp)
      return null;
    const limit = UsageFormatterService.limitOf(usage, pool, Resources.planWindowLabels);
    return this.withBack(Object.isNull(limit) ? Resources.usedUpLabel : Resources.formatLimitUsedUp(limit), usage.usedUpUntil);
  }

  public limitUntil(usage: PlanUsage | null, pool: string | null = null): string {
    const limit = usage?.usedUp === true ? UsageFormatterService.limitOf(usage, pool, Resources.planWindowLabels) : null;
    return Resources.formatUsageLimitUntil(limit, this.usedUpTimeOf(usage));
  }

  public usedUpDetail(usage: PlanUsage, pool: string | null = null): string | null {
    const label = this.usedUpLabel(usage, pool);
    return Object.isNull(label) ? null : [label, ...UsageFormatterService.figuresUnder(usage, Resources.planWindowShortLabels)].join(Resources.titleSeparator);
  }

  public usedUpTimeOf(usage: PlanUsage | null): string | null {
    const until = usage?.usedUpUntil ?? null;
    return Object.isNull(until) || Date.parse(until) <= this.clock.now() ? null : this.usedUpResetOf(Date.parse(until));
  }

  public leftLabel(usage: PlanUsage | null, pool: string | null = null): string | null {
    if (Object.isNull(usage))
      return null;
    if (usage.usedUp)
      return this.usedUpLabel(usage, pool);
    const used = UsageFormatterService.shownOf(usage).filter(t => !t.unlimited && Object.isNull(t.balance))
      .map(t => UsageFormatterService.shownPercent(t) ?? UsageFormatterService.countPercent(t));
    return used.length === 0 ? null : Resources.formatPercentLeft(Resources.fullPercent - Math.max(...used));
  }

  public usedUpState(until: string | null): string {
    return this.withBack(Resources.usedUpLabel, until);
  }

  public planStatus(usage: PlanUsage | null, provider: string, account: string | null = null, accountLines: readonly string[] = [],
    pool: string | null = null): StatusBarItemState {
    const isList = accountLines.length > 1;
    if (!isList && (Object.isNull(usage) || !usage.usedUp && usage.windows.length === 0 && !Object.isNull(usage.plan)))
      return UsageFormatterService.hidden;
    if (Object.isNull(usage))
      return new StatusBarItemState([account, Resources.noUsageReportedLabel].filter(t => !Object.isNull(t)).join(Resources.titleSeparator),
        { icon: Resources.planUsageGlyph, tooltip: accountLines.join(Resources.lineBreak), command: Resources.showProvidersCommand });
    const stop = this.usedUpLabel(usage, pool);
    const near = !Object.isNull(stop) || this.isNearLimit(usage);
    const windows = usage.windows.length === 0 ? Resources.noUsageReportedLabel : UsageFormatterService.shownOf(usage)
      .map(t => Resources.formatPlanShort(Resources.planWindowShortLabels[t.name], UsageFormatterService.figureOf(t, true))).join(Resources.titleSeparator);
    const figures = Object.isNull(stop) ? windows : this.shortStopOf(usage, pool, Object.isNull(account) ? Resources.usedUpLabel : Resources.usedUpStateLabel);
    const text = Object.isNull(account) ? figures : [account, figures].join(Resources.titleSeparator);
    const sentences = Resources.formatSentences([provider, ...(near ? [stop ?? Resources.nearPlanLimitLabel] : []),
      ...Object.isNull(stop) || UsageFormatterService.ordered(usage).length > 0 ? this.planLines(usage) : []]);
    const tooltip = isList ? accountLines.join(Resources.lineBreak) : sentences;
    return new StatusBarItemState(text, { icon: near ? Resources.planLimitGlyph : Resources.planUsageGlyph, tooltip, command: Resources.showProvidersCommand });
  }

  public accountLine(usage: PlanUsage | null, account: string, pool: string | null = null): string {
    const state = this.stateOf(usage, pool, t => UsageFormatterService.figureOf(t, true));
    const last = usage?.usedUp === true ? UsageFormatterService.figuresUnder(usage, Resources.planWindowListLabels) : [];
    return Resources.formatProviderLine(account, [state, ...last].join(Resources.providerPartSeparator));
  }

  public leftState(usage: PlanUsage | null, pool: string | null = null): string {
    return this.stateOf(usage, pool, t => UsageFormatterService.figureLeft(t));
  }

  private stateOf(usage: PlanUsage | null, pool: string | null, figureOf: (window: PlanWindow) => string): string {
    if (usage?.usedUp === true)
      return this.usedUpStateOf(usage, pool);
    const shown = Object.isNull(usage) ? [] : UsageFormatterService.listedOf(usage);
    if (shown.length === 0)
      return Resources.noProviderUsageLabel;
    const fullest = UsageFormatterService.byUse(shown.filter(t => !Object.isNull(t.resetsAt))).at(0);
    return shown.flatMap(t => {
      const figure = Resources.formatPlanShort(Resources.planWindowListLabels[t.name], figureOf(t));
      return t !== fullest || Object.isNull(t.resetsAt) ? [figure] : [figure, Resources.formatResets(this.shortResetOf(Date.parse(t.resetsAt)))];
    }).join(Resources.providerPartSeparator);
  }

  private usedUpStateOf(usage: PlanUsage, pool: string | null): string {
    const limit = UsageFormatterService.limitOf(usage, pool, Resources.planWindowListLabels);
    const until = UsageFormatterService.usedUpUntilOf(usage);
    const isPast = !Object.isNull(until) && Date.parse(until) <= this.clock.now();
    const text = Object.isNull(limit) ? Resources.usedUpStateLabel : Resources.formatPartUsedUp(limit);
    return this.withBack(text, isPast ? null : until);
  }

  private shortStopOf(usage: PlanUsage, pool: string | null, whole: string): string {
    const limit = UsageFormatterService.limitOf(usage, pool, Resources.planWindowShortLabels);
    return this.withBack(Object.isNull(limit) ? whole : Resources.formatPartUsedUp(limit), usage.usedUpUntil);
  }

  private withBack(text: string, until: string | null): string {
    if (Object.isNull(until))
      return text;
    const at = Date.parse(until);
    const now = this.clock.now();
    if (at <= now)
      return Resources.formatWasUsedUp(this.shortResetOf(at));
    const time = this.usedUpResetOf(at);
    const back = new Date(at).toDateString() === new Date(now).toDateString() ? Resources.formatBackAt(time) : Resources.formatBackOn(time);
    return [text, back].join(Resources.providerPartSeparator);
  }

  private rowsOf(usage: ReplyUsage, isInputTotal: boolean, worked: readonly (number | null)[], backgroundWork: string | null, model: string | null,
    usages: readonly ReplyUsage[]): readonly ReplyStatRow[] {
    const rows = [...UsageFormatterService.inputRows(usage, isInputTotal, usages), ...UsageFormatterService.outputRows(usage, usages)];
    if (!Object.isNull(usage.costUsd))
      rows.push(new ReplyStatRow(Resources.costLabel, `${UsageFormatterService.cost(usage.costUsd)}${UsageFormatterService.shareOf(usages.map(t => t.costUsd))}`));
    if (!Object.isNull(usage.context))
      rows.push(new ReplyStatRow(Resources.contextLabel,
        Resources.formatContextShare(this.contextPercent(usage.context), UsageFormatterService.count(usage.context.windowTokens))));
    const total = UsageFormatterService.totalOf(worked);
    if (!Object.isNull(total))
      rows.push(new ReplyStatRow(Resources.timeWorkedLabel, `${Resources.formatDuration(total)}${UsageFormatterService.shareOf(worked)}`));
    if (!Object.isNull(backgroundWork))
      rows.push(new ReplyStatRow(Resources.timeInBackgroundLabel, backgroundWork));
    if (!Object.isNull(model))
      rows.push(new ReplyStatRow(Resources.modelLabel, model));
    return rows;
  }

  private statsLabel(usage: ReplyUsage): string | null {
    const parts: string[] = [];
    if (!Object.isNull(usage.inputTokens))
      parts.push(Resources.formatShortTokensIn(UsageFormatterService.compact.format(usage.inputTokens)));
    if (!Object.isNull(usage.outputTokens))
      parts.push(Resources.formatShortTokensOut(UsageFormatterService.compact.format(usage.outputTokens)));
    if (parts.length > 0)
      return parts.join(Resources.titleSeparator);
    return Object.isNull(usage.context) ? null : Resources.formatShortContext(this.contextPercent(usage.context));
  }

  private stopMeterOf(usage: PlanUsage): UsageMeter {
    const state = this.usedUpState(usage.usedUpUntil);
    return new UsageMeter(Resources.stoppedLimitLabel, 0, state, UsageLevel.Warning, state);
  }

  private meterIn(usage: PlanUsage, window: PlanWindow): UsageMeter {
    return window !== usage.stoppedWindow ? this.meterOf(window)
      : new UsageMeter(Resources.planWindowShortLabels[window.name], 0, this.usedUpState(UsageFormatterService.usedUpUntilOf(usage)), UsageLevel.Warning,
        this.lineIn(usage, window));
  }

  private meterOf(window: PlanWindow): UsageMeter {
    const label = Resources.planWindowShortLabels[window.name];
    if (window.unlimited || !Object.isNull(window.balance)) {
      const text = UsageFormatterService.figureLeft(window);
      const isWhole = label === Resources.planWindowLabels[window.name];
      return new UsageMeter(label, null, text, UsageLevel.Normal, isWhole ? String.empty : this.lineOf(window));
    }
    const level = UsageFormatterService.levelOf(UsageFormatterService.usedOf(window));
    const figure = UsageFormatterService.figureLeft(window);
    const reset = level !== UsageLevel.Normal && !Object.isNull(window.resetsAt) ? this.shortResetOf(Date.parse(window.resetsAt)) : null;
    const text = Object.isNull(reset) ? figure : `${figure}${Resources.titleSeparator}${reset}`;
    return new UsageMeter(label, UsageFormatterService.percentLeft(window), text, level, this.lineOf(window));
  }

  public resetTimes(usage: PlanUsage): string | null {
    const now = this.clock.now();
    const times = UsageFormatterService.ordered(usage).flatMap(t => Object.isNull(t.resetsAt) || Date.parse(t.resetsAt) <= now ? []
      : [Resources.formatPeriodReset(Resources.planWindowShortLabels[t.name], this.usedUpResetOf(Date.parse(t.resetsAt)))]);
    return times.length === 0 ? null : Resources.formatAccountResets(times);
  }

  private lineOf(window: PlanWindow): string {
    return this.lineWith(window, UsageFormatterService.figureOf(window, false));
  }

  private lineIn(usage: PlanUsage, window: PlanWindow): string {
    return this.lineWith(window, UsageFormatterService.figureIn(usage, window, false));
  }

  private lineWith(window: PlanWindow, figure: string): string {
    return Resources.formatPlanWindow(Resources.planWindowLabels[window.name], figure, this.resetOf(window));
  }

  private shortResetOf(at: number): string {
    const now = this.clock.now();
    const today = new Date(at).toDateString() === new Date(now).toDateString();
    if (today)
      return this.times.time(at);
    return at - now < Resources.dayMilliseconds ? this.times.shortDateTime(at) : this.times.shortDate(at);
  }

  private expiryOf(at: number, now: number): string {
    if (at - now >= Resources.dayMilliseconds)
      return this.times.shortDate(at);
    const time = this.times.time(at);
    return new Date(at).toDateString() === new Date(now).toDateString() ? Resources.formatTimeToday(time) : Resources.formatTimeTomorrow(time);
  }

  private usedUpResetOf(at: number): string {
    const now = this.clock.now();
    if (new Date(at).toDateString() === new Date(now).toDateString())
      return this.times.time(at);
    return at > now && at - now < Resources.weekMilliseconds ? this.times.weekdayTime(at) : this.times.shortDate(at);
  }

  private resetOf(window: PlanWindow): string | null {
    if (window.unlimited || !Object.isNull(window.balance))
      return null;
    if (Object.isNull(window.resetsAt))
      return Resources.noResetLabel;
    const at = Date.parse(window.resetsAt);
    const today = new Date(at).toDateString() === new Date(this.clock.now()).toDateString();
    return Resources.formatResets(today ? this.times.time(at) : this.times.dateTime(at));
  }

  private static sumOf(usages: readonly ReplyUsage[], read: (usage: ReplyUsage) => number | null): number | null {
    return UsageFormatterService.totalOf(usages.map(read));
  }

  private static totalOf(counts: readonly (number | null)[]): number | null {
    const reported = counts.filter(t => !Object.isNull(t));
    return reported.length === 0 ? null : reported.reduce((total, t) => total + t, 0);
  }

  private static shareOf(counts: readonly (number | null)[]): string {
    const reported = counts.filter(t => !Object.isNull(t)).length;
    return reported === counts.length ? String.empty : Resources.formatReportedShare(reported, counts.length);
  }

  private static sharedCount(total: number, usages: readonly ReplyUsage[], read: (usage: ReplyUsage) => number | null): string {
    return `${UsageFormatterService.count(total)}${UsageFormatterService.shareOf(usages.map(read))}`;
  }

  private static newInputOf(usage: ReplyUsage): number | null {
    const cached = UsageFormatterService.totalOf([usage.cacheReadTokens, usage.cacheWriteTokens]);
    return Object.isNull(usage.inputTokens) || Object.isNull(cached) ? null : Math.max(0, usage.inputTokens - cached);
  }

  private static hasTokens(usage: ReplyUsage): boolean {
    return !Object.isNull(usage.inputTokens) || !Object.isNull(usage.outputTokens);
  }

  private static isInputTotalOf(provenance: Provenance | null): boolean {
    return !Object.isNull(provenance) && Resources.newInputKinds.includes(provenance.observed.kind ?? provenance.requested.kind);
  }

  private static workedOf(message: Message): number | null {
    return Object.isNull(message.startedAt) || Object.isNull(message.endedAt) ? null : Date.parse(message.endedAt) - Date.parse(message.startedAt);
  }

  private static inputRows(usage: ReplyUsage, isInputTotal: boolean, usages: readonly ReplyUsage[]): readonly ReplyStatRow[] {
    const input = usage.inputTokens;
    const isNested = !Object.isNull(input);
    const rows: ReplyStatRow[] = Object.isNull(input) ? []
      : [new ReplyStatRow(Resources.tokensInLabel, UsageFormatterService.sharedCount(input, usages, t => t.inputTokens))];
    if (!Object.isNull(usage.cacheReadTokens))
      rows.push(new ReplyStatRow(Resources.fromCacheLabel, UsageFormatterService.sharedCount(usage.cacheReadTokens, usages, t => t.cacheReadTokens), isNested));
    if (!Object.isNull(usage.cacheWriteTokens))
      rows.push(new ReplyStatRow(Resources.writtenToCacheLabel, UsageFormatterService.sharedCount(usage.cacheWriteTokens, usages, t => t.cacheWriteTokens), isNested));
    const fresh = UsageFormatterService.sumOf(usages, t => UsageFormatterService.newInputOf(t));
    if (!Object.isNull(fresh) && isInputTotal && usages.every(t => Object.isNull(t.inputTokens) || !Object.isNull(UsageFormatterService.newInputOf(t))))
      rows.push(new ReplyStatRow(Resources.newInputLabel, UsageFormatterService.sharedCount(fresh, usages, t => t.inputTokens), true));
    return rows;
  }

  private static outputRows(usage: ReplyUsage, usages: readonly ReplyUsage[]): readonly ReplyStatRow[] {
    const output = usage.outputTokens;
    const rows: ReplyStatRow[] = Object.isNull(output) ? []
      : [new ReplyStatRow(Resources.tokensOutLabel, UsageFormatterService.sharedCount(output, usages, t => t.outputTokens))];
    if (!Object.isNull(usage.reasoningTokens))
      rows.push(new ReplyStatRow(Resources.reasoningLabel, UsageFormatterService.sharedCount(usage.reasoningTokens, usages, t => t.reasoningTokens), !Object.isNull(output)));
    return rows;
  }

  private static cost(costUsd: number): string {
    return Resources.formatCost(costUsd.toFixed(costUsd > 0 && costUsd < Resources.smallCostUsd ? Resources.smallCostDigits : Resources.costDigits));
  }

  private static ordered(usage: PlanUsage): readonly PlanWindow[] {
    const names = Object.values(PlanWindowName);
    const stopped = usage.stoppedWindow;
    const windows = Object.isNull(stopped) || usage.windows.includes(stopped) ? usage.windows : [...usage.windows, stopped];
    return windows.toSorted((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
  }

  private static isStoppedUnread(usage: PlanUsage): boolean {
    return usage.usedUp && Object.isNull(usage.stoppedWindow);
  }

  private static shownOf(usage: PlanUsage): readonly PlanWindow[] {
    const stopped = usage.stoppedWindow;
    const windows = UsageFormatterService.ordered(usage);
    const others = windows.filter(t => t !== stopped).toSorted((a, b) => Number(b.isUsedUp) - Number(a.isUsedUp));
    const shown = [...Object.isNull(stopped) ? [] : [stopped], ...others].slice(0, Resources.shownPlanWindows);
    return windows.filter(t => shown.includes(t));
  }

  private static listedOf(usage: PlanUsage): readonly PlanWindow[] {
    const shown = UsageFormatterService.shownOf(usage);
    return [...shown, ...UsageFormatterService.byUse([...shown, ...usage.windows.filter(t => !shown.includes(t))]).slice(0, 1).filter(t => !shown.includes(t))];
  }

  private static byUse(windows: readonly PlanWindow[]): readonly PlanWindow[] {
    return windows.toSorted((a, b) => UsageFormatterService.usedOf(b) - UsageFormatterService.usedOf(a));
  }

  private static figureOf(window: PlanWindow, short: boolean): string {
    const percent = UsageFormatterService.shownPercent(window);
    if (window.unlimited)
      return Resources.unlimitedPlanLabel;
    if (!Object.isNull(window.balance))
      return UsageFormatterService.balanceLeft(window.balance);
    if (Object.isNull(window.used))
      return short ? Resources.formatShortPercent(percent!) : Resources.formatPercentUsed(percent!);
    const used = UsageFormatterService.count(window.used);
    const allowance = UsageFormatterService.count(window.allowance!);
    return short ? Resources.formatShortCount(used, allowance, percent) : Resources.formatCountUsed(used, allowance, percent);
  }

  private static figureIn(usage: PlanUsage, window: PlanWindow, short: boolean): string {
    const figure = UsageFormatterService.figureOf(window, short);
    return usage.windows.includes(window) ? figure : Resources.formatWhenLastRead(figure);
  }

  private static figureLeft(window: PlanWindow): string {
    if (window.unlimited || !Object.isNull(window.balance))
      return UsageFormatterService.figureOf(window, true);
    return Object.isNull(window.used) || Object.isNull(window.allowance) ? Resources.formatShortLeft(UsageFormatterService.percentLeft(window))
      : Resources.formatShortCountLeft(UsageFormatterService.count(Math.max(0, window.allowance - window.used)), UsageFormatterService.count(window.allowance));
  }

  private static percentLeft(window: PlanWindow): number {
    return Math.max(0, Resources.wholePercent - UsageFormatterService.usedOf(window));
  }

  private static balanceLeft(balance: number): string {
    return balance > 0 && balance < 1 ? Resources.lessThanOneLeft : Resources.formatBalanceLeft(UsageFormatterService.count(Math.floor(balance)));
  }

  private static limitOf(usage: PlanUsage, pool: string | null, labels: Readonly<Record<PlanWindowName, string>>): string | null {
    const stopped = usage.stoppedWindow;
    if (Object.isNull(stopped) || !Resources.partLimitWindows.includes(stopped.name))
      return pool;
    return Object.isNull(pool) ? labels[stopped.name] : Resources.formatPoolLimit(pool, labels[stopped.name]);
  }

  private static figuresUnder(usage: PlanUsage, labels: Readonly<Record<PlanWindowName, string>>): readonly string[] {
    const stopped = usage.stoppedWindow;
    return (Object.isNull(stopped) ? UsageFormatterService.shownOf(usage) : [stopped]).filter(t => !t.isUsedUp)
      .map(t => Resources.formatPlanShort(labels[t.name], UsageFormatterService.figureIn(usage, t, true)));
  }

  private static usedUpUntilOf(usage: PlanUsage): string | null {
    return usage.usedUpUntil ?? (Object.isNull(usage.pool) ? usage.stoppedWindow?.resetsAt : null) ?? null;
  }

  private static usedOf(window: PlanWindow): number {
    return UsageFormatterService.shownPercent(window) ?? UsageFormatterService.countPercent(window);
  }

  private static countPercent(window: PlanWindow): number {
    return Object.isNull(window.used) ? 0 : UsageFormatterService.percentOf(window.used, window.allowance!);
  }

  private static levelOf(percent: number): UsageLevel {
    if (percent >= Resources.planCriticalPercent)
      return UsageLevel.Critical;
    return percent >= Resources.planWarningPercent ? UsageLevel.Warning : UsageLevel.Normal;
  }

  private static shownPercent(window: PlanWindow): number | null {
    return Object.isNull(window.usedPercent) ? null : Math.round(window.usedPercent);
  }

  private static percentOf(part: number, whole: number): number {
    return Math.min(Resources.fullPercent, Math.round(part / whole * Resources.fullPercent));
  }

  private static count(value: number): string {
    return value.toLocaleString(Resources.usageNumberLocale);
  }
}
