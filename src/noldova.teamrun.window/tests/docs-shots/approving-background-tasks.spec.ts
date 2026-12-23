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
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { BackgroundTasksViewComponent } from "../../src/app/components/background-tasks-view/background-tasks-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";

describe("the approving page's Background tasks docs shot", () => {
  const now = Date.parse(SampleData.timestamp);
  const tasks = [
    new BackgroundTask("t1", SampleData.conversation.id, "r1", "codex", "npm run build", BackgroundTaskStatus.Completed, 0,
      new Date(now - 90_000).toISOString(), new Date(now - 60_000).toISOString(), "Built in 28 s\n"),
    new BackgroundTask("t2", SampleData.conversation.id, "r1", "claude", "npm run test:e2e -- --project=chromium --reporter=line",
      BackgroundTaskStatus.Running, null, new Date(now - 40_000).toISOString(), null, "", null, false, "Run the browser tests"),
    new BackgroundTask("t3", SampleData.conversation.id, "r1", "codex", "npm run dev", BackgroundTaskStatus.Running, null,
      new Date(now - 10_000).toISOString(), null, "Listening on http://localhost:5173\n")];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<BackgroundTasksViewComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    context = SampleData.createContext().answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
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
    AppearanceFixture.reset();
    vi.useRealTimers();
  });

  it("shows a running task named by what it's for beside one named by its command, above a finished one, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect([...host.querySelectorAll(".nol-tool-call-title")].map(t => t.textContent?.trim()))
      .toEqual(["Run the browser tests", "npm run dev"]));
    host.querySelector<HTMLButtonElement>(".tasks-toggle")!.click();
    await Wait.until(() => expect([...host.querySelectorAll(".nol-tool-call-title")].map(t => t.textContent?.trim()))
      .toEqual(["Run the browser tests", "npm run dev", "npm run build"]));
    await DocsShot.takeAsync("approving-background-tasks", host);
  });
});
