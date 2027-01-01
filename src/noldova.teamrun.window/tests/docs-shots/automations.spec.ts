/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Automation,
  AutomationEventKind,
  AutomationRepeat,
  AutomationRule,
  AutomationRun,
  AutomationRunState,
  AutomationsPayload,
  AutomationTime,
  AutomationWatch,
  Harness,
  MethodName,
  Project,
  ProviderMode,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { AutomationsViewComponent } from "../../src/app/components/automations-view/automations-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the automations page's docs shots", () => {
  const now = new Date(2026, 6, 7, 11, 24).getTime();
  const at = (day: number, hour: number, minute: number): string => new Date(2026, 6, day, hour, minute).toISOString();
  const weekdays = new AutomationTime(AutomationRepeat.Weekdays, "09:00", null, [1, 2, 3, 4, 5], null);
  const mondays = new AutomationTime(AutomationRepeat.Weekdays, "14:00", null, [1], null);
  const opened = new AutomationWatch(AutomationEventKind.PullRequestOpened, "sample/trail-notes", false);
  const morning = "Morning summary";
  const packages = "Update the packages";
  const answer = "First look at a new pull request";
  const work = "Tell me what changed in the project since yesterday, and what still waits for me.";
  const ruleOf = (name: string, teammateId: string, time: AutomationTime | null, watch: AutomationWatch | null): AutomationRule =>
    new AutomationRule(name, teammateId, null, null, work, null, time, watch);
  const doneOf = (id: string, automationId: string, name: string, startedAt: string, seconds: number, reason: string | null = null): AutomationRun =>
    new AutomationRun(id, automationId, name, AutomationRunState.Done, startedAt, startedAt, new Date(Date.parse(startedAt) + seconds * 1000).toISOString(), reason, SampleData.conversation.id, null);
  const shown = new AutomationsPayload([
    new Automation("morning", ruleOf(morning, "builder", weekdays, null), true, at(8, 9, 0), null, null),
    new Automation("packages", ruleOf(packages, "builder", mondays, null), true, at(13, 14, 0), null, null),
    new Automation("answer", ruleOf(answer, "reviewer", null, opened), true, null, null, null)
  ], [
    doneOf("r1", "answer", answer, at(7, 10, 41), 96, "after pull request 12 opened"),
    doneOf("r2", "morning", morning, at(7, 9, 0), 42),
    doneOf("r3", "packages", packages, at(6, 14, 0), 187)
  ], false);
  const teammateOf = (id: string, name: string): Teammate =>
    new Teammate(id, name, null, SampleData.provider.id, Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<AutomationsViewComponent>;

  const view = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const dialog = (): HTMLElement => Required.of(document.querySelector<HTMLElement>("nol-teamrun-automation-dialog nol-dialog"));
  const taskField = (): HTMLTextAreaElement => Required.of(dialog().querySelector<HTMLTextAreaElement>(".nol-teamrun-automation-text"));
  const nameField = (): HTMLInputElement => Required.of(dialog().querySelector<HTMLInputElement>(".nol-teamrun-automation-name"));

  beforeEach(async () => {
    vi.setSystemTime(now);
    context = SampleData.createContext()
      .answer(MethodName.AutomationList, () => shown.toJson())
      .answer(MethodName.ProjectList, () => [SampleData.listed(new Project("p1", "trail-notes", "/trail-notes", SampleData.timestamp))])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([], true, false, null, false,
        [new ProviderMode("read", "Read only", null, false, true), new ProviderMode("ask", "Ask for approval", null, false, false, false, true)], "ask"));
    new TeammateFixture(context).teammates = [teammateOf("builder", "Builder"), teammateOf("reviewer", "Reviewer")];
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: ClockService, useValue: new FakeClock(now) }] });
    fixture = TestBed.createComponent(AutomationsViewComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(view().querySelectorAll(".nol-teamrun-item, .nol-teamrun-automation-run")).toHaveLength(6));
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    vi.useRealTimers();
  });

  it("shows two automations at a set time, one on GitHub and their newest runs, in light and dark", async () => {
    await Wait.until(() => expect(view().innerText).toContain("Reviewer"));

    await DocsShot.takeAsync("automations", view());
  });

  it("shows the form of a new automation with what to do, its name, its time and its teammate, in light and dark", async () => {
    Required.of(view().querySelector<HTMLButtonElement>(".nol-teamrun-add")).click();
    await userEvent.fill(await Wait.until(taskField), work);
    await userEvent.fill(nameField(), morning);
    await Wait.until(() => expect(dialog().querySelector(".nol-teamrun-automation-mode")?.textContent).toContain("Ask for approval"));

    await DocsShot.takeAsync("automations-form", dialog(), false, async () => {
      expect([taskField().value, nameField().value]).toEqual([work, morning]);
    });
  });
});
