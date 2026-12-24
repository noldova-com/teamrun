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
import { BackgroundTask, BackgroundTaskStatus, MethodName } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { BackgroundTasksViewComponent } from "../../src/app/components/background-tasks-view/background-tasks-view.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";

describe("the settings page's folded failed background task docs shot", () => {
  const now = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(now + seconds * 1000).toISOString();
  const task = (id: string, command: string, status: BackgroundTaskStatus, exitCode: number | null, started: number, ended: number | null,
    output: string): BackgroundTask =>
    new BackgroundTask(id, SampleData.conversation.id, "r1", "codex", command, status, exitCode, at(started), Object.isNull(ended) ? null : at(ended), output);
  const tasks = [task("t1", "npm run build", BackgroundTaskStatus.Completed, 0, -90, -60, "Built in 28 s\n"),
    task("t2", "npm test", BackgroundTaskStatus.Failed, 1, -50, -20, "12 passing\n2 failing\n"),
    task("t3", "npm run dev", BackgroundTaskStatus.Running, null, -10, null, "Listening on http://localhost:5173\n")];
  let context: FakeWindowPartContext;
  let details: FakeWindowPartContext;
  let fixture: ComponentFixture<BackgroundTasksViewComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const row = (command: string): HTMLElement | undefined =>
    [...element().querySelectorAll<HTMLElement>(".task")].find(t => t.querySelector(".nol-tool-call-title")?.textContent?.trim() === command);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    details = SampleData.createContext();
    details.changeSetting(Resources.openFailedStepsSetting, false);
    ChatDetails.register(details);
    context = SampleData.createContext().answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks))
      .answer(MethodName.BackgroundTaskRead, () => null);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }] });
    fixture = TestBed.createComponent(BackgroundTasksViewComponent);
    element().style.width = "478px";
    element().style.zoom = "2";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    ChatDetails.release(details);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    vi.useRealTimers();
  });

  it("shows npm test failed and folded, with its sign on its line, between a running and a finished task, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(element().querySelector(".tasks-finished .tasks-toggle")).not.toBeNull());
    Required.of(element().querySelector<HTMLButtonElement>(".tasks-finished .tasks-toggle")).click();
    await Wait.until(() => expect(row("npm test")?.querySelector(".nol-tool-call-hidden-text")?.textContent).toContain("Failed"));
    expect(row("npm test")?.querySelector(".nol-tool-call-quiet-toggle")?.getAttribute("aria-expanded")).toBe("false");
    await Wait.until(() => expect(row("npm run dev")).toBeDefined());
    await DocsShot.takeAsync("settings-failed-task", element());
  });
});
