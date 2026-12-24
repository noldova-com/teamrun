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
import { BackgroundTask, BackgroundTaskStatus, ChatReminder, ChatRemindersPayload, Harness, MethodName, Teammate } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { BackgroundTasksViewComponent } from "../../src/app/components/background-tasks-view/background-tasks-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ReminderStoreService } from "../../src/app/services/reminder-store.service";

describe("the approving page's Background tasks docs shot", () => {
  const now = Date.parse(SampleData.timestamp);
  const tasksAt = (at: number): readonly BackgroundTask[] => [
    new BackgroundTask("t1", SampleData.conversation.id, "r1", "codex", "npm run build", BackgroundTaskStatus.Completed, 0,
      new Date(at - 90_000).toISOString(), new Date(at - 60_000).toISOString(), "Built in 28 s\n"),
    new BackgroundTask("t2", SampleData.conversation.id, "r1", "claude", "npm run test:e2e -- --project=chromium --reporter=line",
      BackgroundTaskStatus.Running, null, new Date(at - 40_000).toISOString(), null, "", null, false, "Run the browser tests"),
    new BackgroundTask("t3", SampleData.conversation.id, "r1", "codex", "npm run dev", BackgroundTaskStatus.Running, null,
      new Date(at - 10_000).toISOString(), null, "Listening on http://localhost:5173\n")];
  let shownTasks: readonly BackgroundTask[];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<BackgroundTasksViewComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    shownTasks = tasksAt(now);
    context = SampleData.createContext().answer(MethodName.BackgroundTaskList, () => SampleData.tasks(shownTasks));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }] });
    fixture = TestBed.createComponent(BackgroundTasksViewComponent);
    host = fixture.nativeElement;
    host.style.width = "478px";
    host.style.zoom = "2";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    ChatStoreService.release(context);
    ReminderStoreService.release(context);
    AppearanceFixture.reset();
    vi.useRealTimers();
  });

  it("shows what a finished command left running, with its output and Stop, above the command under Finished, in light and dark", async () => {
    const start = new Date(now - 40_000).toISOString();
    shownTasks = [
      new BackgroundTask("t1", SampleData.conversation.id, "r1", "local", "npm run dev &", BackgroundTaskStatus.Completed, 0, start,
        new Date(now - 38_000).toISOString(), "Starting the server\n"),
      new BackgroundTask("t2", SampleData.conversation.id, "r1", "local", "npm run dev &", BackgroundTaskStatus.Running, null, start, null,
        "Listening on http://localhost:5173\n", null, false, null, null, true)];
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(host.querySelectorAll(".tasks-running .nol-tool-call-title")).toHaveLength(1));
    Required.of(host.querySelector<HTMLButtonElement>(".tasks-running .nol-tool-call-quiet-toggle")).click();
    Required.of(host.querySelector<HTMLButtonElement>(".tasks-finished .tasks-toggle")).click();
    await Wait.until(() => expect(host.querySelectorAll(".nol-tool-call-title")).toHaveLength(2));
    await Wait.until(() => expect(host.textContent).toContain("Listening on http://localhost:5173"));
    expect(host.querySelectorAll(".nol-tool-call-cancel")).toHaveLength(1);
    await DocsShot.takeAsync("approving-left-program", host);
  });

  it("shows the reminders that wait between the running and the finished tasks, one of them open, in light and dark", async () => {
    const due = (days: number, hour: number, minute: number): string => new Date(2026, 6, 7 + days, hour, minute).toISOString();
    const morning = new Date(2026, 6, 7, 8, 5).getTime();
    vi.setSystemTime(morning);
    shownTasks = tasksAt(morning);
    const teammates = [new Teammate("a1", "Reviewer", null, "a1", Harness.Provider, null, null, "t", "t"), new Teammate("a2", "Developer", null, "a1", Harness.Provider, null, null, "t", "t")];
    context.answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()));
    context.answer(MethodName.ReminderList, () => new ChatRemindersPayload(SampleData.conversation.id, [
      new ChatReminder("r1", SampleData.conversation.id, "a1", "claude",
        "Look at the checks of the pull request again and tell me when they pass or fail. If one fails, read its log first and say in one line what broke.",
        due(0, 8, 30), "*/30 * * * *", true),
      new ChatReminder("r2", SampleData.conversation.id, "a2", "claude", "Check that the new version is out", due(1, 9, 15), "15 9 8 7 *", false),
      new ChatReminder("r3", SampleData.conversation.id, "a2", "claude", "Write the summary of the week", due(3, 17, 0), "0 17 10 7 *", false)]).toJson());
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(host.querySelectorAll(".reminder-title")).toHaveLength(3));
    await Wait.until(() => expect(host.querySelectorAll(".tasks-running .nol-tool-call-title")).toHaveLength(2));
    Required.of(host.querySelector<HTMLButtonElement>(".reminder-toggle")).click();
    await Wait.until(() => expect(host.textContent).toContain("Repeats every 30 minutes"));
    await DocsShot.takeAsync("approving-reminders", host);
  });

  it("shows a running task named by what it's for beside one named by its command, above a finished one, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect([...host.querySelectorAll(".nol-tool-call-title")].map(t => t.textContent?.trim()))
      .toEqual(["Run the browser tests", "npm run dev"]));
    Required.of(host.querySelector<HTMLButtonElement>(".tasks-finished .tasks-toggle")).click();
    await Wait.until(() => expect([...host.querySelectorAll(".nol-tool-call-title")].map(t => t.textContent?.trim()))
      .toEqual(["Run the browser tests", "npm run dev", "npm run build"]));
    await DocsShot.takeAsync("approving-background-tasks", host);
  });
});
