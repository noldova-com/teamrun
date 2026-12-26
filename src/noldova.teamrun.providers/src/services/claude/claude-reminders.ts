/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SessionCronSummary } from "@anthropic-ai/claude-agent-sdk";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { CronSchedule, TurnReminder } from "@noldova/teamrun.core";

import { ClaudeVersion } from "../../models/claude-version.js";
import { Resources } from "../../resources.js";

export class ClaudeReminders {
  private readonly wakeups: Set<string> = new Set();
  private lifetime: number = Resources.earlierReminderLifetime;
  private readonly removed: string[] = [];
  private known: readonly TurnReminder[] = [];

  public get waiting(): readonly TurnReminder[] {
    return this.known;
  }

  public static promptsOf(asked: string): readonly string[] {
    return Resources.claudeLoopTick.test(asked) ? [asked, ...Resources.claudeLoopMarks] : [asked];
  }

  public noteVersion(version: string): void {
    this.lifetime = ClaudeVersion.isAtLeast(version, Resources.claudeLongRemindersVersion)
      ? Resources.reminderLifetime : Resources.earlierReminderLifetime;
  }

  public expect(reminder: TurnReminder): void {
    this.known = [reminder];
  }

  public takeRemoved(): readonly string[] {
    return this.removed.splice(0);
  }

  public noteTool(name: string, input: unknown, response: unknown, now: number): boolean {
    const asked = JsonReader.fromValue(input);
    if (name === Resources.claudeCronDeleteTool) {
      const id = asked.readNonBlankString(Resources.claudeCronIdKey);
      this.known = this.known.filter(t => t.id !== id);
      this.removed.push(id);
      return true;
    }
    if (!asked.hasField(Resources.claudeCronPromptKey))
      return false;
    const prompt = asked.readNonBlankString(Resources.claudeCronPromptKey);
    if (name !== Resources.claudeCronCreateTool) {
      this.wakeups.add(prompt);
      return false;
    }
    const repeats = !asked.hasField(Resources.claudeCronRecurringKey) || asked.readBoolean(Resources.claudeCronRecurringKey);
    const kept = this.reminderOf(JsonReader.fromValue(response).readNonBlankString(Resources.claudeCronIdKey),
      asked.readNonBlankString(Resources.claudeCronScheduleKey), repeats, prompt, now, true);
    this.known = [...this.known, ...kept];
    return kept.length > 0;
  }

  public read(crons: readonly SessionCronSummary[], now: number): void {
    this.known = crons.flatMap(t => this.reminderOf(t.id, t.schedule, t.recurring, t.prompt, now, false));
  }

  public openFor(now: number): number {
    return Math.max(0, ...this.known.filter(t => t.dueAt - now <= Resources.reminderOpenWindow)
      .map(t => t.dueAt + (t.repeats ? Resources.reminderRepeatGrace : Resources.reminderOnceGrace) - now));
  }

  private reminderOf(id: string, schedule: string, repeats: boolean, shown: string, now: number, isCreated: boolean): readonly TurnReminder[] {
    const known = this.known.find(t => t.id === id);
    const start = Resources.claudeCutPrompt.exec(shown)?.[1];
    const prompt = Object.isUndefined(start) ? shown
      : [...Object.isUndefined(known) ? [] : [known.prompt], ...this.wakeups].find(t => t.startsWith(start)) ?? start;
    const dueAt = (repeats ? null : known?.dueAt) ?? CronSchedule.parse(schedule)?.nextAfter(now);
    return Object.isNullOrUndefined(dueAt) || String.isNullOrWhitespace(prompt) ? []
      : [new TurnReminder(id, schedule, repeats, prompt, isCreated || (known?.isRestored ?? !this.wakeups.has(prompt)), dueAt,
        repeats ? known?.lifetime ?? this.lifetime : null)];
  }
}
