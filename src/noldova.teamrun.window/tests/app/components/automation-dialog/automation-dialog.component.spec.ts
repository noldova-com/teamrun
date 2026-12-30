/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { GitRemote, GitStatus, RemoteTransport } from "@noldova/git.protocol";
import {
  AuthStatus,
  Automation,
  AutomationEventKind,
  AutomationModeLevel,
  AutomationRepeat,
  AutomationRule,
  AutomationSaveParams,
  AutomationsPayload,
  AutomationTime,
  AutomationWatch,
  Chat,
  ChatArchive,
  ChatListParams,
  ChatListPart,
  ChatMemberSettings,
  Harness,
  MethodName,
  OrganizationChat,
  Provider,
  ProviderListModelsParams,
  ProviderMode,
  Resources as ProtocolResources,
  Teammate,
  TeammateChatSettings,
  TeammateIdParams
} from "@noldova/teamrun.protocol";
import { DialogTokens, SelectComponent } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { AutomationDialogComponent } from "../../../../src/app/components/automation-dialog/automation-dialog.component";
import { AutomationStart } from "../../../../src/app/enums/automation-start";
import { AutomationStoreService } from "../../../../src/app/services/automation-store.service";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { DialogActionsFixture } from "../../../fixtures/dialog-actions.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SelectChoices } from "../../../fixtures/select-choices.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("AutomationDialogComponent", () => {
  const now = new Date(2026, 11, 28, 18, 24).getTime();
  const modes = [new ProviderMode("read", "Read only", null, false, true), new ProviderMode("ask", "Ask first", null, false, false, false, true),
    new ProviderMode("edit", "Edit files", null, false, false, true), new ProviderMode("all", "Full access", null, true)];
  const home = new Provider("a2", "claude", "Home", "/profiles/home", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
  const teammateOf = (id: string, name: string, providerId: string, mode: string | null, temporary: boolean = false): Teammate =>
    new Teammate(id, name, null, providerId, Harness.Provider, null, null, id === "ada" ? "2" : "1", "t", null, mode, null, [], false, [], true, null, temporary);
  const chatOf = (id: string, projectId: string | null, organizationChat: OrganizationChat | null = null): Chat =>
    new Chat(id, projectId, `Chat ${id}`, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false, null, organizationChat);
  const chats = [chatOf("c1", "p1"), chatOf("c2", null), chatOf("c3", null).withArchive(new ChatArchive(SampleData.timestamp, SampleData.timestamp, false)),
    chatOf("c4", null, new OrganizationChat("o1", "ben")), chatOf("c5", null, new OrganizationChat("o1", "ada"))];
  const daily = new AutomationTime(AutomationRepeat.Daily, "07:30", null, [], null);
  const ruleOf = (time: AutomationTime | null, watch: AutomationWatch | null = null, mode: string | null = null, chatId: string | null = null): AutomationRule =>
    new AutomationRule("Morning check", "ada", null, chatId, "Look at what is new.", mode, time, watch);
  const savedOf = (rule: AutomationRule): Automation =>
    new Automation("x1", rule, true, null, null, null, null, new AutomationModeLevel("claude", rule.mode, 1));
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<AutomationDialogComponent>;
  let closes: number;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const find = <T extends HTMLElement>(name: string): T => {
    const found = element().querySelector<T>(`.nol-teamrun-${name}`);
    if (Object.isNull(found))
      throw new Error(`The form shows no ${name}.`);
    return found;
  };
  const textOf = (name: string): string | null => element().querySelector<HTMLElement>(`.nol-teamrun-${name}`)?.innerText.replace(/\s+/gu, " ").trim() ?? null;
  const select = (name: string): SelectComponent => fixture.debugElement.query(By.css(`.nol-teamrun-automation-${name}`)).injector.get(SelectComponent);
  const titles = (name: string): string[] => SelectChoices.optionsOf(select(name).options()).map(t => t.title);
  const choose = async (name: string, value: string): Promise<void> => {
    select(name).valueChange.emit(value);
    await settle();
  };
  const start = async (kind: AutomationStart): Promise<void> => {
    find(kind === AutomationStart.Time ? "automation-at-time" : "automation-on-github").querySelector("input")?.click();
    await settle();
  };
  const type = async (name: string, text: string): Promise<void> => {
    const input = find<HTMLInputElement | HTMLTextAreaElement>(`automation-${name}`);
    input.value = text;
    input.dispatchEvent(new Event("input"));
    await settle();
  };
  const fill = async (): Promise<void> => {
    await type("text", " Look at what is new. ");
    await type("name", " Morning check ");
  };
  const save = async (): Promise<void> => {
    find<HTMLButtonElement>("save").click();
    await settle();
  };
  const problems = (): string[] => [...element().querySelectorAll<HTMLElement>(".nol-teamrun-automation-problem")].map(t => t.innerText.trim());
  const sent = (): AutomationSaveParams | null => {
    const parameters = context.allParametersOf(MethodName.AutomationSave).at(-1);
    return Object.isUndefined(parameters) ? null : AutomationSaveParams.fromJson(parameters);
  };
  const create = async (automation: Automation | null = null, configure: (context: FakeWindowPartContext, data: TeammateFixture) => void = () => undefined): Promise<void> => {
    vi.setSystemTime(now);
    context = SampleData.createContext()
      .answer(MethodName.AutomationList, () => new AutomationsPayload([], [], false).toJson())
      .answer(MethodName.AutomationSave, () => new AutomationsPayload([], [], false).toJson())
      .answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), home.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "a1"
        ? SampleData.catalog([], true, false, null, false, modes, "ask") : SampleData.catalog([], true, false, null, false, modes.slice(0, 1)))
      .answer(MethodName.ChatListArchived, () => new ChatListPart(chats.filter(t => t.isArchived), null).toJson())
      .answer(MethodName.ChatList, t => chats.filter(u => !u.isArchived && u.projectId === ChatListParams.fromJson(t).projectId).map(u => u.toJson()))
      .answer(MethodName.TeammateChatSettingsList, t => TeammateIdParams.fromJson(t).teammateId !== "ada" ? []
        : chats.map(u => new TeammateChatSettings(u.id, u.title, u.id === "c1" ? "all" : null, u.id === "c2" ? new ChatMemberSettings(null, null, null, "a2") : null).toJson()))
      .answerModule("git.status", () => new GitStatus("main", null, null, [], false, "f", null,
        new GitRemote("origin", "github.com", "ada/notes", RemoteTransport.Https)).toJson());
    const data = new TeammateFixture(context);
    data.teammates = [teammateOf("ada", "Ada", "a1", "edit"), teammateOf("ben", "Ben", "a1", null), teammateOf("cy", "Cy", "gone", null),
      teammateOf("tmp", "Helper", "a1", null, true)];
    configure(context, data);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, AutomationStoreService,
      { provide: DialogTokens.titleId, useValue: "nol-teamrun-dialog-title" }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    fixture = TestBed.createComponent(AutomationDialogComponent);
    fixture.componentRef.setInput("store", store);
    fixture.componentRef.setInput("automations", TestBed.inject(AutomationStoreService));
    fixture.componentRef.setInput("automation", automation);
    closes = 0;
    fixture.componentInstance.closed.subscribe(() => closes++);
    fixture.autoDetectChanges();
    await settle();
  };

  afterEach(() => {
    ChatStoreService.release(context);
    vi.useRealTimers();
  });

  it("starts a new one with the teammate used last, every weekday at nine, and says in words what it does and when it runs next", async () => {
    await create();

    expect(textOf("dialog-title") ?? element().querySelector(".nol-dialog-title")?.textContent).toBe(Resources.addAutomationLabel);
    expect([select("teammate").value(), select("repeat").value(), find<HTMLInputElement>("automation-time").value]).toEqual(["ada", "Weekdays", "09:00"]);
    expect(titles("teammate")).toEqual(["Ada", "Ben", "Cy"]);
    expect(textOf("automation-sentence")?.replaceAll("\u202f", " ")).toBe("Every weekday at 9:00 AM, Ada does this:");
    expect(textOf("automation-next")?.replaceAll("\u202f", " ")).toMatch(/^Next: Tue, Dec 29, 9:00 AM\. /u);
    expect(problems()).toEqual([]);
  });

  it("says beside each field what is missing once Save is pressed, puts the focus on the first, and saves nothing", async () => {
    await create();
    await choose("repeat", AutomationRepeat.Once);
    await save();

    expect(problems()).toEqual([Resources.automationTextMissing, Resources.automationNameMissing, Resources.automationDateMissing]);
    expect(document.activeElement).toBe(find("automation-text"));
    expect([...element().querySelectorAll("[aria-invalid='true']")].map(t => document.getElementById(t.getAttribute("aria-describedby") ?? "")?.innerText.trim()))
      .toEqual(problems());
    await fill();
    await type("date", "2026-12-28");
    expect(problems()).toEqual([Resources.automationDatePassed]);
    await type("time", "");
    expect(problems()).toEqual([Resources.automationTimeMissing]);
    expect(textOf("automation-sentence")).toBe("At a time you choose, Ada does this:");
    expect([sent(), closes]).toEqual([null, 0]);
  });

  it("says at once what is wrong in a filled field, and nothing of an empty one before Save", async () => {
    await create();
    await type("text", "x".repeat(ProtocolResources.maximumAutomationTextLength + 1));
    await type("name", "a@b");
    for (const day of element().querySelectorAll<HTMLButtonElement>(".nol-teamrun-automation-day[aria-pressed='true']"))
      day.click();
    await settle();
    expect(problems()).toEqual([ProtocolResources.automationTextTooLong, ProtocolResources.automationNameInvalid, Resources.automationDaysMissing]);

    await fill();
    await save();
    expect(document.activeElement).toBe(element().querySelector(".nol-teamrun-automation-day"));
    await choose("repeat", AutomationRepeat.Hours);
    for (const hours of ["0", "169", "1.5", ""]) {
      await type("hours", hours);
      expect(problems()).toEqual([Resources.automationHoursWrong]);
    }
    await type("hours", "168");
    expect(problems()).toEqual([]);
    await start(AutomationStart.GitHub);
    await type("repository", "notes");
    expect(problems()).toEqual([ProtocolResources.automationRepositoryInvalid]);
    await type("repository", " ");
    expect(problems()).toEqual([Resources.automationRepositoryMissing]);
    expect(textOf("automation-sentence")).toBe("When a check fails on your pull requests in a repository, Ada does this:");
  });

  it("asks for a teammate when there is none", async () => {
    await create(null, (_, data) => {
      data.teammates = [];
    });
    await fill();
    await save();

    expect([problems(), sent()]).toEqual([[Resources.automationTeammateMissing], null]);
    expect(titles("mode")).toEqual([Resources.formatAutomationOwnMode(Resources.automationSomeTeammate, null)]);
    expect(textOf("automation-sentence")).toContain("a teammate does this:");
  });

  it("asks for another teammate in place of one that is gone, and puts the focus on the choice", async () => {
    await create(savedOf(ruleOf(daily, null, "ask")), (_, data) => {
      data.teammates = data.teammates.filter(t => t.id !== "ada");
    });
    await save();

    expect([problems(), sent()]).toEqual([[Resources.automationTeammateUnchosen], null]);
    expect(find("automation-teammate").contains(document.activeElement)).toBe(true);
    await choose("teammate", "cy");
    expect(problems()).toEqual([]);
    await save();
    expect([sent()?.rule.teammateId, sent()?.rule.mode]).toEqual(["cy", null]);
  });

  it("says that the chosen time has passed when it passes while the form is open", async () => {
    const clock = new FakeClock(now);
    TestBed.overrideProvider(ClockService, { useValue: clock });
    await create();
    await choose("repeat", AutomationRepeat.Once);
    await type("date", "2026-12-28");
    await type("time", "18:30");
    expect(problems()).toEqual([]);

    clock.advance(600_000);
    await settle();
    expect(problems()).toEqual([Resources.automationDatePassed]);
    const running = clock.running;
    fixture.destroy();
    expect(clock.running).toBe(running - 1);
  });

  it("reads the time again at Save", async () => {
    await create();
    await fill();
    await choose("repeat", AutomationRepeat.Once);
    await type("date", "2026-12-28");
    await type("time", "18:30");
    vi.setSystemTime(now + 600_000);
    await save();

    expect([problems(), sent()]).toEqual([[Resources.automationDatePassed], null]);
  });

  it("saves the teammate's own mode by its name, and that of the chosen chat only once it is read", async () => {
    const late = new DeferredResponse();
    await create(savedOf(ruleOf(daily, null, "edit", "c1")), t => t.answer(MethodName.TeammateChatSettingsList, () => late.promise));
    const isHeld = find<HTMLButtonElement>("save").disabled;
    expect([select("mode").value(), titles("mode"), select("mode").disabled(), document.getElementById(select("mode").describedBy() ?? "")?.innerText])
      .toEqual(["edit", ["Edit files"], true, Resources.automationModeHeld]);
    find<HTMLFormElement>("form").requestSubmit();
    await settle();
    expect([isHeld, sent()]).toEqual([true, null]);

    late.resolve([new TeammateChatSettings("c1", "Chat c1", "all", null).toJson()]);
    await Wait.until(() => expect(find<HTMLButtonElement>("save").disabled).toBe(false));
    expect([select("mode").value(), titles("mode"), select("mode").disabled(), textOf("automation-mode-held"), textOf("automation-warning")])
      .toEqual(["edit", ["Full access, as Ada has now", "Read only", "Ask first", "Edit files"], false, null, null]);
    await save();
    expect(sent()?.rule.mode).toBe("edit");
    await choose("mode", "");
    expect(textOf("automation-warning")).toBe(Resources.automationUnrestrictedWarning);
    await save();
    expect(sent()?.rule.mode).toBe("all");
    await choose("chat", "");
    await save();
    expect(sent()?.rule.mode).toBe("edit");
  });

  it("says that the chats can't be read, and saves none of them but its own", async () => {
    await create(savedOf(ruleOf(daily, null, "all", "c1")), t => t.fail(MethodName.TeammateChatSettingsList, "unread"));
    expect([titles("mode"), select("mode").disabled(), textOf("automation-mode-held"), textOf("automation-warning")])
      .toEqual([["Full access"], true, Resources.automationModeHeld, Resources.automationUnrestrictedWarning]);
    expect([problems(), select("chat").describedBy()]).toEqual([[Resources.automationChatsUnread], find("automation-problem").id]);
    await save();
    expect([sent(), find("automation-chat").contains(document.activeElement)]).toEqual([null, true]);

    await choose("chat", "");
    expect([select("mode").value(), select("mode").disabled(), textOf("automation-mode-held")]).toEqual(["all", false, null]);
    await choose("mode", "");
    await save();
    expect([sent()?.rule.chatId, sent()?.rule.mode]).toEqual([null, "edit"]);
  });

  it("holds the choice of a mode, also with none saved, while the chosen chat isn't read", async () => {
    await create(savedOf(ruleOf(daily, null, null, "c1")), t => t.fail(MethodName.TeammateChatSettingsList, "unread"));
    await save();

    expect([titles("mode"), select("mode").disabled(), sent()]).toEqual([["As Ada has now"], true, null]);
  });

  it("shows and saves the mode a reply gets in a chat that follows the provider's default one, and in one whose mode is no longer offered", async () => {
    await create(null, t => t.answer(MethodName.TeammateChatSettingsList, () => [new TeammateChatSettings("c1", "Chat c1", null, null, true).toJson(),
      new TeammateChatSettings("c2", "Chat c2", "gone", null).toJson(), new TeammateChatSettings("c5", "Chat c5", "edit", null, true).toJson()]));
    await fill();
    const seen: (string | null | undefined)[] = [];
    for (const chat of ["c1", "c2", "c5"]) {
      await choose("chat", chat);
      await save();
      seen.push(titles("mode")[0], sent()?.rule.mode);
    }

    expect(seen).toEqual(["Ask first, as Ada has now", "ask", "Edit files, as Ada has now", "edit", "Edit files, as Ada has now", "edit"]);
  });

  it("saves a trimmed new one with its project and time, and closes", async () => {
    await create();
    await fill();
    await choose("project", "p1");
    await choose("mode", "ask");
    element().querySelectorAll<HTMLButtonElement>(".nol-teamrun-automation-day")[6]?.click();
    element().querySelectorAll<HTMLButtonElement>(".nol-teamrun-automation-day")[0]?.click();
    await settle();
    await type("time", "10:15");
    await save();

    expect(sent()?.toJson()).toEqual(new AutomationSaveParams(null, new AutomationRule("Morning check", "ada", "p1", null, "Look at what is new.", "ask",
      new AutomationTime(AutomationRepeat.Weekdays, "10:15", null, [0, 2, 3, 4, 5], null), null), null,
      new AutomationModeLevel(SampleData.provider.kind, "ask", 1)).toJson());
    expect(closes).toBe(1);
  });

  it("saves each kind of time with only what it needs", async () => {
    await create();
    await fill();
    const rules: (AutomationTime | null | undefined)[] = [];
    for (const repeat of [AutomationRepeat.Once, AutomationRepeat.Hours, AutomationRepeat.Daily]) {
      await choose("repeat", repeat);
      if (repeat === AutomationRepeat.Once)
        await type("date", "2026-12-30");
      await save();
      rules.push(sent()?.rule.time);
    }

    expect(rules).toEqual([new AutomationTime(AutomationRepeat.Once, "09:00", "2026-12-30", [], null),
      new AutomationTime(AutomationRepeat.Hours, null, null, [], Resources.automationDefaultHours), new AutomationTime(AutomationRepeat.Daily, "09:00", null, [], null)]);
  });

  it("starts on GitHub in the project's repository, or a typed one", async () => {
    await create();
    await fill();
    await choose("project", "p1");
    await start(AutomationStart.GitHub);
    await Wait.until(() => expect(find<HTMLInputElement>("automation-repository").value).toBe("ada/notes"));
    expect(textOf("automation-sentence")).toBe("When a check fails on your pull requests in ada/notes, Ada does this:");
    await choose("event", AutomationEventKind.Commented);
    find("automation-mine").querySelector("input")?.click();
    await type("repository", " ada/plans ");
    await save();

    expect(sent()?.rule.watch).toEqual(new AutomationWatch(AutomationEventKind.Commented, "ada/plans", false));
    expect(sent()?.rule.time).toBeNull();
    await start(AutomationStart.Time);
    expect(textOf("automation-next")).not.toBeNull();
  });

  it("offers the chats the teammate is in, but no archived one and no other teammate's own, and shows the chosen one's project", async () => {
    await create();
    await fill();
    await choose("project", "p1");
    expect(titles("chat")).toEqual([Resources.automationOwnChatLabel, "Chat c1", "Chat c2", "Chat c5"]);
    await choose("chat", "c2");
    expect([select("project").value(), select("project").disabled()]).toEqual(["", true]);
    await choose("chat", "c1");
    expect(select("project").value()).toBe("p1");
    await save();
    expect([sent()?.rule.chatId, sent()?.rule.projectId]).toEqual(["c1", null]);

    await choose("teammate", "ben");
    expect([select("chat").value(), titles("chat")]).toEqual(["", [Resources.automationOwnChatLabel]]);
  });

  it("offers only modes below the one the teammate has in the chosen chat, and warns of one in which it asks nothing", async () => {
    await create();
    expect([titles("mode"), textOf("automation-warning")]).toEqual([["Edit files, as Ada has now", "Read only", "Ask first"], null]);
    await choose("chat", "c1");
    expect([titles("mode"), textOf("automation-warning")])
      .toEqual([["Full access, as Ada has now", "Read only", "Ask first", "Edit files"], Resources.automationUnrestrictedWarning]);
    expect(select("mode").describedBy()).toBe(find("automation-warning").id);
    await choose("mode", "ask");
    expect([textOf("automation-warning"), document.getElementById(select("mode").describedBy() ?? "")?.innerText]).toEqual([null, Resources.automationModeHint]);
    await choose("chat", "c2");
    await Wait.until(() => expect(titles("mode")).toEqual(["As Ada has now", "ask", "Read only"]));
    expect(textOf("automation-warning")).toBe(Resources.automationUnknownModeWarning);
    await choose("teammate", "cy");
    expect([select("mode").value(), titles("mode"), textOf("automation-warning"), find<HTMLButtonElement>("save").disabled]).toEqual(["", ["As Cy has now"], null, false]);
  });

  it("says beside Save, outside what scrolls, that the chosen mode runs without asking, from where the fields start", async () => {
    await create();
    expect([textOf("automation-footer-note"), find("save").getAttribute("aria-describedby")]).toEqual([null, null]);
    await choose("chat", "c1");
    const [note, cancel, warning] = [find("automation-footer-note"), find("cancel").getBoundingClientRect(), find("automation-warning").getBoundingClientRect()];
    const box = note.getBoundingClientRect();

    expect([note.innerText.trim(), Object.isNull(note.closest(".nol-dialog-body")), find("save").getAttribute("aria-describedby")])
      .toEqual([Resources.automationRunsUnasked, true, note.id]);
    expect([Math.abs(box.left - warning.left) < 1, box.right <= cancel.left, Math.abs(box.top + box.bottom - cancel.top - cancel.bottom) < 2]).toEqual([true, true, true]);
    await choose("mode", "edit");
    expect(textOf("automation-footer-note")).toBeNull();
  });

  it("warns of a provider that has no permission modes", async () => {
    await create(null, t => t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([])));

    expect([titles("mode"), textOf("automation-warning")]).toEqual([["As Ada has now"], Resources.formatAutomationWithoutModes("Work")]);
  });

  it("holds Save while the modes are read, and shows those of the teammate chosen last", async () => {
    const late = new DeferredResponse();
    await create(null, t => t.answer(MethodName.ProviderModelCatalog, u => ProviderListModelsParams.fromJson(u).providerId === "a1" ? late.promise
      : SampleData.catalog([], true, false, null, false, modes.slice(0, 1), "read")));
    await fill();
    const isHeld = find<HTMLButtonElement>("save").disabled;
    find<HTMLFormElement>("form").requestSubmit();
    await settle();
    expect([isHeld, sent()]).toEqual([true, null]);

    await choose("chat", "c2");
    await Wait.until(() => expect(find<HTMLButtonElement>("save").disabled).toBe(false));
    late.resolve(SampleData.catalog([], true, false, null, false, modes, "ask"));
    await settle();
    expect(titles("mode")).toEqual(["Read only, as Ada has now"]);
  });

  it("opens a saved one as it is, keeps its mode, and saves under its id", async () => {
    await create(savedOf(ruleOf(daily, null, "ask")));
    expect([element().querySelector(".nol-dialog-title")?.textContent, find<HTMLInputElement>("automation-name").value, find<HTMLTextAreaElement>("automation-text").value,
      select("repeat").value(), find<HTMLInputElement>("automation-time").value, select("mode").value()])
      .toEqual([Resources.editAutomationLabel, "Morning check", "Look at what is new.", "Daily", "07:30", "ask"]);
    await save();

    expect(sent()?.toJson()).toEqual(new AutomationSaveParams("x1", ruleOf(daily, null, "ask"), new AutomationModeLevel("claude", "ask", 1),
      new AutomationModeLevel(SampleData.provider.kind, "ask", 1)).toJson());
  });

  it("opens a saved one with its own weekdays", async () => {
    await create(savedOf(ruleOf(new AutomationTime(AutomationRepeat.Weekdays, "07:30", null, [0, 3], null))));

    expect([...element().querySelectorAll<HTMLElement>(".nol-teamrun-automation-day[aria-pressed='true']")].map(t => t.innerText.trim())).toEqual(["Wed", "Sun"]);
  });

  it("keeps what is chosen and written when a value or an event isn't its own", async () => {
    await create();
    await type("name", "Morning check");
    await choose("repeat", "Never");
    fixture.debugElement.query(By.css(".nol-teamrun-automation-name")).triggerEventHandler("input", new Event("input"));
    await settle();
    expect([select("repeat").value(), find<HTMLInputElement>("automation-name").value]).toEqual(["Weekdays", "Morning check"]);

    await start(AutomationStart.GitHub);
    await choose("event", "Never");
    expect(select("event").value()).toBe(AutomationEventKind.CheckFailed);
  });

  it("shows a saved mode that is the teammate's own as such, and keeps one the teammate no longer may have", async () => {
    await create(savedOf(ruleOf(daily, null, "edit")));
    expect([select("mode").value(), titles("mode")]).toEqual(["", ["Edit files, as Ada has now", "Read only", "Ask first"]]);
    fixture.componentRef.setInput("automation", savedOf(ruleOf(daily, null, "all")));
    await settle();

    expect([select("mode").value(), titles("mode"), textOf("automation-warning")])
      .toEqual(["all", ["Edit files, as Ada has now", "Full access", "Read only", "Ask first"], Resources.automationUnrestrictedWarning]);
  });

  it("opens a saved one that starts on GitHub or writes into a chat no longer offered", async () => {
    const watch = new AutomationWatch(AutomationEventKind.IssueOpened, "ada/notes", false);
    await create(savedOf(ruleOf(null, watch, null, "c3")));

    expect([find<HTMLInputElement>("automation-repository").value, select("event").value(), select("chat").value(), titles("chat")])
      .toEqual(["ada/notes", "IssueOpened", "c3", [Resources.automationOwnChatLabel, "Chat c1", "Chat c2", "Chat c3", "Chat c5"]]);
    await save();
    expect(sent()?.rule).toEqual(ruleOf(null, watch, "edit", "c3"));
  });

  it("sends the mode it shows with a new one: the teammate's own, a chosen one, and none where the provider is gone", async () => {
    await create();
    await fill();
    await save();
    const shown = [sent()?.shownMode];
    await choose("mode", "read");
    await save();
    shown.push(sent()?.shownMode);
    await choose("teammate", "cy");
    await save();
    shown.push(sent()?.shownMode);

    const { kind } = SampleData.provider;
    expect(shown).toEqual([new AutomationModeLevel(kind, "edit", 2), new AutomationModeLevel(kind, "read", 0), null]);
  });

  it("names the mode it can't read, the teammate's own or that of the chosen chat, as one of which TeamRun can't tell what it allows", async () => {
    await create(null, t => t.fail(MethodName.ProviderModelCatalog, "It can't be read."));
    await fill();
    await save();
    const shown = [sent()?.shownMode];
    await choose("chat", "c1");
    await save();
    shown.push(sent()?.shownMode);

    const { kind } = SampleData.provider;
    expect(shown).toEqual([new AutomationModeLevel(kind, "edit", null), new AutomationModeLevel(kind, "all", null)]);
  });

  it("says why a save was refused and stays open, also while one runs", async () => {
    const late = new DeferredResponse();
    await create(null, t => t.answer(MethodName.AutomationSave, () => late.promise));
    await fill();
    await save();
    find<HTMLFormElement>("form").requestSubmit();
    find<HTMLButtonElement>("cancel").click();
    fixture.debugElement.query(By.css("nol-dialog")).triggerEventHandler("dismissed");
    expect([find<HTMLButtonElement>("save").disabled, context.count(MethodName.AutomationSave), closes]).toEqual([true, 1, 0]);

    late.resolve(new AutomationsPayload([], [], false).toJson());
    await settle();
    context.fail(MethodName.AutomationSave, "There are too many.");
    await save();
    expect([textOf("dialog-error"), closes]).toEqual(["There are too many.", 1]);
    find<HTMLButtonElement>("cancel").click();
    expect(closes).toBe(2);
  });

  it("drops the chats and the repository of a choice changed meanwhile", async () => {
    const [chatsRead, status] = [new DeferredResponse(), new DeferredResponse()];
    await create(null, t => t.answer(MethodName.TeammateChatSettingsList, u => TeammateIdParams.fromJson(u).teammateId === "ada" ? chatsRead.promise : [])
      .answerModule("git.status", () => status.promise));
    await start(AutomationStart.GitHub);
    await choose("project", "p1");
    await choose("project", "");
    await choose("teammate", "ben");
    chatsRead.resolve([new TeammateChatSettings("c1", "Chat c1", null, null).toJson()]);
    status.resolve(new GitStatus("main", null, null, [], false, "f", null, new GitRemote("origin", "github.com", "ada/notes", RemoteTransport.Https)).toJson());
    await settle();

    expect([titles("chat"), find<HTMLInputElement>("automation-repository").value]).toEqual([[Resources.automationOwnChatLabel], ""]);
  });

  it("writes every kind of time in words", () => {
    const words = (time: AutomationTime): string => Resources.formatAutomationEvery(time, () => "nine", () => "the day");
    const weekdays = (...days: readonly number[]): AutomationTime => new AutomationTime(AutomationRepeat.Weekdays, "09:00", null, days, null);

    expect([new AutomationTime(AutomationRepeat.Hours, null, null, [], 1), new AutomationTime(AutomationRepeat.Hours, null, null, [], 4),
      new AutomationTime(AutomationRepeat.Once, "09:00", "2026-12-30", [], null), daily, weekdays(0, 1, 2, 3, 4, 5, 6), weekdays(1, 2, 3, 4, 5), weekdays(0),
      weekdays(0, 2, 4)].map(words))
      .toEqual(["hour", "4 hours", "the day", "day at nine", "day at nine", "weekday at nine", "Sunday at nine", "Tuesday, Thursday and Sunday at nine"]);
  });

  describe.each(ThemeCase.every)("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(async () => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      await create();
      await save();
    });

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("puts Cancel before Save, each message under its field from the field's start, and cuts nothing at any width", async () => {
      DialogActionsFixture.expectCloseThenPrimary(element(), ".nol-teamrun-save");
      const faults: string[] = [];
      for (const width of [320, 400, 640]) {
        element().style.width = `${width}px`;
        element().style.display = "block";
        await settle();
        const body = PartReads.elementOf(element().querySelector(".nol-dialog-body"));
        if (body.scrollWidth > body.clientWidth)
          faults.push(`${width}: the form is ${body.scrollWidth - body.clientWidth} px too wide`);
        for (const message of element().querySelectorAll<HTMLElement>(".nol-teamrun-automation-problem")) {
          const [box, control] = [message.getBoundingClientRect(), message.previousElementSibling?.getBoundingClientRect()];
          if (Object.isUndefined(control) || box.top < control.bottom || Math.abs(box.left - control.left) > 1 || box.height === 0)
            faults.push(`${width}: ${message.innerText} is not under its field`);
        }
      }
      element().style.removeProperty("width");
      element().style.removeProperty("display");

      expect(faults).toEqual([]);
    });
  });

  it("is reached whole by keyboard, named for a screen reader, seen under forced colors and fits at 200% zoom", async () => {
    await create();

    expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
    expect(AccessibilityFixture.expectNamed(element())).toBeGreaterThan(0);
    await AccessibilityFixture.expectVisibleForcedAsync(element());
    await AccessibilityFixture.expectFitsZoomedAsync(element(), settle);
  });
});
