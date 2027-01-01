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
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import {
  Automation,
  AutomationAgreeParams,
  AutomationEventKind,
  AutomationHoldParams,
  AutomationIdParams,
  AutomationOffer,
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

  const foldsKey = "teamrun.closedAutomationSections";
  const labels = [Resources.automationTimeGroupLabel, Resources.automationOnGitHubLabel, Resources.automationRunsLabel];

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
  const closeMenu = async (index: number): Promise<void> => {
    all(".nol-teamrun-row-menu")[index]?.click();
    await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
  };
  const menuNames = (): string[] => [...document.querySelectorAll<HTMLElement>("nol-menu > *")]
    .map(t => t.querySelector<HTMLElement>(".nol-menu-item-label")?.innerText.trim() ?? "|");
  const heading = (label: string): HTMLElement => Required.of(all(".nol-section-header-toggle").find(t => t.textContent.includes(label)));
  const foldAsync = async (label: string): Promise<void> => {
    heading(label).click();
    await settleAsync();
  };
  const headings = (): string[] => all("nol-section-header").map(t => [t.querySelector(".nol-section-header-toggle")?.getAttribute("aria-expanded"),
    t.querySelector("[role=img]")?.getAttribute("aria-label") ?? "-"].join(" "));
  const lastLine = (selector: string): string[] => all(selector).map(t => t.innerText.replaceAll("\u202f", " ").trim());
  const show = async (payload: AutomationsPayload): Promise<void> => {
    context.emit(EventName.AutomationsChanged, payload.toJson());
    await settleAsync();
  };
  beforeEach(async () => {
    vi.setSystemTime(now);
    clock = new FakeClock(now);
    context = SampleData.createContext().answer(MethodName.AutomationList, () => shown.toJson());
    for (const method of [MethodName.AutomationRemove, MethodName.AutomationSwitch, MethodName.AutomationRunNow, MethodName.AutomationStop, MethodName.AutomationHold,
      MethodName.AutomationAgree])
      context.answer(method, () => shown.toJson());
    new TeammateFixture(context).teammates.push(new Teammate("carol", "Carolina of the night shift", null, SampleData.provider.id, Harness.Provider, null, null, "t", "t"));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(AutomationsViewComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(all(".nol-teamrun-item, .nol-teamrun-automation-run")).toHaveLength(5));
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    localStorage.removeItem(foldsKey);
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
    const groupsOf = (): string[] => all(".list .nol-section-header-label").map(t => t.textContent.trim());
    const [both, signIns, text] = [groupsOf(), all(".sign-in").length, element().innerText.split(ProtocolResources.automationGitHubSignedOut).length - 1];
    all(".nol-teamrun-sign-in")[0]?.click();
    await Wait.until(() => expect(context.ranCommands).toEqual([new RanCommand(Resources.openSettingsCommand,
      { [Resources.settingsPageArgument]: Resources.gitAccountsSettingsPage })]));
    context.emit(EventName.AutomationsChanged, new AutomationsPayload(shown.automations.slice(0, 1), [], false).toJson());
    await Wait.until(() => expect(all(".nol-teamrun-item")).toHaveLength(1));

    expect([both, signIns, text, groupsOf()]).toEqual([[Resources.automationTimeGroupLabel, Resources.automationOnGitHubLabel], 1, 1, [Resources.automationTimeGroupLabel]]);
  });

  it("folds each group and the runs by their heading, which keeps the focus, and keeps them folded when the page is opened again", async () => {
    const rowsOf = (): number[] => [".nol-teamrun-item", ".sign-in", ".nol-teamrun-automation-run"].map(t => all(t).length);
    const seen = [rowsOf()];
    for (const label of labels) {
      heading(label).focus();
      await foldAsync(label);
      seen.push(rowsOf());
      expect(document.activeElement).toBe(heading(label));
    }
    expect(seen).toEqual([[3, 1, 2], [1, 1, 2], [0, 0, 2], [0, 0, 0]]);
    expect(all(".nol-section-header-toggle").map(t => document.getElementById(t.getAttribute("aria-controls") ?? "")?.childElementCount)).toEqual([0, 0, 0]);

    fixture.destroy();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(AutomationsViewComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(all("nol-section-header")).toHaveLength(3));
    await settleAsync();
    expect(rowsOf()).toEqual([0, 0, 0]);
    all(".nol-teamrun-stop-all")[0]?.click();
    await Wait.until(() => expect(context.parametersOf(MethodName.AutomationHold)).toEqual(new AutomationHoldParams(true).toJson()));

    await foldAsync(Resources.automationTimeGroupLabel);
    expect(rowsOf()).toEqual([2, 0, 0]);
  });

  it.each([{ what: "waits for an answer", state: AutomationRunState.WaitsForPerson, isOn: true, note: null,
    dots: [Resources.automationWaitsInside, Resources.automationWaitsInside] },
    { what: "failed", state: AutomationRunState.Failed, isOn: true, note: null, dots: [Resources.automationFailedInside, Resources.automationFailedInside] },
    { what: "turned itself off", state: AutomationRunState.Done, isOn: false, note: "It failed three times.", dots: [Resources.automationFailedInside, "-"] },
    { what: "was turned off by the person", state: AutomationRunState.Done, isOn: false, note: null, dots: ["-", "-"] },
    { what: "went well", state: AutomationRunState.Done, isOn: true, note: null, dots: ["-", "-"] },
    { what: "waits for usage", state: AutomationRunState.Working, isOn: true, note: "Waits for usage.", dots: ["-", "-"] }])(
    "shows on a folded heading that something in it $what, and nothing while it is open",
    async ({ state, isOn, note, dots }) => {
      const earlier = new AutomationRun("earlier", "timed", "Morning summary", AutomationRunState.Failed, yesterday, yesterday, yesterday, null, null, null);
      await show(new AutomationsPayload([new Automation("timed", ruleOf("Morning summary", weekdays, null), isOn, null, null, note)],
        [runOf("timed", state, at, null), earlier], false));
      const open = headings();
      await foldAsync(Resources.automationTimeGroupLabel);
      await foldAsync(Resources.automationRunsLabel);

      expect([open, headings()]).toEqual([["true -", "true -"], dots.map(t => `false ${t}`)]);
    });

  it("shows on the folded GitHub heading that a sign-in is missing", async () => {
    await foldAsync(Resources.automationOnGitHubLabel);

    expect(headings()).toEqual(["true -", `false ${Resources.automationWaitsInside}`, "true -"]);
  });

  it("sets its headings to the page's edges, words and dot alike, with the same space above each", async () => {
    await show(new AutomationsPayload([Required.of(shown.automations[0]), new Automation("quiet", ruleOf("Quiet", null, issues), true, null, null, null)], shown.runs, false));
    for (const width of [400, 1000]) {
      await widenAsync(width);
      const startOf = (selector: string): number => Math.round(Required.of(all(selector)[0]).getBoundingClientRect().left * 10) / 10;
      expect([startOf("nol-section-header"), startOf(".list .nol-section-header-label")]).toEqual([startOf(".run"), startOf(".title")]);
      const gapAbove = (label: string, row: number): number => Math.round((Required.of(heading(label).closest("nol-section-header")).getBoundingClientRect().top
        - Required.of(all(".nol-teamrun-item")[row]).getBoundingClientRect().bottom) * 10) / 10;
      expect(gapAbove(Resources.automationRunsLabel, 1)).toBe(gapAbove(Resources.automationOnGitHubLabel, 0));
    }
    await foldAsync(Resources.automationTimeGroupLabel);
    expect(Required.of(all("[role=img]")[0]).getBoundingClientRect().right).toBeCloseTo(Required.of(all(".header")[0]).getBoundingClientRect().right, 0);
  });

  it("opens the group of the automation it is led to, brings its row into view, and leaves the others folded", async () => {
    for (const label of labels)
      await foldAsync(label);
    ChatStoreService.of(context).openAutomations("watched");
    await Wait.until(() => expect(all(".nol-teamrun-item")).toHaveLength(1));

    expect(headings().map(t => t.split(" ")[0])).toEqual(["false", "true", "false"]);
    await foldAsync(Resources.automationOnGitHubLabel);
    ChatStoreService.of(context).openAutomations("gone");
    await settleAsync();
    expect(all(".nol-teamrun-item")).toEqual([]);
  });

  it("leaves an open group open when it is led to an automation there, and brings its row into view", async () => {
    const page = element();
    page.style.display = "block";
    page.style.height = "60px";
    page.style.overflowY = "auto";
    await settleAsync();
    const isInView = (): boolean => {
      const row = Required.of(page.querySelector("[data-automation=watched]")).getBoundingClientRect();
      const { top, bottom } = page.getBoundingClientRect();
      return row.top < bottom && row.bottom > top;
    };
    const before = isInView();
    ChatStoreService.of(context).openAutomations("watched");
    await Wait.until(() => expect(isInView()).toBe(true));

    expect(before).toBe(false);
    expect(headings().map(t => t.split(" ")[0])).toEqual(["true", "true", "true"]);
  });

  it("opens the group that a new automation goes into once the form closes", async () => {
    await foldAsync(Resources.automationTimeGroupLabel);
    all(".nol-teamrun-add")[0]?.click();
    await Wait.until(() => Required.of(document.querySelector("nol-teamrun-automation-dialog")));
    const added = new Automation("added", ruleOf("Added", weekdays, null), true, next, null, null);
    await show(new AutomationsPayload([...shown.automations, added], shown.runs, false));
    const during = all(".nol-teamrun-item").length;
    document.querySelector<HTMLElement>("nol-teamrun-automation-dialog .nol-teamrun-cancel")?.click();
    await Wait.until(() => expect(all(".nol-teamrun-item")).toHaveLength(4));

    expect(during).toBe(1);
  });

  it("drops the next time first and the last run after it as the page gets narrower", async () => {
    const seen: string[] = [];
    for (const width of [768, 767, 576, 575]) {
      await widenAsync(width);
      seen.push(`${width}: ${all(".next").length} ${all(".last").length}`);
    }

    expect(seen).toEqual(["768: 3 3", "767: 0 3", "576: 0 3", "575: 0 0"]);
  });

  it("keeps the columns of the next time and the last run in place whatever they say, and cuts neither", async () => {
    const places: string[] = [];
    const cut: string[] = [];
    const lateYesterday = new Date(2026, 11, 27, 22, 0).toISOString();
    const tomorrow = new Date(2026, 11, 29, 10, 0).toISOString();
    const timed = new Automation("timed", ruleOf("Morning summary", weekdays, null), true, tomorrow, null, null);
    const payloads = [shown, new AutomationsPayload(shown.automations, shown.runs, false, true), new AutomationsPayload(shown.automations, shown.runs, true),
      new AutomationsPayload(shown.automations, [], false),
      ...Object.values(AutomationRunState).map(t => new AutomationsPayload([timed], [runOf("timed", t, lateYesterday, null)], false))];
    for (const width of [576, 768, 1000]) {
      await widenAsync(width);
      const seen = new Set<string>();
      for (const payload of payloads) {
        await show(payload);
        seen.add([".next", ".last"].map(t => [...new Set(all(t).map(u => u.getBoundingClientRect().left))].join(" and ")).join(", "));
        cut.push(...all(".next, .last-words").filter(t => t.scrollWidth > t.clientWidth).map(t => `${width}: ${t.innerText}`));
      }
      places.push(...[...seen].slice(1).map(t => `${width}: ${t} after ${[...seen][0] ?? ""}`));
      expect(all(".last")).toHaveLength(1);
    }

    expect([places, cut]).toEqual([[], []]);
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
    all(".nol-teamrun-row-menu")[0]?.focus();
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await settleAsync();

    expect(before).toEqual([actions?.getBoundingClientRect().width, "0"]);
    expect(getComputedStyle(actions ?? element()).opacity).toBe("1");
  });

  it.each([{ what: "the switch was pressed", isMenu: false }, { what: "the menu was opened and closed", isMenu: true }])(
    "lights only the row under the pointer once $what in another row",
    async ({ isMenu }) => {
      AppearanceFixture.apply();
      await widenAsync(1000);
      const lit = (): boolean[] => all(".nol-teamrun-item").map(t => getComputedStyle(t).backgroundColor !== "rgba(0, 0, 0, 0)");
      const buttons = (): string[] => all(".actions").map(t => getComputedStyle(t).opacity);
      const pressed = Required.of(all(isMenu ? ".nol-teamrun-row-menu" : ".nol-teamrun-automation-switch")[0]);
      await userEvent.click(pressed);
      if (isMenu) {
        await Wait.until(() => expect(document.querySelector("nol-menu")).not.toBeNull());
        await userEvent.click(pressed);
        await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      }
      const before = [lit(), pressed.contains(document.activeElement)];
      await userEvent.hover(Required.of(all(".nol-teamrun-item .name")[2]));
      await settleAsync();

      expect(before).toEqual([[true, false, false], true]);
      expect([lit(), buttons()]).toEqual([[false, false, true], ["0", "0", "1"]]);
    });

  it("names each run's day, says in words what needs the person, and opens a run's chat from its whole line", async () => {
    const lines = all(".run").map(t => all("span", t).map(u => u.innerText.replaceAll("\u202f", " ")).filter(u => u.length > 0).slice(1));
    all(".run")[0]?.click();
    await Wait.until(() => expect(context.ranCommands).toEqual([new RanCommand(Resources.openChatCommand, { [Resources.chatIdArgument]: "c1" })]));

    expect(all(".days > .group").map(t => t.innerText)).toEqual([Resources.todayLabel, Resources.yesterdayLabel]);
    expect(lines).toEqual([["The run of timed", "Waits for your answer · Started by you"],
      ["The run of watched", "Started late, since TeamRun was closed, the computer slept or another run went first · Done in 1s"]]);
  });

  it("says of each row what starts it, when it starts next and how its last run ended, and shows the reason one is off", async () => {
    await widenAsync(1000);

    expect(lastLine(".nol-teamrun-item .name")).toEqual(["Morning summary", "Off", "First answer to every new pull request of the whole team"]);
    expect(lastLine(".nol-teamrun-item .details:not(.note)")).toEqual(["Carolina of the night shift \u00b7 Mon, Tue, Wed, Thu, Sat at 9:00 AM",
      "Carolina of the night shift \u00b7 Mon, Tue, Wed, Thu, Sat at 9:00 AM",
      "Carolina of the night shift \u00b7 A pull request opens in a-long-organization-name/a-long-repository-name"]);
    expect([lastLine(".note"), all(".next")[1]?.innerText, lastLine(".last")]).toEqual([["It failed three times in a row, so it was turned off."],
      Resources.automationOffLabel, ["Waits for your answer", "", "Done yesterday, 6:24 PM"]]);
    expect(all(".next")[0]?.innerText.startsWith("Next: ")).toBe(true);
  });

  it("writes how every run ended, in the row and in the list, and shows a run without a chat as plain text", async () => {
    const states = Object.values(AutomationRunState);
    const automations = states.map(t => new Automation(t, ruleOf(t, new AutomationTime(AutomationRepeat.Hours, null, null, [], 1), null, "gone"), true, null, null, null));
    await widenAsync(1000);
    await show(new AutomationsPayload(automations, states.map(t => runOf(t, t, t === AutomationRunState.Missed ? null : at,
      t === AutomationRunState.Failed ? "the limit was reached" : null, null)), false));

    expect(lastLine(".last")).toEqual(["Working, 1s", "Waits for your answer", "Done today, 6:24 PM", "Failed today, 6:24 PM", "Stopped today, 6:24 PM", "Skipped today, 6:24 PM",
      "Missed today, 6:24 PM"]);
    expect(lastLine(".run-reason")).toEqual(["On time \u00b7 Working, 1s", "Waits for your answer \u00b7 On time", "On time \u00b7 Done in 1s", "Failed: The limit was reached",
      "Stopped", "Skipped", "Missed"]);
    const rest = `${Resources.unavailableTeammateLabel} \u00b7 Every hour`;
    expect([all("button.run").length, all(".nol-teamrun-item .details")[0]?.innerText]).toEqual([0, rest]);
    await widenAsync(400);
    expect(lastLine(".nol-teamrun-item .details")).toEqual([rest, `Waits for your answer \u00b7 ${rest}`, rest, ...["Failed", "Stopped", "Skipped", "Missed"]
      .map(t => `${t} today, 6:24 PM \u00b7 ${rest}`)]);
    await show(new AutomationsPayload([], [runOf("lost", AutomationRunState.Failed, at, null)], false));
    expect([lastLine(".run-reason"), element().innerText.includes(Resources.noAutomations), all(".nol-teamrun-stop-all").length]).toEqual([["Failed"], true, 0]);
  });

  it("writes the day of a last run as a word up to yesterday and as a date before, wide and narrow", async () => {
    const days: string[] = [];
    for (const day of [28, 27, 20]) {
      const ended = new Date(2026, 11, day, 9, 0).toISOString();
      await widenAsync(1000);
      await show(new AutomationsPayload(shown.automations.slice(0, 1), [runOf("timed", AutomationRunState.Failed, ended, null)], false));
      const wide = lastLine(".last");
      await widenAsync(400);
      expect(lastLine(".nol-teamrun-item .details")[0]?.startsWith(`${wide[0] ?? ""} \u00b7 `)).toBe(true);
      days.push(...wide);
    }

    expect(days).toEqual(["Failed today, 9:00 AM", "Failed yesterday, 9:00 AM", "Failed Dec 20, 9:00 AM"]);
  });

  it("says the day of an automation that starts once", async () => {
    const once = new AutomationTime(AutomationRepeat.Once, "09:00", "2026-12-30", [], null);
    await show(new AutomationsPayload([new Automation("once", ruleOf("Once", once, null), true, next, null, null)], [], false));

    expect(lastLine(".nol-teamrun-item .details")).toEqual(["Carolina of the night shift \u00b7 Once, Dec 30, 9:00 AM"]);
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

  it("shows only the menu's button and the switch in a row, and has Run now or Stop, Edit, the chats and Delete automation in the menu", async () => {
    const names: string[][] = [];
    for (const index of [0, 1]) {
      await menuItem(index, ".nol-teamrun-delete");
      names.push(menuNames());
      await closeMenu(index);
    }

    expect(all(".nol-teamrun-item").map(t => all("button, input", t).length)).toEqual([2, 2, 2]);
    expect(names).toEqual([
      [Resources.stopAutomationLabel, Resources.editLabel, "|", Resources.formatOpenAutomationChat(SampleData.conversation.title), "|",
        Resources.deleteAutomationLabel],
      [Resources.runAutomationLabel, Resources.editLabel, "|", Resources.deleteAutomationLabel]]);
  });

  it.each([{ how: "a right click", event: (): Event => new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 40 }) },
    { how: "the keyboard's menu key", event: (): Event => new KeyboardEvent("keydown", { key: "ContextMenu", bubbles: true, cancelable: true }) }])(
    "opens the same menu with $how anywhere on the row, and gives the focus to the menu's button after it",
    async ({ event }) => {
      await menuItem(0, ".nol-teamrun-delete");
      const names = menuNames();
      await closeMenu(0);
      const asked = event();
      all(".nol-teamrun-item .name")[0]?.dispatchEvent(asked);
      await Wait.until(() => expect(menuNames()).toEqual(names));
      const isOpen = (): boolean => all(".actions")[0]?.classList.contains("is-open") ?? false;
      await Wait.until(() => expect(isOpen()).toBe(true));
      Required.of(document.querySelector<HTMLElement>("nol-menu .nol-teamrun-stop")).click();
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      await Wait.until(() => expect(isOpen()).toBe(false));

      expect(asked.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(all(".nol-teamrun-row-menu")[0]);
      expect(context.parametersOf(MethodName.AutomationStop)).toEqual(new AutomationIdParams("timed").toJson());
    });

  it("runs, stops, turns off and deletes the row's automation, asking before it deletes", async () => {
    (await menuItem(0, ".nol-teamrun-stop")).click();
    await settleAsync();
    (await menuItem(2, ".nol-teamrun-run")).click();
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

  it("offers in the row's menu what its mode allows now, only where the automation has such an offer, and sends that offer's key", async () => {
    const [timed, watched, off] = shown.automations.map((t, index) => index < 2 ? t
      : new Automation(t.id, t.rule, false, null, "Ask", "It allows more now.", new AutomationOffer("k1", "Allow changing files without asking")));
    await show(new AutomationsPayload([timed, watched, off].map(t => Required.of(t)), shown.runs, false));

    await menuItem(0, ".nol-teamrun-delete");
    expect(document.querySelector(".nol-teamrun-agree")).toBeNull();
    all(".nol-teamrun-row-menu")[0]?.click();
    await Wait.until(() => expect(document.querySelector(".nol-teamrun-delete")).toBeNull());
    const agree = await menuItem(1, ".nol-teamrun-agree");
    expect(agree.innerText.trim()).toBe("Allow changing files without asking");
    expect([".nol-teamrun-run", ".nol-teamrun-edit"].map(t => document.querySelector(t)?.matches(":disabled, [aria-disabled=true]"))).toEqual([true, false]);
    agree.click();
    await Wait.until(() => expect(context.parametersOf(MethodName.AutomationAgree)).toEqual(new AutomationAgreeParams("off", "k1").toJson()));
  });

  it("opens the chat of a row from its menu, and the form for a new one and for the row's own", async () => {
    (await menuItem(0, ".nol-teamrun-open-chat")).click();
    await Wait.until(() => expect(context.ranCommands).toEqual([new RanCommand(Resources.openChatCommand, { [Resources.chatIdArgument]: "c1" })]));

    const names: string[] = [];
    for (const isNew of [true, false]) {
      (isNew ? Required.of(all(".nol-teamrun-add")[0]) : await menuItem(0, ".nol-teamrun-edit")).click();
      const field = await Wait.until(() => Required.of(document.querySelector<HTMLInputElement>(".nol-teamrun-automation-name")));
      await settleAsync();
      names.push(field.value);
      document.querySelector<HTMLElement>("nol-teamrun-automation-dialog .nol-teamrun-cancel")?.click();
      await Wait.until(() => expect(document.querySelector("nol-teamrun-automation-dialog")).toBeNull());
    }
    expect(names).toEqual(["", "Morning summary"]);
  });

  it("writes once that a run was skipped or missed, with the reason the runtime gives", async () => {
    const reasons = ["Skipped: the last run was still working", "Missed 3 earlier times"];
    await show(new AutomationsPayload(shown.automations, [AutomationRunState.Skipped, AutomationRunState.Missed]
      .map((t, index) => runOf(t, t, null, reasons[index] ?? null, null)), false));

    expect(lastLine(".run-reason")).toEqual(reasons);
  });

  it.each([{ state: AutomationRunState.WaitsForPerson, wide: "Waits for your answer", narrow: "Waits for your answer \u00b7 Carolina" },
    { state: AutomationRunState.Working, wide: "Working, 1s", narrow: "Carolina" }])(
    "shows the run that is still open, $state, and stops it while a later time was skipped",
    async ({ state, wide, narrow }) => {
      const skipped = new AutomationRun("later", "timed", "Morning summary", AutomationRunState.Skipped, at, null, null,
        "Skipped: the last run was still working", null, null);
      await widenAsync(1000);
      await show(new AutomationsPayload(shown.automations, [skipped, runOf("timed", state, at, null)], false));
      const last = lastLine(".last")[0];
      await widenAsync(400);
      const details = lastLine(".nol-teamrun-item .details")[0];
      (await menuItem(0, ".nol-teamrun-stop")).click();
      await Wait.until(() => expect(context.parametersOf(MethodName.AutomationStop)).toEqual(new AutomationIdParams("timed").toJson()));

      expect([last, details?.startsWith(narrow)]).toEqual([wide, true]);
    });

  it("says that agents are stopped, holds the next times and Run now, and still lets the person stop all", async () => {
    await widenAsync(1000);
    const nextTimes = (): string[] => all(".next").map(t => t.innerText).filter(t => t.startsWith("Next"));
    const before = nextTimes().length;
    await show(new AutomationsPayload(shown.automations, shown.runs, false, true));
    const run = await menuItem(1, ".nol-teamrun-run");
    run.click();
    expect(run.getAttribute("aria-disabled")).toBe("true");
    await closeMenu(1);
    const stopped = [lastLine(".nol-teamrun-held"), nextTimes(), all(".nol-teamrun-stop-all").length];
    await show(new AutomationsPayload(shown.automations, shown.runs, true, true));

    expect([before, stopped]).toEqual([1, [[Resources.automationsAgentsStoppedNote], [], 1]]);
    expect([lastLine(".nol-teamrun-held"), context.allParametersOf(MethodName.AutomationRunNow)]).toEqual([
      [Resources.automationsHeldNote], []]);
  });

  it("says in one place whether automations start, and moves no row as it changes, also where the sentence wraps", async () => {
    const heights: number[] = [];
    for (const width of [320, 1000]) {
      await widenAsync(width);
      const seen: string[] = [];
      const tops = new Set<number>();
      for (const [isHeld, areAgentsStopped, isHoldUnsaved, isHoldLostOnClose, isHoldUnknown] of [[false, false, false, false, false], [true, false, false, false, false],
        [true, false, true, false, false], [true, false, true, true, false], [false, false, false, false, true], [false, true, false, false, false],
        [true, true, false, false, false]] as const) {
        await show(new AutomationsPayload(shown.automations, shown.runs, isHeld, areAgentsStopped, isHoldUnsaved, isHoldLostOnClose, isHoldUnknown));
        seen.push(...lastLine(".state"));
        tops.add(Required.of(all(".nol-teamrun-item")[0]).getBoundingClientRect().top - Required.of(all(".header")[0]).getBoundingClientRect().top);
      }
      heights.push(Required.of(all(".state")[0]).getBoundingClientRect().height);
      expect([seen, tops.size]).toEqual([[Resources.automationsHint, Resources.automationsHeldNote, Resources.automationsHoldUnsavedNote,
        Resources.automationsHoldLostOnCloseNote, Resources.automationsHoldUnknownNote, Resources.automationsAgentsStoppedNote,
        Resources.automationsHeldNote], 1]);
    }

    expect(heights[0]).toBeGreaterThan(heights[1] ?? 0);
  });

  describe("keeps the keyboard's focus", () => {
    const focused = (): string => {
      const active = document.activeElement;
      return [active?.closest("[data-automation]")?.getAttribute("data-automation"), active?.getAttribute("aria-label") ?? active?.textContent?.trim()]
        .filter(t => !Object.isNullOrUndefined(t)).join(": ");
    };

    it("on the menu's item that runs and stops a row's automation, and on the one that stops and resumes all", async () => {
      const working = runOf("watched", AutomationRunState.Working, at, null);
      const seen: string[] = [];
      const item = await menuItem(2, ".nol-teamrun-run");
      item.focus();
      for (const run of [null, working, runOf("watched", AutomationRunState.Done, at, null)]) {
        if (!Object.isNull(run))
          await show(new AutomationsPayload(shown.automations, [run], false));
        seen.push(document.activeElement === item ? menuNames()[0] ?? "" : "");
      }
      await closeMenu(2);
      all(".nol-teamrun-stop-all")[0]?.focus();
      for (const isHeld of [true, false]) {
        await show(new AutomationsPayload(shown.automations, [working], isHeld));
        seen.push(focused());
      }

      expect(seen).toEqual([Resources.runAutomationLabel, Resources.stopAutomationLabel, Resources.runAutomationLabel,
        Resources.resumeAutomationsLabel, Resources.stopAutomationsLabel]);
    });

    it("on the row that took the place of a deleted one, the one before it, or Add automation", async () => {
      const seen: string[] = [];
      const [timed, watched, off] = shown.automations;
      for (const [index, left] of [[0, [watched, off]], [1, [off]], [0, []]] as const) {
        const next = new AutomationsPayload(left.map(t => Required.of(t)), [], false);
        context.answer(MethodName.AutomationRemove, () => next.toJson());
        Required.of(all(".nol-teamrun-row-menu")[index]).focus();
        (await menuItem(index, ".nol-teamrun-delete")).click();
        (await Wait.until(() => Required.of(document.querySelector<HTMLElement>("nol-teamrun-confirm-dialog .nol-teamrun-confirm")))).click();
        await Wait.until(() => expect(all(".nol-teamrun-item")).toHaveLength(left.length));
        await settleAsync();
        seen.push(focused().split(":")[0] ?? "");
      }

      expect([timed?.id, seen]).toEqual(["timed", ["off", "off", Resources.addAutomationLabel]]);
    });

    it("on a row that the form moved to the other group, and on the row after a form that changed nothing", async () => {
      const seen: string[] = [];
      const moved = new AutomationsPayload(shown.automations.map(t => t.id !== "timed" ? t
        : new Automation(t.id, ruleOf("Morning summary", null, issues), true, null, null, null)), [], false);
      for (const payload of [shown, moved]) {
        (await menuItem(0, ".nol-teamrun-edit")).click();
        await Wait.until(() => Required.of(document.querySelector("nol-teamrun-automation-dialog")));
        await show(payload);
        document.querySelector<HTMLElement>("nol-teamrun-automation-dialog .nol-teamrun-cancel")?.click();
        await Wait.until(() => expect(document.querySelector("nol-teamrun-automation-dialog")).toBeNull());
        await settleAsync();
        seen.push(focused().split(":")[0] ?? "");
      }

      expect(seen).toEqual(["timed", "timed"]);
    });
  });

  it("stops all and resumes them, says so, holds Run now meanwhile, and shows why a change was refused until it is dismissed", async () => {
    all(".nol-teamrun-stop-all")[0]?.click();
    await Wait.until(() => expect(context.parametersOf(MethodName.AutomationHold)).toEqual(new AutomationHoldParams(true).toJson()));
    await show(new AutomationsPayload(shown.automations, shown.runs, true));
    expect([lastLine(".nol-teamrun-held"), all(".nol-teamrun-stop-all").length, (await menuItem(1, ".nol-teamrun-run")).getAttribute("aria-disabled"),
      all(".next").map(t => t.innerText).filter(t => t.startsWith("Next"))]).toEqual([[Resources.automationsHeldNote], 0, "true", []]);
    await closeMenu(1);

    context.fail(MethodName.AutomationHold, "Not now.");
    all(".nol-teamrun-resume")[0]?.click();
    await Wait.until(() => expect(lastLine(".nol-teamrun-error-text")).toEqual(["Not now."]));
    all(".nol-teamrun-dismiss")[0]?.click();
    await settleAsync();
    expect(all(".nol-teamrun-error")).toEqual([]);
  });

  it("says that Stop all isn't saved for as long as it isn't, without an error, and shows beside it when a run couldn't be stopped", async () => {
    const unsaved = new AutomationsPayload(shown.automations, shown.runs, true, false, true).toJson();
    context.answer(MethodName.AutomationHold, () => unsaved);
    all(".nol-teamrun-stop-all")[0]?.click();
    await Wait.until(() => expect(lastLine(".nol-teamrun-held")).toEqual([Resources.automationsHoldUnsavedNote]));
    await settleAsync();
    const errors = all(".nol-teamrun-error").length;
    await show(shown);
    context.answer(MethodName.AutomationHold, () => {
      context.emit(EventName.AutomationsChanged, unsaved);
      throw new RuntimeRequestException(FailureCode.Internal, "Some runs couldn't be stopped.");
    });
    all(".nol-teamrun-stop-all")[0]?.click();
    await Wait.until(() => expect(lastLine(".nol-teamrun-error-text")).toEqual(["Some runs couldn't be stopped."]));

    expect([errors, lastLine(".nol-teamrun-held")]).toEqual([0, [Resources.automationsHoldUnsavedNote]]);
  });

  it("says that it couldn't read whether all are stopped, and offers both Stop all, where it was, and Resume", async () => {
    await widenAsync(1000);
    const places = (): number[] => all(".nol-teamrun-stop-all").map(t => t.getBoundingClientRect().left);
    const before = places();
    const unknown = new AutomationsPayload(shown.automations, shown.runs, false, false, false, false, true);
    await show(unknown);
    const during = [lastLine(".nol-teamrun-held"), places(), all(".nol-teamrun-resume").length,
      (await menuItem(1, ".nol-teamrun-run")).getAttribute("aria-disabled")];
    await closeMenu(1);
    context.answer(MethodName.AutomationHold, () => unknown.toJson());
    all(".nol-teamrun-stop-all")[0]?.click();
    all(".nol-teamrun-resume")[0]?.click();
    await Wait.until(() => expect(context.allParametersOf(MethodName.AutomationHold)).toEqual([new AutomationHoldParams(true).toJson(),
      new AutomationHoldParams(false).toJson()]));

    expect(during).toEqual([[Resources.automationsHoldUnknownNote], before, 1, "true"]);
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
    const before = lastLine(".days > .group");
    clock.advance(86_400_000);
    await settleAsync();

    expect([before, lastLine(".days > .group"), clock.intervals]).toEqual([[Resources.todayLabel], [Resources.yesterdayLabel], [Resources.automationClockInterval]]);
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
