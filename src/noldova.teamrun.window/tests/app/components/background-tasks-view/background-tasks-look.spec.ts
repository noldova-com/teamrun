/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type Type } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import { WindowPartTokens } from "@noldova/desktop.window";
import { BackgroundTask, BackgroundTaskStatus, ChatReminder, ChatRemindersPayload, Harness, MethodName, OrganizationParent, Teammate, TeammatePlacement } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { BackgroundTasksViewComponent } from "../../../../src/app/components/background-tasks-view/background-tasks-view.component";
import { ProjectsViewComponent } from "../../../../src/app/components/projects-view/projects-view.component";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ReminderStoreService } from "../../../../src/app/services/reminder-store.service";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TaskGroupStorage } from "../../../fixtures/task-group-storage.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("BackgroundTasksViewComponent's rows beside the Explorer's teammates", () => {
  const chatId = SampleData.conversation.id;
  const now = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(now + seconds * 1000).toISOString();
  const task = (id: string, command: string, status: BackgroundTaskStatus, ended: number | null): BackgroundTask =>
    new BackgroundTask(id, chatId, id, "claude", command, status, null, at(-60), Object.isNull(ended) ? null : at(ended), "");
  const titles = [".tasks-running .nol-tool-call-title", ".tasks-reminders .reminder-title", ".tasks-finished .nol-tool-call-title"];
  const toggles = [".tasks-running .nol-tool-call-quiet-toggle", ".tasks-reminders .reminder-toggle", ".tasks-finished .nol-tool-call-quiet-toggle"];
  let context: FakeWindowPartContext;
  let explorer: HTMLElement;
  let panel: HTMLElement;

  const show = (component: Type<unknown>): HTMLElement => {
    const fixture = TestBed.createComponent(component);
    fixture.autoDetectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const part = (root: HTMLElement, selector: string): HTMLElement => Required.of(root.querySelector<HTMLElement>(selector));
  const lookOf = (element: HTMLElement): string => {
    const { color, fontWeight } = getComputedStyle(element);
    return `${color} ${fontWeight}`;
  };
  const name = (): HTMLElement => part(explorer, ".nol-teamrun-teammate-name");
  const looks = (): string[] => titles.map(t => lookOf(part(panel, t)));
  const same = (look: string): string[] => titles.map(() => look);

  beforeEach(async () => {
    const teammate = new Teammate("a1", "Builder", null, "a1", Harness.Provider, null, null, "t", "t");
    const placement = new TeammatePlacement(teammate.id, OrganizationParent.person, 0);
    const running = task("t1", "npm run dev", BackgroundTaskStatus.Running, null);
    const finished = task("t2", "make", BackgroundTaskStatus.Completed, -10);
    const reminder = new ChatReminder("r1", chatId, null, "claude", "Look again", at(3600), "0 9 24 12 *", false);
    context = SampleData.createContext()
      .answer(MethodName.TeammateList, () => [teammate.toJson()])
      .answer(MethodName.OrganizationList, () => [SampleData.organizationOf([], [placement]).toJson()])
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([running, finished]))
      .answer(MethodName.ReminderList, () => new ChatRemindersPayload(chatId, [reminder]).toJson());
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }]
    });
    explorer = show(ProjectsViewComponent);
    panel = show(BackgroundTasksViewComponent);
    document.body.append(explorer);
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(chatId);
    await Wait.until(() => expect(panel.querySelectorAll(".tasks-toggle")).toHaveLength(3));
    part(panel, ".tasks-finished .tasks-toggle").click();
    await Wait.until(() => expect(titles.map(t => panel.querySelectorAll(t).length)).toEqual([1, 1, 1]));
    await Wait.until(() => expect(explorer.querySelectorAll(".nol-teamrun-teammate-name")).toHaveLength(1));
  });

  afterEach(async () => {
    explorer.remove();
    await userEvent.unhover(document.body);
    await EmulatedMediaFixture.resetAsync();
    ChatStoreService.release(context);
    BackgroundTaskStoreService.release(context);
    ReminderStoreService.release(context);
    AppearanceFixture.reset();
    TaskGroupStorage.clear();
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("gives every title the look of a teammate's name, at rest, focused and pointed at, in %s", async mode => {
    AppearanceFixture.apply(DefaultTheme.theme, mode);
    const rest = lookOf(name());
    expect(looks()).toEqual(same(rest));
    const muted = TokenColor.read("--nol-text-muted", panel);
    expect(getComputedStyle(name()).color).toBe(muted);
    for (const surface of ["panel", "hover"])
      expect(AppearanceFixture.contrast(muted, AppearanceFixture.readColor(DefaultTheme.theme, mode, surface)), surface).toBeGreaterThanOrEqual(4.5);

    part(explorer, ".nol-teamrun-teammate-row").focus();
    expect(lookOf(name())).toBe(rest);
    for (const toggle of toggles) {
      part(panel, toggle).focus();
      expect(looks()).toEqual(same(rest));
    }

    await userEvent.hover(name());
    const pointed = lookOf(name());
    expect(pointed).not.toBe(rest);
    for (const [index, toggle] of toggles.entries()) {
      await userEvent.hover(part(panel, toggle));
      expect(looks()).toEqual(titles.map((_, i) => i === index ? pointed : rest));
    }
  });

  it("keeps the titles of open rows in the text color, and the groups' names and the times as they were", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    for (const toggle of toggles)
      part(panel, toggle).click();
    await Wait.until(() => expect(toggles.map(t => part(panel, t).getAttribute("aria-expanded"))).toEqual(["true", "true", "true"]));

    const [text, muted, strong] = ["--nol-text", "--nol-text-muted", "--nol-text-strong"].map(t => TokenColor.read(t, panel));
    expect(titles.map(t => getComputedStyle(part(panel, t)).color)).toEqual([text, text, text]);
    expect([".tasks-title", ".nol-tool-call-quiet-time", ".reminder-due"].map(t => getComputedStyle(part(panel, t)).color)).toEqual([strong, muted, muted]);
  });

  it("stays readable in a contrast theme", async () => {
    await EmulatedMediaFixture.emulateAsync("forced-colors", "active");
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    panel.style.backgroundColor = "Canvas";
    const canvas = getComputedStyle(panel).backgroundColor;

    expect(matchMedia("(forced-colors: active)").matches).toBe(true);
    for (const element of [name(), ...titles.map(t => part(panel, t))])
      expect(AppearanceFixture.contrast(getComputedStyle(element).color, canvas)).toBeGreaterThanOrEqual(7);
  });
});
