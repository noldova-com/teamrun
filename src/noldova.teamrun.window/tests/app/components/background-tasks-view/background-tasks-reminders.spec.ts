/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import { WindowPartTokens } from "@noldova/desktop.window";
import { BackgroundTask, BackgroundTaskStatus, ChatReminder, ChatRemindersPayload, EventName, Harness, MethodName, Teammate } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { BackgroundTasksViewComponent } from "../../../../src/app/components/background-tasks-view/background-tasks-view.component";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { ReminderStoreService } from "../../../../src/app/services/reminder-store.service";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("BackgroundTasksViewComponent's reminders", () => {
  const chatId = SampleData.conversation.id;
  const now = new Date(2026, 11, 24, 8, 0).getTime();
  const minute = 60_000;
  const reminder = (id: string, text: string, minutes: number, schedule: string | null = null, teammateId: string | null = null): ChatReminder =>
    new ChatReminder(id, chatId, teammateId, "claude", text, new Date(now + minutes * minute).toISOString(), schedule ?? "0 9 24 12 *", !Object.isNull(schedule));
  let context: FakeWindowPartContext;
  let clock: FakeClock;
  let fixture: ComponentFixture<BackgroundTasksViewComponent>;
  let reminders: readonly ChatReminder[];

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const texts = (selector: string): string[] => [...element().querySelectorAll(selector)].map(t => t.textContent?.trim() ?? "");
  const button = (selector: string): HTMLButtonElement => Required.of(element().querySelector<HTMLButtonElement>(selector));
  const crosses = (): boolean[] => [...element().querySelectorAll(".reminder-cancel")].map(t => t.getAttribute("aria-disabled") === "true");
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const createAsync = async (tasks: readonly BackgroundTask[] = []): Promise<void> => {
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(BackgroundTasksViewComponent);
    const store = ChatStoreService.of(context);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(chatId);
    await settle();
  };

  beforeEach(() => {
    clock = new FakeClock(now);
    reminders = [reminder("r1", "Look at the checks again.\nTell me when they pass.", 30, "*/30 * * * *"), reminder("r2", "Check the new version", 25 * 60)];
    context = SampleData.createContext().answer(MethodName.ReminderList, () => new ChatRemindersPayload(chatId, reminders).toJson())
      .answer(MethodName.ReminderCancel, () => new ChatRemindersPayload(chatId, reminders.slice(1)).toJson());
  });

  afterEach(() => {
    ChatStoreService.release(context);
    BackgroundTaskStoreService.release(context);
    ReminderStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("lists the chat's reminders between Running and Finished, with whose they are and when they're due", async () => {
    const at = (minutes: number): string => new Date(now + minutes * minute).toISOString();
    await createAsync([new BackgroundTask("t1", chatId, "m1", "claude", "npm run dev", BackgroundTaskStatus.Running, null, at(-2), null, ""),
      new BackgroundTask("t2", chatId, "m1", "claude", "npm test", BackgroundTaskStatus.Completed, 0, at(-2), at(-1), "")]);

    await Wait.until(() => expect(texts(".tasks-title")).toEqual(["Running", "Reminders", "Finished"]));
    expect([texts(".tasks-reminders .tasks-count"), texts(".reminder-due"), element().querySelector(".tasks-empty")])
      .toEqual([["2"], ["Claude Code · 8:30 AM, repeats", "Claude Code · Tomorrow, 9:00 AM"], null]);

    clock.advance(16 * 60 * minute);
    await Wait.until(() => expect(texts(".reminder-due")[1]).toBe("Claude Code · 9:00 AM"));
    AccessibilityFixture.expectNamed(element());
  });

  it("moves, hides and covers nothing in a reminder's row under the pointer", async () => {
    PointedRow.applyLook();
    await createAsync();
    const rows = [...element().querySelectorAll<HTMLElement>("nol-teamrun-reminder-row")];
    expect(rows).toHaveLength(2);

    for (const row of rows)
      expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("opens a reminder to its whole text and how often it repeats, one row high while folded", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await createAsync();
    await Wait.until(() => expect(texts(".reminder-title")).toHaveLength(2));
    [...element().querySelectorAll(".reminder")].forEach(t => AppearanceFixture.expectPixels(t.getBoundingClientRect().height, 26));

    button(".reminder-toggle").click();
    await settle();
    const bodies = [...element().querySelectorAll<HTMLElement>(".reminder-body")];
    expect([button(".reminder-toggle").getAttribute("aria-expanded"), bodies.map(t => t.hidden), texts(".reminder-text")[0], texts(".reminder-repeat")])
      .toEqual(["true", [false, true], "Look at the checks again.\nTell me when they pass.", ["Repeats every 30 minutes"]]);

    button(".reminder-toggle").click();
    await settle();
    expect(bodies.map(t => t.hidden)).toEqual([true, true]);
  });

  it("cancels a reminder at once, moves the focus to the next one and says there's nothing once none waits", async () => {
    await createAsync();
    await Wait.until(() => expect(texts(".reminder-title")).toHaveLength(2));
    const cancel = button(".reminder-cancel");
    expect(cancel.getAttribute("aria-label")).toBe("Cancel: Look at the checks again.\nTell me when they pass.");

    cancel.focus();
    cancel.click();
    await Wait.until(() => expect(texts(".reminder-title")).toEqual(["Check the new version"]));
    await settle();
    expect([document.activeElement === button(".reminder-toggle"), context.count(MethodName.ReminderCancel), document.querySelector("nol-dialog")])
      .toEqual([true, 1, null]);

    context.emit(EventName.RemindersChanged, new ChatRemindersPayload(chatId, []).toJson());
    await Wait.until(() => expect(texts(".tasks-empty")).toEqual(["No background tasks in this chat."]));
    expect(clock.running).toBe(0);
  });

  it("keeps its rows in place while the pointer is over the panel, so pressing a cross twice cancels one reminder", async () => {
    await createAsync();
    await Wait.until(() => expect(texts(".reminder-title")).toHaveLength(2));
    const names = texts(".reminder-title");
    const count = (): string[] => texts(".tasks-reminders .tasks-count");
    element().dispatchEvent(new PointerEvent("pointerenter"));

    button(".reminder-cancel").click();
    await Wait.until(() => expect(count()).toEqual(["1"]));
    await settle();
    button(".reminder-cancel").click();
    await settle();
    expect([texts(".reminder-title"), crosses(), context.count(MethodName.ReminderCancel)]).toEqual([names, [true, false], 1]);

    context.emit(EventName.RemindersChanged, new ChatRemindersPayload(chatId, [reminder("r3", "Look at the logs", 5), ...reminders.slice(1)]).toJson());
    await Wait.until(() => expect(texts(".reminder-title")).toEqual([...names, "Look at the logs"]));
    context.emit(EventName.RemindersChanged, new ChatRemindersPayload(chatId, []).toJson());
    await Wait.until(() => expect([crosses(), texts(".tasks-empty")]).toEqual([[true, true, true], []]));

    element().dispatchEvent(new PointerEvent("pointerleave"));
    await Wait.until(() => expect([texts(".reminder-title"), texts(".tasks-empty")]).toEqual([[], ["No background tasks in this chat."]]));
  });

  it("keeps the focus on a pressed cross until its row goes, also when the pointer rests over the panel or the answer takes a while", async () => {
    const answer = new DeferredResponse();
    context.answer(MethodName.ReminderCancel, () => answer.promise);
    await createAsync();
    await Wait.until(() => expect(texts(".reminder-title")).toHaveLength(2));
    const cancel = button(".reminder-cancel");
    element().dispatchEvent(new PointerEvent("pointerenter"));

    cancel.focus();
    cancel.click();
    await settle();
    expect([crosses(), document.activeElement === cancel]).toEqual([[true, false], true]);
    answer.resolve(new ChatRemindersPayload(chatId, reminders.slice(1)).toJson());
    await Wait.until(() => expect(texts(".tasks-reminders .tasks-count")).toEqual(["1"]));
    await settle();
    expect([crosses(), document.activeElement === cancel]).toEqual([[true, false], true]);

    element().dispatchEvent(new PointerEvent("pointerleave"));
    await Wait.until(() => expect(texts(".reminder-title")).toEqual(["Check the new version"]));
    await settle();
    expect(document.activeElement).toBe(button(".reminder-toggle"));
  });

  it("moves the focus to the next reminder once a late answer takes the cancelled one away", async () => {
    const answer = new DeferredResponse();
    context.answer(MethodName.ReminderCancel, () => answer.promise);
    await createAsync();
    await Wait.until(() => expect(texts(".reminder-title")).toHaveLength(2));

    button(".reminder-cancel").focus();
    button(".reminder-cancel").click();
    await settle();
    answer.resolve(new ChatRemindersPayload(chatId, reminders.slice(1)).toJson());

    await Wait.until(() => expect(texts(".reminder-title")).toEqual(["Check the new version"]));
    await settle();
    expect(document.activeElement).toBe(button(".reminder-toggle"));
  });

  it("keeps a reminder it couldn't cancel and says why under it", async () => {
    context.fail(MethodName.ReminderCancel, "The disk is full.");
    await createAsync();
    await Wait.until(() => expect(texts(".reminder-title")).toHaveLength(2));

    button(".reminder-cancel").click();

    await Wait.until(() => expect(texts(".reminder-error")).toEqual(["The disk is full."]));
    expect([texts(".reminder-title"), crosses()]).toEqual([["Look at the checks again.\nTell me when they pass.", "Check the new version"], [false, false]]);
  });

  it("names a teammate's reminder by its name and leaves out one whose teammate is gone", async () => {
    const teammate = new Teammate("a1", "Reviewer", null, "a1", Harness.Provider, null, null, "t", "t");
    context.answer(MethodName.TeammateList, () => [teammate.toJson()]);
    reminders = [reminder("r1", "Look again", 30, null, "a1"), reminder("r2", "Gone", 40, null, "a2")];
    await createAsync();

    await Wait.until(() => expect(texts(".reminder-due")).toEqual(["Reviewer · 8:30 AM"]));
    expect(texts(".tasks-reminders .tasks-count")).toEqual(["1"]);
  });

  it("says why the reminders couldn't be read, and reads them on Retry without reading the tasks again", async () => {
    context.fail(MethodName.ReminderList, "The disk is full.");
    await createAsync();
    await Wait.until(() => expect(texts(".tasks-error")).toEqual(["The disk is full."]));
    const reads = context.count(MethodName.BackgroundTaskList);

    context.answer(MethodName.ReminderList, () => new ChatRemindersPayload(chatId, reminders).toJson());
    button(".tasks-failure button").click();

    await Wait.until(() => expect(texts(".reminder-title")).toHaveLength(2));
    expect([texts(".tasks-error"), context.count(MethodName.BackgroundTaskList)]).toEqual([[], reads]);
  });
});
