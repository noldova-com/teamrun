/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Automation,
  AutomationEventKind,
  AutomationHoldParams,
  AutomationIdParams,
  AutomationRepeat,
  AutomationRule,
  AutomationRun,
  AutomationRunState,
  AutomationsPayload,
  AutomationSwitchParams,
  AutomationTime,
  AutomationWatch,
  EventName,
  Harness,
  MethodName,
  Resources as ProtocolResources,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { AutomationsViewComponent } from "../../../../src/app/components/automations-view/automations-view.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RanCommand } from "../../../fixtures/ran-command.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("AutomationsViewComponent", () => {
  const now = new Date(2026, 11, 28, 18, 24).getTime();
  const at = new Date(now).toISOString();
  const yesterday = new Date(2026, 11, 27, 18, 24).toISOString();
  const next = "2026-12-29T17:00:00.000Z";
  const weekdays = new AutomationTime(AutomationRepeat.Weekdays, "09:00", null, [1, 2, 3, 4, 6], null);
  const issues = new AutomationWatch(AutomationEventKind.PullRequestOpened, "a-long-organization-name/a-long-repository-name", false);
  const ruleOf = (name: string, time: AutomationTime | null, watch: AutomationWatch | null, teammateId: string = "carol"): AutomationRule =>
    new AutomationRule(name, teammateId, null, null, "Read what changed.", null, time, watch);
  const runOf = (id: string, state: AutomationRunState, startedAt: string | null, reason: string | null, chatId: string | null = "c1"): AutomationRun =>
    new AutomationRun(id, id, `The run of ${id}`, state, startedAt ?? at, startedAt, state === AutomationRunState.Done ? startedAt : null, reason, chatId, null);
  const shown = new AutomationsPayload([
    new Automation("timed", ruleOf("Morning summary", weekdays, null), true, next, null, null),
    new Automation("watched", ruleOf("First answer to every new pull request of the whole team", null, issues), true, null, null,
      ProtocolResources.automationGitHubSignedOut),
    new Automation("off", ruleOf("Off", weekdays, null), false, null, null, "It failed three times in a row, so it was turned off.")
  ], [
    runOf("timed", AutomationRunState.WaitsForPerson, at, "started by you"),
    runOf("watched", AutomationRunState.Done, yesterday, "started late, since TeamRun was closed, the computer slept or another run went first")
  ], false);

  let clock: FakeClock;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<AutomationsViewComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const all = (selector: string, root: ParentNode = element()): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(selector)];
  const settleAsync = async (): Promise<void> => {
    for (let frame = 0; frame < 3; frame++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      await fixture.whenStable();
    }
  };
  const widenAsync = async (width: number): Promise<void> => {
    element().style.width = `${width}px`;
    await settleAsync();
  };
  const menuItem = async (index: number, name: string): Promise<HTMLElement> => {
    all(".nol-teamrun-row-menu")[index]?.click();
    return await Wait.until(() => Required.of(document.querySelector<HTMLElement>(name)));
  };
  const lastLine = (selector: string): string[] => all(selector).map(t => t.innerText.replaceAll("\u202f", " ").trim());
  const show = async (payload: AutomationsPayload): Promise<void> => {
    context.emit(EventName.AutomationsChanged, payload.toJson());
    await settleAsync();
  };
  beforeEach(async () => {
    vi.setSystemTime(now);
    clock = new FakeClock(now);
    context = SampleData.createContext().answer(MethodName.AutomationList, () => shown.toJson());
    for (const method of [MethodName.AutomationRemove, MethodName.AutomationSwitch, MethodName.AutomationRunNow, MethodName.AutomationStop, MethodName.AutomationHold])
      context.answer(method, () => shown.toJson());
    new TeammateFixture(context).teammates.push(new Teammate("carol", "Carolina of the night shift", null, SampleData.provider.id, Harness.Provider, null, null, "t", "t"));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(AutomationsViewComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(all(".nol-teamrun-item, .nol-teamrun-automation-run")).toHaveLength(5));
  });

  afterEach(() => {
    ChatStoreService.release(context);
    vi.useRealTimers();
  });

  it("cuts nothing, scrolls nothing sideways and keeps every row's parts apart at any width", async () => {
    const faults: string[] = [];
    for (const width of [320, 400, 478, 575, 576, 640, 767, 768, 800, 1000, 1400, 1700]) {
      await widenAsync(width);
      const end = element().getBoundingClientRect().left + element().clientWidth;
      if (element().scrollWidth > element().clientWidth)
        faults.push(`${width}: the page is ${element().scrollWidth - element().clientWidth} px too wide`);
      for (const part of all(".nol-teamrun-item *, .nol-teamrun-automation-run *").filter(t => t.getBoundingClientRect().right > end + 0.5))
        faults.push(`${width}: ${part.className} ends ${part.getBoundingClientRect().right - end} px outside`);
      for (const row of all(".nol-teamrun-item")) {
        const parts = [...row.children].map(t => t.getBoundingClientRect()).filter(t => t.width > 0);
        faults.push(...parts.slice(1).flatMap((t, index) => t.left < (parts[index]?.right ?? 0) - 0.5 ? [`${width}: part ${index + 1} of ${row.innerText.slice(0, 20)} is covered`] : []));
      }
      for (const [row, next] of all(".nol-teamrun-item").map(t => [t, t.nextElementSibling] as const)) {
        if (row.getBoundingClientRect().bottom > (next?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY) + 0.5)
          faults.push(`${width}: ${row.innerText.slice(0, 20)} covers the row below it`);
        if ((row.querySelector<HTMLElement>(".details")?.getBoundingClientRect().height ?? 0) > 20)
          faults.push(`${width}: the second line of ${row.innerText.slice(0, 20)} wraps`);
      }
      for (const run of all(".run").filter(t => t.getBoundingClientRect().height > 30))
        faults.push(`${width}: a run takes ${run.getBoundingClientRect().height} px`);
    }

    expect(faults).toEqual([]);
  });

  it("groups the automations by what starts them, with one sign-in above those on GitHub, and leaves out an empty group", async () => {
    const groupsOf = (): string[] => all(".list > .group").map(t => t.innerText);
    const [both, signIns, text] = [groupsOf(), all(".sign-in").length, element().innerText.split(ProtocolResources.automationGitHubSignedOut).length - 1];
    all(".nol-teamrun-sign-in")[0]?.click();
    await Wait.until(() => expect(context.ranCommands).toEqual([new RanCommand(Resources.openSettingsCommand,
      { [Resources.settingsPageArgument]: Resources.gitAccountsSettingsPage })]));
    context.emit(EventName.AutomationsChanged, new AutomationsPayload(shown.automations.slice(0, 1), [], false).toJson());
    await Wait.until(() => expect(all(".nol-teamrun-item")).toHaveLength(1));

    expect([both, signIns, text, groupsOf()]).toEqual([[Resources.automationTimeGroupLabel, Resources.automationOnGitHubLabel], 1, 1, [Resources.automationTimeGroupLabel]]);
  });

  it("drops the next time first and the last run after it as the page gets narrower", async () => {
    const seen: string[] = [];
    for (const width of [768, 767, 576, 575]) {
      await widenAsync(width);
      seen.push(`${width}: ${all(".next").length} ${all(".last").length}`);
    }

    expect(seen).toEqual(["768: 3 3", "767: 0 3", "576: 0 3", "575: 0 0"]);
  });

  it("keeps what a row shows while the page is hidden", async () => {
    await widenAsync(1000);
    element().style.display = "none";
    await settleAsync();

    expect([element().clientWidth, all(".next").length, all(".last").length]).toEqual([0, 3, 3]);
  });

  it("says in the second line, with its dot, that a run waits for the person once the last run falls away", async () => {
    const lines: string[] = [];
    for (const width of [576, 575]) {
      await widenAsync(width);
      lines.push(...all(".nol-teamrun-item .details:not(.note)")
        .map(t => `${width}: ${all(".nol-teamrun-status-dot-warning", t).length} ${t.innerText.trim().startsWith("Waits for your answer")}`));
    }

    expect(lines).toEqual(["576: 0 false", "576: 0 false", "576: 0 false", "575: 1 true", "575: 0 false", "575: 0 false"]);
  });

  it("keeps the place of a row's buttons, which show under the keyboard's focus", async () => {
    await widenAsync(1000);
    const actions = all(".actions")[0];
    const before = [actions?.getBoundingClientRect().width, getComputedStyle(actions ?? element()).opacity];
    all(".nol-teamrun-edit")[0]?.focus();
    await settleAsync();

    expect(before).toEqual([actions?.getBoundingClientRect().width, "0"]);
    expect(getComputedStyle(actions ?? element()).opacity).toBe("1");
  });

  it("names each run's day, says in words what needs the person, and opens a run's chat from its whole line", async () => {
    const lines = all(".run").map(t => all("span", t).map(u => u.innerText.replaceAll("\u202f", " ")).filter(u => u.length > 0).slice(1));
    all(".run")[0]?.click();
    await Wait.until(() => expect(context.ranCommands).toEqual([new RanCommand(Resources.openChatCommand, { [Resources.chatIdArgument]: "c1" })]));

    expect(all(".runs > .group").map(t => t.innerText)).toEqual([Resources.todayLabel, Resources.yesterdayLabel]);
    expect(lines).toEqual([["The run of timed", "Waits for your answer · Started by you"],
      ["The run of watched", "Started late, since TeamRun was closed, the computer slept or another run went first · 1s"]]);
  });

  it("says of each row what starts it, when it starts next and how its last run ended, and shows the reason one is off", async () => {
    await widenAsync(1000);

    expect(lastLine(".nol-teamrun-item .name")).toEqual(["Morning summary", "Off", "First answer to every new pull request of the whole team"]);
    expect(lastLine(".nol-teamrun-item .details:not(.note)")).toEqual(["Carolina of the night shift \u00b7 Mon, Tue, Wed, Thu, Sat at 9:00 AM",
      "Carolina of the night shift \u00b7 Mon, Tue, Wed, Thu, Sat at 9:00 AM",
      "Carolina of the night shift \u00b7 A pull request opens in a-long-organization-name/a-long-repository-name"]);
    expect([lastLine(".note"), all(".next")[1]?.innerText, lastLine(".last")]).toEqual([["It failed three times in a row, so it was turned off."],
      Resources.automationOffLabel, ["Waits for your answer", "", "Yesterday, 6:24 PM"]]);
    expect(all(".next")[0]?.innerText.startsWith("Next: ")).toBe(true);
  });

  it("writes how every run ended, in the row and in the list, and shows a run without a chat as plain text", async () => {
    const states = Object.values(AutomationRunState);
    const automations = states.map(t => new Automation(t, ruleOf(t, new AutomationTime(AutomationRepeat.Hours, null, null, [], 1), null, "gone"), true, null, null, null));
    await widenAsync(1000);
    await show(new AutomationsPayload(automations, states.map(t => runOf(t, t, t === AutomationRunState.Missed ? null : at,
      t === AutomationRunState.Failed ? "the limit was reached" : null, null)), false));

    expect(lastLine(".last")).toEqual(["Working, 1s", "Waits for your answer", "Today, 6:24 PM", "Failed today, 6:24 PM", "Stopped today, 6:24 PM", "Skipped today, 6:24 PM",
      "Missed today, 6:24 PM"]);
    expect(lastLine(".run-reason")).toEqual(["Working, 1s", "Waits for your answer", "1s", "Failed: The limit was reached", "Stopped", "Skipped", "Missed"]);
    expect([all("button.run").length, all(".nol-teamrun-item .details")[0]?.innerText]).toEqual([0, `${Resources.unavailableTeammateLabel} \u00b7 Every hour`]);
    await show(new AutomationsPayload([], [runOf("lost", AutomationRunState.Failed, at, null)], false));
    expect([lastLine(".run-reason"), element().innerText.includes(Resources.noAutomations), all(".nol-teamrun-stop-all").length]).toEqual([["Failed"], true, 0]);
  });

  it("writes every kind of time in words", () => {
    const words = (time: AutomationTime): string => Resources.formatAutomationTime(time, () => "nine", () => "the day");
    const onDays = (...days: readonly number[]): AutomationTime => new AutomationTime(AutomationRepeat.Weekdays, "09:00", null, days, null);

    expect([new AutomationTime(AutomationRepeat.Hours, null, null, [], 1), new AutomationTime(AutomationRepeat.Hours, null, null, [], 4),
      new AutomationTime(AutomationRepeat.Once, "09:00", "2026-12-30", [], null), new AutomationTime(AutomationRepeat.Daily, "09:00", null, [], null),
      onDays(0, 1, 2, 3, 4, 5, 6), onDays(1, 2, 3, 4, 5), onDays(0), onDays(0, 2, 4)].map(words))
      .toEqual(["Every hour", "Every 4 hours", "Once, the day", "Every day at nine", "Every day at nine", "Weekdays at nine", "Sundays at nine",
        "Tue, Thu, Sun at nine"]);
  });

  it("runs, stops, turns off and deletes the row's automation, asking before it deletes", async () => {
    all(".nol-teamrun-stop")[0]?.click();
    await settleAsync();
    all(".nol-teamrun-run")[1]?.click();
    await settleAsync();
    all(".nol-teamrun-automation-switch button, .nol-teamrun-automation-switch input")[1]?.click();
    await settleAsync();
    expect([MethodName.AutomationStop, MethodName.AutomationRunNow, MethodName.AutomationSwitch].map(t => context.parametersOf(t))).toEqual([
      new AutomationIdParams("timed").toJson(), new AutomationIdParams("watched").toJson(), new AutomationSwitchParams("off", true).toJson()]);

    (await menuItem(0, ".nol-teamrun-delete")).click();
    (await Wait.until(() => Required.of(document.querySelector<HTMLElement>("nol-teamrun-confirm-dialog .nol-teamrun-cancel")))).click();
    await settleAsync();
    expect(context.allParametersOf(MethodName.AutomationRemove)).toEqual([]);
    (await menuItem(0, ".nol-teamrun-delete")).click();
    (await Wait.until(() => Required.of(document.querySelector<HTMLElement>("nol-teamrun-confirm-dialog .nol-teamrun-confirm")))).click();
    await Wait.until(() => expect(context.allParametersOf(MethodName.AutomationRemove)).toEqual([new AutomationIdParams("timed").toJson()]));
  });

  it("opens the chat of a row from its menu, and the form for a new one and for the row's own", async () => {
    (await menuItem(0, ".nol-teamrun-open-chat")).click();
    await Wait.until(() => expect(context.ranCommands).toEqual([new RanCommand(Resources.openChatCommand, { [Resources.chatIdArgument]: "c1" })]));

    const names: string[] = [];
    for (const selector of [".nol-teamrun-add", ".nol-teamrun-edit"]) {
      all(selector)[0]?.click();
      const field = await Wait.until(() => Required.of(document.querySelector<HTMLInputElement>(".nol-teamrun-automation-name")));
      await settleAsync();
      names.push(field.value);
      document.querySelector<HTMLElement>("nol-teamrun-automation-dialog .nol-teamrun-cancel")?.click();
      await Wait.until(() => expect(document.querySelector("nol-teamrun-automation-dialog")).toBeNull());
    }
    expect(names).toEqual(["", "Morning summary"]);
  });

  it("stops all and resumes them, says so, holds Run now meanwhile, and shows why a change was refused until it is dismissed", async () => {
    all(".nol-teamrun-stop-all")[0]?.click();
    await Wait.until(() => expect(context.parametersOf(MethodName.AutomationHold)).toEqual(new AutomationHoldParams(true).toJson()));
    await show(new AutomationsPayload(shown.automations, shown.runs, true));
    expect([lastLine(".nol-teamrun-held"), all(".nol-teamrun-stop-all").length, all(".nol-teamrun-run").every(t => t.matches(":disabled")),
      all(".next").map(t => t.innerText).filter(t => t.startsWith("Next"))]).toEqual([[Resources.automationsHeldNote], 0, true, []]);

    context.fail(MethodName.AutomationHold, "Not now.");
    all(".nol-teamrun-resume")[0]?.click();
    await Wait.until(() => expect(lastLine(".nol-teamrun-error-text")).toEqual(["Not now."]));
    all(".nol-teamrun-dismiss")[0]?.click();
    await settleAsync();
    expect(all(".nol-teamrun-error")).toEqual([]);
  });

  it("says why the automations can't be read, in place of the list", async () => {
    context.fail(MethodName.AutomationList, "They can't be read.");
    fixture.destroy();
    fixture = TestBed.createComponent(AutomationsViewComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(lastLine(".nol-teamrun-unread")).toEqual(["They can't be read."]));

    expect(all(".header, .nol-teamrun-item")).toEqual([]);
  });

  it("follows the clock while it is open", async () => {
    await show(new AutomationsPayload(shown.automations, [runOf("timed", AutomationRunState.Done, at, null)], false));
    const before = lastLine(".runs > .group");
    clock.advance(86_400_000);
    await settleAsync();

    expect([before, lastLine(".runs > .group"), clock.intervals]).toEqual([[Resources.todayLabel], [Resources.yesterdayLabel], [Resources.automationClockInterval]]);
    fixture.destroy();
    expect(clock.running).toBe(0);
  });

  it.each(ThemeCase.every)("is reached whole by keyboard, named for a screen reader and fits at 200% zoom in $look", async ({ mode, forcedColors }) => {
    await EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors);
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    try {
      expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
      expect(AccessibilityFixture.expectNamed(element())).toBeGreaterThan(0);
      await AccessibilityFixture.expectVisibleForcedAsync(element());
      await AccessibilityFixture.expectFitsZoomedAsync(element(), settleAsync);
    }
    finally {
      AppearanceFixture.reset();
      await EmulatedMediaFixture.resetAsync();
    }
  });
});
