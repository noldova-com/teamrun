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
import { BackgroundTask, BackgroundTaskStatus, ChatReminder, ChatRemindersPayload, EventName, MethodName } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { BackgroundTasksViewComponent } from "../../../../src/app/components/background-tasks-view/background-tasks-view.component";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ReminderStoreService } from "../../../../src/app/services/reminder-store.service";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TaskGroupStorage } from "../../../fixtures/task-group-storage.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("BackgroundTasksViewComponent's groups", () => {
  const chatId = SampleData.conversation.id;
  const now = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(now + seconds * 1000).toISOString();
  const task = (id: string, command: string, status: BackgroundTaskStatus, ended: number | null): BackgroundTask =>
    new BackgroundTask(id, chatId, id, "claude", command, status, status === BackgroundTaskStatus.Failed ? 1 : null, at(id === "t2" ? -50 : -60), Object.isNull(ended) ? null : at(ended), "");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<BackgroundTasksViewComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const texts = (selector: string): string[] => [...element().querySelectorAll(selector)].map(t => t.textContent?.trim() ?? "");
  const headings = (): HTMLButtonElement[] => [...element().querySelectorAll<HTMLButtonElement>(".tasks-toggle")];
  const heading = (group: string): HTMLButtonElement => Required.of(element().querySelector<HTMLButtonElement>(`.tasks-${group} .tasks-toggle`));
  const open = (): (string | null)[] => headings().map(t => t.getAttribute("aria-expanded"));
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const pressAsync = async (group: string): Promise<void> => {
    heading(group).click();
    await settle();
  };
  const endAsync = async (id: string, command: string, status: BackgroundTaskStatus): Promise<void> => {
    context.emit(EventName.BackgroundTaskUpdated, task(id, command, status, id === "t2" ? 2 : 1).toJson());
    await settle();
  };
  const createAsync = async (): Promise<void> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }] });
    fixture = TestBed.createComponent(BackgroundTasksViewComponent);
    const store = ChatStoreService.of(context);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(chatId);
    await Wait.until(() => expect(texts(".tasks-title")).toEqual(["Running", "Reminders", "Finished"]));
    await settle();
  };

  beforeEach(() => {
    context = SampleData.createContext()
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task("t1", "npm run dev", BackgroundTaskStatus.Running, null),
        task("t2", "npm test", BackgroundTaskStatus.Running, null), task("t3", "make", BackgroundTaskStatus.Completed, -10)]))
      .answer(MethodName.ReminderList, () => new ChatRemindersPayload(chatId,
        [new ChatReminder("r1", chatId, null, "claude", "Look again", at(3600), "0 9 24 12 *", false)]).toJson());
  });

  afterEach(() => {
    ChatStoreService.release(context);
    BackgroundTaskStoreService.release(context);
    ReminderStoreService.release(context);
    AppearanceFixture.reset();
    TaskGroupStorage.clear();
  });

  it("folds each group from its own heading, by pointer and keyboard, down to the three counts, and keeps Running and Reminders folded in the next panel", async () => {
    await createAsync();
    expect([open(), texts(".nol-tool-call-title"), texts(".reminder-title")]).toEqual([["true", "true", "false"], ["npm run dev", "npm test"], ["Look again"]]);

    await userEvent.click(heading("running"));
    heading("reminders").focus();
    await userEvent.keyboard("{Enter}");
    await settle();
    expect([open(), texts(".tasks-count"), element().querySelectorAll("[data-nol-teamrun-task]").length]).toEqual([["false", "false", "false"], ["2", "1", "1"], 0]);
    expect(document.activeElement).toBe(heading("reminders"));
    AccessibilityFixture.expectNamed(element());

    fixture.destroy();
    TestBed.resetTestingModule();
    await createAsync();
    expect(open()).toEqual(["false", "false", "false"]);
    await pressAsync("running");
    await pressAsync("reminders");
    expect([open(), texts(".nol-tool-call-title"), texts(".reminder-title")]).toEqual([["true", "true", "false"], ["npm run dev", "npm test"], ["Look again"]]);
  });

  it("gives the three headings one height and one gap, folded and open", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await createAsync();
    await pressAsync("running");
    await pressAsync("reminders");
    const headers = [...element().querySelectorAll(".tasks-header")].map(t => t.getBoundingClientRect());
    const [first, second, third] = [Required.of(headers[0]), Required.of(headers[1]), Required.of(headers[2])];

    AppearanceFixture.expectPixels(second.height, first.height);
    AppearanceFixture.expectPixels(third.height, first.height);
    AppearanceFixture.expectPixels(second.top - first.top, third.top - second.top);
  });

  it("shows on the folded Finished that a task failed, though Running was folded and the pointer was over the panel, until Finished opens", async () => {
    await createAsync();
    await pressAsync("running");
    element().dispatchEvent(new PointerEvent("pointerenter"));
    await endAsync("t1", "npm run dev", BackgroundTaskStatus.Stopped);
    expect([texts(".tasks-count"), texts(".tasks-failed")]).toEqual([["1", "1", "2"], []]);

    await endAsync("t2", "npm test", BackgroundTaskStatus.Failed);
    expect([texts(".tasks-title"), texts(".tasks-count"), texts(".tasks-finished .tasks-failed")]).toEqual([["Reminders", "Finished"], ["1", "3"], ["error"]]);
    expect(element().querySelector(".tasks-failed")?.getAttribute("aria-label")).toBe("A task failed");

    await pressAsync("finished");
    expect([texts(".tasks-failed"), texts(".nol-tool-call-title")]).toEqual([[], ["npm test", "npm run dev", "make"]]);
  });

  it("lets go of an ended task it held under the pointer once Running is folded", async () => {
    await createAsync();
    element().dispatchEvent(new PointerEvent("pointerenter"));
    await endAsync("t2", "npm test", BackgroundTaskStatus.Completed);
    expect(texts(".tasks-running .nol-tool-call-title")).toEqual(["npm run dev", "npm test"]);

    await pressAsync("running");
    await pressAsync("running");
    expect(texts(".tasks-running .nol-tool-call-title")).toEqual(["npm run dev"]);
  });

  it("opens Running, marks the task and puts the focus on it when a reply's count is pressed while Running is folded", async () => {
    await createAsync();
    await pressAsync("running");

    BackgroundTaskStoreService.of(context).askFor(chatId, ["t2"]);
    await settle();

    expect([open(), texts(".task-marked .nol-tool-call-title")]).toEqual([["true", "true", "false"], ["npm test"]]);
    expect(element().querySelector(".task-marked")?.contains(document.activeElement)).toBe(true);
  });
});
