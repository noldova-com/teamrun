/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval, ApprovalStatus, Chat, ChatListParams, Department, DetailKind, EventName, Harness, LimitPool, Message, MessageAuthor, MessagePageParams,
  MessageSender, MessageSendingPayload, MessageStatus, MethodName, NodeType, Organization, OrganizationChat, OrganizationLayoutSaveParams, OrganizationParent, PlanUsage,
  PlanWindow, PlanWindowName, Teammate, TeammateIdParams, TeammateLastReply, TeammatePlacement, TeammateWork
} from "@noldova/teamrun.protocol";
import { DefaultTheme, SelectComponent, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { OrganizationViewComponent } from "../../../../src/app/components/organization-view/organization-view.component";
import { FlowFrame } from "../../../../src/app/models/flow-frame";
import { FlowPoint } from "../../../../src/app/models/flow-point";
import { OrganizationLayout } from "../../../../src/app/models/organization-layout";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { OrganizationFlowService } from "../../../../src/app/services/organization-flow.service";
import { OrganizationLayoutService } from "../../../../src/app/services/organization-layout.service";
import { OrganizationStoreService } from "../../../../src/app/services/organization-store.service";
import { TeammateStatusStoreService } from "../../../../src/app/services/teammate-status-store.service";
import { Resources } from "../../../../src/resources";
import { CheckedLabel } from "../../../fixtures/checked-label.fixture";
import { DialogBackdrop } from "../../../fixtures/dialog-backdrop.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FlowLine } from "../../../fixtures/flow-line.fixture";
import { NarrowChatHeights } from "../../../fixtures/narrow-chat-heights.fixture";
import { NarrowedViewCase } from "../../../fixtures/narrowed-view-case.fixture";
import { OrganizationChats } from "../../../fixtures/organization-chats.fixture";
import { PartReadError } from "../../../fixtures/part-read-error.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RecordedRequest } from "../../../fixtures/recorded-request.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SurfaceLookCase } from "../../../fixtures/surface-look-case.fixture";
import { TabHost } from "../../../fixtures/tab-host.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { UpdatedDocument } from "../../../fixtures/updated-document.fixture";
import { UsageFillCase } from "../../../fixtures/usage-fill-case.fixture";
import { ViewSizeCase } from "../../../fixtures/view-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationViewComponent", () => {
  let context: FakeWindowPartContext;
  let active: WritableSignal<boolean>;
  let fixture: ComponentFixture<OrganizationViewComponent>;
  let organization: Organization;
  let saves: JsonValue[];

  const sample = SampleData.organizationOf([
    new Department("design", "Design", "department", OrganizationParent.person, "alice", 0, "c", "u"),
    new Department("build", "Build", "department", OrganizationParent.person, null, 1, "c", "u"),
    new Department("ui", "UI", "department", OrganizationParent.department("design"), "reviewer", 0, "c", "u")
  ], [new TeammatePlacement("alice", OrganizationParent.department("design"), 0), new TeammatePlacement("bob", OrganizationParent.department("design"), 1),
    new TeammatePlacement("offline", OrganizationParent.department("build"), 0),
    new TeammatePlacement("reviewer", OrganizationParent.department("ui"), 0)]);
  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const all = (selector: string, root: ParentNode = element()): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(selector)];
  const one = (selector: string, root: ParentNode = element()): HTMLElement => {
    const found = root.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new PartReadError(`Nothing matches ${selector}.`);
    return found;
  };
  const texts = (selector: string, root: ParentNode = element()): string[] => all(selector, root).map(t => t.textContent?.trim() ?? "");
  const department = (name: string): HTMLElement => {
    const found = all("nol-teamrun-organization-department").find(t => t.querySelector(":scope > .department .department-name")?.textContent?.trim() === name);
    if (Object.isUndefined(found))
      throw new PartReadError(`No department is named ${name}.`);
    return found;
  };
  const own = (view: HTMLElement, selector: string): HTMLElement[] => all(`:scope > ${selector}`, view);
  const reportsOf = (view: HTMLElement): string[] => [...own(view, ".reports").flatMap(t => texts(":scope > .report > .self .name", t)),
    ...own(view, ".kids").flatMap(t => texts(":scope > .kid > .self .name", t))];
  const unitsOf = (view: HTMLElement): HTMLElement[] => own(view, ".kids").flatMap(t => all(":scope > nol-teamrun-organization-department", t))
    .filter(t => own(t, ".department").length > 0);
  const shape = (view: HTMLElement): unknown[] => [
    texts(":scope > .department .department-name", view)[0],
    texts(":scope > .department .department-count", view)[0],
    texts(":scope > .department .department-summary", view)[0],
    own(view, ".leader").map(t => t.querySelector(".name")?.textContent?.trim()),
    reportsOf(view),
    unitsOf(view).map(shape),
    texts(":scope > .hidden", view)
  ];
  const menuItems = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
  const menuItem = (label: string): HTMLButtonElement => {
    const found = menuItems().find(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() === label);
    if (Object.isUndefined(found))
      throw new PartReadError(`No menu item reads ${label}.`);
    return found;
  };
  const openMenu = async (trigger: HTMLElement): Promise<void> => {
    trigger.click();
    await Wait.until(() => expect(menuItems().length).toBeGreaterThan(0));
  };
  const closeMenu = async (): Promise<void> => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await Wait.until(() => expect(menuItems()).toEqual([]));
  };
  const card = (name: string): HTMLElement => {
    const found = all("nol-teamrun-organization-card").find(t => t.querySelector(".name")?.textContent?.trim() === name);
    if (Object.isUndefined(found))
      throw new PartReadError(`No card is named ${name}.`);
    return found;
  };
  const shows = (name: string): string[] => [...texts(".status", card(name)), ...texts(".usage", card(name)), ...texts(".model", card(name))];
  const checks = (): CheckedLabel[] => menuItems().map(t => new CheckedLabel(t.querySelector(".nol-menu-item-label")?.textContent?.trim() ?? null, t.getAttribute("aria-checked")));
  const tree = (): unknown[] => unitsOf(one(".chart .tree")).map(shape);
  const reports = (): string[] => reportsOf(one(".chart .tree"));
  const measuredAsync = async (): Promise<void> => {
    await Wait.until(() => {
      const canvas = one(".chart > nol-canvas");
      const zoom = new DOMMatrixReadOnly(getComputedStyle(one(".chart .nol-canvas-plane")).transform).a;
      const view = one(".chart .nol-canvas-map-view");
      AppearanceFixture.expectPixels(Number(view.getAttribute("width")) * zoom, canvas.clientWidth);
      AppearanceFixture.expectPixels(Number(view.getAttribute("height")) * zoom, canvas.clientHeight);
    });
  };
  const fittedAsync = async (): Promise<void> => {
    await Wait.until(() => expect(new DOMMatrixReadOnly(getComputedStyle(one(".chart .nol-canvas-plane")).transform).e).toBeGreaterThan(0));
  };
  const actualSize = async (): Promise<void> => {
    await Wait.until(async () => {
      one(".chart .nol-canvas-actual").click();
      await fixture.whenStable();
      expect(texts(".chart .nol-canvas-zoom")).toEqual(["100%"]);
    });
  };
  const create = async (configure: (context: FakeWindowPartContext) => void = () => undefined, showsDepartments: boolean = true): Promise<void> => {
    organization = sample;
    saves = [];
    context = SampleData.createContext()
      .answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.OrganizationChatOpen, t => {
        const teammateId = OrganizationChat.fromJson(t).teammateId;
        return new Chat(`org-${teammateId}`, null, teammateId, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false,
          null, new OrganizationChat("my-organization", teammateId)).toJson();
      })
      .answer(MethodName.OrganizationLayoutSave, t => {
        saves.push(OrganizationLayoutSaveParams.fromJson(t).layout);
        return null;
      });
    const data = new TeammateFixture(context);
    data.teammates.push(data.reviewer);
    active = signal(true);
    configure(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, { provide: WindowPartTokens.activeDocument, useValue: active.asReadonly() }] });
    fixture = TestBed.createComponent(OrganizationViewComponent);
    element().style.width = "100rem";
    element().style.height = "76rem";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(context.count(MethodName.OrganizationList)).toBe(1));
    if (showsDepartments)
      await Wait.until(() => expect(context.count(MethodName.OrganizationLayoutRead)).toBe(1));
  };
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const asked = new Message("q1", "c9", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp);
  const forwarded = new Message("q2", "c9", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp, [],
    null, null, [], new MessageSender("c8", "reviewer", "Code Reviewer"));
  const answer = (id: string, to: Message, teammateId: string, status: MessageStatus): Message => {
    const at = SampleData.timestamp;
    const open = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval].includes(status);
    return new Message(id, "c9", 1, MessageAuthor.Provider, to.id, status, [], SampleData.provenance, at, status === MessageStatus.Pending ? null : at,
      open ? null : at, [], teammateId, teammateId);
  };
  const flow = async (...messages: readonly Message[]): Promise<void> => {
    for (const message of messages)
      context.emit(EventName.MessageUpdated, message.toJson());
  };
  const lines = (): HTMLElement[] => FlowLine.all(one(".nol-teamrun-flow-overlay"));
  const line = (): HTMLElement => Required.of(lines().at(0));
  const routes = (): string[] => FlowLine.stagesOf(one(".nol-teamrun-flow-overlay"));
  const end = async (selector: string): Promise<void> => {
    one(`.nol-teamrun-flow-overlay ${selector}`).dispatchEvent(new AnimationEvent("animationend"));
  };
  const swatches = ["blue", "teal", "green", "amber", "orange", "red", "magenta", "purple"];
  const opaque = (view: Element | null): string => {
    const paint = Object.isNull(view) ? "rgb(0, 0, 0)" : getComputedStyle(view).backgroundColor;
    return Object.isNull(view) || !/^rgba\(.*, 0\)$|^transparent$/u.test(paint) ? paint : opaque(view.parentElement);
  };
  const channels = (color: string): number[] => (color.match(/\d+(\.\d+)?/gu) ?? []).slice(0, 3).map(t => Number(t));
  const writingContrast = (): number => {
    const dots = getComputedStyle(one(".nol-teamrun-flow-overlay .dots"));
    const background = opaque(one(".chart .tree"));
    const opacity = Number.parseFloat(dots.opacity);
    const seen = channels(FlowLine.colorOf(line())).map((t, i) => Math.round(t * opacity + (channels(background).at(i) ?? 0) * (1 - opacity)));
    return AppearanceFixture.contrast(`rgb(${seen.join(", ")})`, background);
  };
  const holdFlows = (): void => {
    TestBed.overrideProvider(ClockService, { useValue: new FakeClock(Date.parse("2026-09-10T08:05:00.000Z")) });
    const still = document.createElement("style");
    still.textContent = ".nol-teamrun-flow-overlay path, .nol-teamrun-flow-overlay .dots, .nol-teamrun-flow-overlay .pulse, .nol-teamrun-flow-overlay .glow { animation-play-state: paused; }";
    document.head.append(still);
    onTestFinished(() => still.remove());
  };
  const createTeal = async (): Promise<string> => {
    holdFlows();
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    await create(() => {
      organization = new Organization("my-organization", "My organization", null, 0, SampleData.timestamp, SampleData.timestamp,
        [SampleData.departmentType, new NodeType("team", "Team", "groups", "teal", SampleData.timestamp, SampleData.timestamp)],
        sample.departments.map(t => t.id === "design" ? new Department("design", "Design", "team", OrganizationParent.person, "alice", 0, "c", "u") : t), sample.placements);
    });
    const probe = document.createElement("span");
    probe.style.color = "var(--nol-swatch-teal)";
    element().append(probe);
    const teal = getComputedStyle(probe).color;
    probe.remove();
    return teal;
  };

  beforeEach(() => page.viewport(1600, 1300));

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    AppearanceFixture.reset();
    TeammateStatusStoreService.release(context);
    OrganizationFlowService.release(context);
    OrganizationLayoutService.release(context);
    OrganizationStoreService.release(context);
    ChatStoreService.release(context);
  });

  it("shows you at the root, then each department in order with its count, leader, members in placement order and the departments nested in it", async () => {
    await create();

    await Wait.until(() => {
      expect([texts(".top .title"), texts(".top .headcount"), texts(".owner .name"), texts(".owner .role"), one(".chart > nol-canvas").getAttribute("aria-label"),
        all(".chart [nolCanvasItem]").filter(t => t.matches(".owner, .department, nol-teamrun-organization-card")).length])
        .toEqual([["My organization"], ["4 teammates · 3 units"], ["You"], ["Owner · 2 direct reports"], "Organization structure", 8]);
      expect(tree()).toEqual([
        ["Design", "2", "2 idle", ["Alice"], ["Bob"], [["UI", "1", "1 idle", ["Code Reviewer"], [], [], []]], []],
        ["Build", "1", "1 can't work", [], ["Offline"], [], []]
      ]);
      expect(texts(".role", department("Design"))).toEqual(["Review"]);
    });
  });

  it("names the organization its document instance names in its title, and follows a rename", async () => {
    const second = new Organization("o2", "Second", null, 1, "c", "u", [SampleData.departmentType], [], []);
    await create(context => context.answer(MethodName.OrganizationList, () => [organization.toJson(), second.toJson()]));
    await Wait.until(() => expect(texts(".top .title")).toEqual(["My organization"]));

    fixture.componentRef.setInput("instance", "o2");
    await Wait.until(() => expect(texts(".top .title")).toEqual(["Second"]));
    context.emit(EventName.OrganizationChanged, new Organization("o2", "Studio", null, 1, "c", "u2", [SampleData.departmentType], [], []).toJson());

    await Wait.until(() => expect(texts(".top .title")).toEqual(["Studio"]));
  });

  it("names its document after the organization once it is read and after each rename, and never after one it doesn't show", async () => {
    let fails = true;
    await create(context => context.answer(MethodName.OrganizationList, () => {
      if (fails)
        throw new RuntimeRequestException(FailureCode.Internal, "The database is locked.");
      return [organization.toJson()];
    }), false);
    await Wait.until(() => expect(texts(".failure .error")).toHaveLength(1));
    const unread = context.updates.length;

    fails = false;
    one(".failure button").click();
    await Wait.until(() => expect(context.updates).toHaveLength(1));
    context.emit(EventName.OrganizationChanged, new Organization("o2", "Other", null, 1, "c", "u", [SampleData.departmentType], [], []).toJson());
    await fixture.whenStable();
    const other = context.updates.length;
    context.emit(EventName.OrganizationChanged, new Organization("my-organization", "Studio", null, 0, SampleData.timestamp, "u2", [SampleData.departmentType],
      sample.departments, sample.placements).toJson());

    await Wait.until(() => expect(context.updates).toHaveLength(2));
    expect([unread, other, context.updates])
      .toEqual([0, 1, [new UpdatedDocument(Resources.organizationDocumentName, "my-organization", { title: "My organization" }),
      new UpdatedDocument(Resources.organizationDocumentName, "my-organization", { title: "Studio" })]]);
  });

  it("marks its organization in view while its document is the active one or is touched, and gives up only its own mark when another is active or it closes", async () => {
    await create();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.organizationInView()).toBe("my-organization"));

    active.set(false);
    await Wait.until(() => expect(store.organizationInView()).toBeNull());
    element().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    const touched = store.organizationInView();
    store.showOrganization("o2", true);
    active.set(true);
    await Wait.until(() => expect(store.organizationInView()).toBe("my-organization"));
    store.showOrganization("o2", true);
    active.set(false);
    await fixture.whenStable();
    const other = store.organizationInView();
    one(".top .edit").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    const focused = store.organizationInView();
    fixture.destroy();

    expect([touched, other, focused, store.organizationInView()]).toEqual(["my-organization", "o2", "my-organization", null]);
  });

  it("gives up its mark once another tab hides it, with its change detection off", async () => {
    await create();
    const store = ChatStoreService.of(context);
    fixture.destroy();
    const tab = TabHost.open(OrganizationViewComponent);
    await Wait.until(() => expect(store.organizationInView()).toBe("my-organization"));

    active.set(false);
    tab.componentInstance.conceal();

    await Wait.until(() => expect(store.organizationInView()).toBeNull());
    tab.destroy();
  });

  it("shows the organization its document instance names, with its own layout, and only that organization's changes", async () => {
    const second = new Organization("o2", "Second", null, 1, "c", "u", [SampleData.departmentType], [new Department("ops", "Ops", "department", OrganizationParent.person, null, 0, "c", "u")],
      [new TeammatePlacement("alice", OrganizationParent.department("ops"), 0)]);
    const names = (): (string | undefined)[] => all(".chart .tree > .kids > nol-teamrun-organization-department").map(t => texts(":scope > .department .department-name", t)[0]);
    await create(context => context.answer(MethodName.OrganizationList, () => [organization.toJson(), second.toJson()]));
    await Wait.until(() => expect(names()).toEqual(["Design", "Build"]));

    fixture.componentRef.setInput("instance", "o2");
    await Wait.until(() => expect(names()).toContain("Ops"));
    await Wait.until(() => expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.OrganizationLayoutRead)).map(t => t.parameters))
      .toEqual([{ organizationId: "my-organization" }, { organizationId: "o2" }]));
    context.emit(EventName.OrganizationChanged, SampleData.organizationOf([], []).toJson());
    await fixture.whenStable();

    expect(names()).toEqual(["Ops"]);
  });

  it("follows each change to the organization as it comes, the teammates placed under you as your direct reports, and none once no one is placed", async () => {
    await create();
    const underYou = (ids: readonly string[]): TeammatePlacement[] => ids.map((t, i) => new TeammatePlacement(t, OrganizationParent.person, i));
    context.emit(EventName.OrganizationChanged, SampleData.organizationOf([new Department("build", "Build", "department", OrganizationParent.person, "offline", 0, "c", "u")],
      [new TeammatePlacement("offline", OrganizationParent.department("build"), 0), ...underYou(["alice", "bob", "reviewer"])]).toJson());

    await Wait.until(() => expect([tree(), reports(), texts(".owner .role")]).toEqual([[["Build", "1", "1 can't work", ["Offline"], [], [], []]], ["Alice", "Bob", "Code Reviewer"],
      ["Owner · 4 direct reports"]]));

    context.emit(EventName.OrganizationChanged, SampleData.organizationOf([new Department("build", "Build", "department", OrganizationParent.person, "offline", 0, "c", "u"),
      new Department("lab", "Lab", "department", OrganizationParent.teammate("bob"), "reviewer", 0, "c", "u")], [new TeammatePlacement("offline", OrganizationParent.department("build"), 0),
      ...underYou(["bob"]), new TeammatePlacement("reviewer", OrganizationParent.department("lab"), 0)]).toJson());
    await Wait.until(() => expect(texts(".owner .role")).toEqual(["Owner · 2 direct reports"]));
    context.emit(EventName.OrganizationChanged, SampleData.organizationOf([], []).toJson());

    await Wait.until(() => expect([tree(), reports(), texts(".top .headcount"), texts(".owner .role")]).toEqual([[], [], ["0 teammates · 0 units"],
      ["Owner · 0 direct reports"]]));
  });

  it("counts as your direct reports the members of a unit with no leader under you and the leader of a unit inside it, but not that leader's members", async () => {
    await create(() => {
      organization = SampleData.organizationOf([new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u"),
        new Department("ui", "UI", "department", OrganizationParent.department("design"), "reviewer", 0, "c", "u")],
        [new TeammatePlacement("alice", OrganizationParent.department("design"), 0), new TeammatePlacement("bob", OrganizationParent.department("design"), 1),
          new TeammatePlacement("reviewer", OrganizationParent.department("ui"), 0), new TeammatePlacement("offline", OrganizationParent.department("ui"), 1)]);
    });

    await Wait.until(() => expect([texts(".top .headcount"), texts(".owner .role")]).toEqual([["4 teammates · 2 units"], ["Owner · 3 direct reports"]]));
  });

  it("leaves a teammate with no placement out of the organization: no card, no direct report and no place in the headcount", async () => {
    await create(() => {
      organization = SampleData.organizationOf([new Department("design", "Design", "department", OrganizationParent.person, "alice", 0, "c", "u")],
        [new TeammatePlacement("alice", OrganizationParent.department("design"), 0), new TeammatePlacement("bob", OrganizationParent.department("design"), 1),
          new TeammatePlacement("reviewer", OrganizationParent.person, 0)]);
    });

    await Wait.until(() => expect([texts(".top .headcount"), reports(), texts(".chart nol-teamrun-organization-card .name").includes("Offline"), texts(".owner .role")])
      .toEqual([["3 teammates · 1 unit"], ["Code Reviewer"], false, ["Owner · 2 direct reports"]]));
  });

  it("shows the teammates placed in no department under you as your direct reports, first, with no group of their own, and no teammate the organization doesn't hold, so the headcount and the To choices count what the tree shows", async () => {
    await create(() => {
      organization = SampleData.organizationOf([new Department("design", "Design", "department", OrganizationParent.person, "alice", 0, "c", "u"),
        new Department("build", "Build", "department", OrganizationParent.person, null, 1, "c", "u")],
        [new TeammatePlacement("alice", OrganizationParent.department("design"), 0), new TeammatePlacement("bob", OrganizationParent.department("design"), 1),
          new TeammatePlacement("reviewer", OrganizationParent.person, 0)]);
    });

    await Wait.until(() => expect([texts(".top .headcount"), reports(), tree(), all(".chart nol-teamrun-organization-card").length, texts(".owner .role"),
      all(".chart *").filter(t => t.children.length === 0 && t.textContent?.includes("No department")).length]).toEqual([
      ["3 teammates · 2 units"], ["Code Reviewer"],
      [["Design", "2", "2 idle", ["Alice"], ["Bob"], [], []], ["Build", "0", undefined, [], [], [], []]],
      3, ["Owner · 2 direct reports"], 0
    ]));
    await userEvent.click(one("aside.messages .to-choice .nol-select-button"));
    await Wait.until(() => expect(document.querySelectorAll(".nol-select-option").length).toBeGreaterThan(0));
    const offered = [...document.querySelectorAll<HTMLElement>(".nol-select-option")].map(t => t.textContent?.trim() ?? "");
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(document.querySelectorAll(".nol-select-option")).toHaveLength(0));
    expect(offered).toEqual(expect.arrayContaining(["Code Reviewer"]));
    expect([offered.some(t => t.includes("No department")), offered.includes("Offline")]).toEqual([false, false]);

    one(".top .edit").click();

    await Wait.until(() => expect([all(".chart .tree > .kids > .kid > .self").length, [all(".move-choice", card("Code Reviewer")).length,
      all(".remove", card("Code Reviewer")).length]]).toEqual([1, [1, 0]]));
  });

  it("collapses a department to a count of the leader, members and nested departments' people it hides, keeps that on the server, and opens it again", async () => {
    await create();
    const toggle = (): HTMLElement => one(":scope > .department .department-toggle", department("Design"));

    await Wait.until(() => expect([toggle().getAttribute("aria-expanded"), toggle().getAttribute("aria-label")]).toEqual(["true", "Hide Design's members"]));

    toggle().click();
    await Wait.until(() => expect(saves).toHaveLength(1));

    await Wait.until(() => expect([toggle().getAttribute("aria-expanded"), toggle().getAttribute("aria-label"), shape(department("Design"))])
      .toEqual(["false", "Show Design's members", ["Design", "2", "2 idle", [], [], [], ["3 members hidden"]]]));
    expect(saves[0]).toEqual(expect.objectContaining({ collapsedDepartments: ["design"] }));

    toggle().click();
    await Wait.until(() => expect(saves).toHaveLength(2));

    await Wait.until(() => expect([shape(department("Design"))[3], shape(department("Design"))[4]]).toEqual([["Alice"], ["Bob"]]));
  });

  it("says how many a collapsed department hides: its leader, its members or its nested departments' people, and nothing when no one is there", async () => {
    await create(context => context.answer(MethodName.OrganizationLayoutRead, () => ({ collapsedDepartments: ["ui", "build", "top"] })));

    await Wait.until(() => expect([shape(department("UI")), shape(department("Build"))])
      .toEqual([["UI", "1", "1 idle", [], [], [], ["1 member hidden"]], ["Build", "1", "1 can't work", [], [], [], ["1 member hidden"]]]));

    organization = SampleData.organizationOf([new Department("top", "Top", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("ui", "UI", "department", OrganizationParent.department("top"), "reviewer", 0, "c", "u")],
      [new TeammatePlacement("reviewer", OrganizationParent.department("ui"), 0)]);
    context.emit(EventName.OrganizationChanged, organization.toJson());

    await Wait.until(() => expect(shape(department("Top"))).toEqual(["Top", "0", undefined, [], [], [], ["1 member hidden"]]));

    organization = SampleData.organizationOf([new Department("ui", "UI", "department", OrganizationParent.person, null, 0, "c", "u")], []);
    context.emit(EventName.OrganizationChanged, organization.toJson());

    await Wait.until(() => expect(shape(department("UI"))).toEqual(["UI", "0", undefined, [], [], [], []]));
  });

  it("says when the organization can't be read, and reads it again on Retry", async () => {
    let fails = true;
    await create(context => context.answer(MethodName.OrganizationList, () => {
      if (fails)
        throw new RuntimeRequestException(FailureCode.Internal, "The database is locked.");
      return [sample.toJson()];
    }), false);
    await Wait.until(() => expect(texts(".failure .error")).toHaveLength(1));

    expect(one(".failure .error").getAttribute("role")).toBe("alert");

    fails = false;
    one(".failure button").click();
    await Wait.until(() => expect(texts(".failure .error")).toEqual([]));

    await Wait.until(() => expect(tree()).toHaveLength(2));
  });

  it("switches what every card shows from Cards show, and keeps it on the server", async () => {
    await create(context => context.answer(MethodName.PlanUsageList, () =>
      [new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, 40, null)], "2026-10-22T09:00:00.000Z").toJson()]));

    await Wait.until(() => expect([shows("Alice"), shows("Bob")]).toEqual([["Idle"], ["Idle"]]));

    await openMenu(one(".top .cards-show"));
    expect(checks()).toEqual([new CheckedLabel("Status", "true"), new CheckedLabel("Current activity", "true"), new CheckedLabel("Usage today", "false"),
      new CheckedLabel("Last message", "false"), new CheckedLabel("Model and effort", "false"), new CheckedLabel("Git branch", "false"),
      new CheckedLabel("Pull requests", "false"), new CheckedLabel("Documents", "false"), new CheckedLabel("Artifacts", "false"),
      new CheckedLabel("Clear every card's own choice", null)]);
    expect(menuItem("Clear every card's own choice").getAttribute("aria-disabled")).toBe("true");
    menuItem("Usage today").click();
    await Wait.until(() => expect(saves).toHaveLength(1));
    await closeMenu();
    await openMenu(one(".top .cards-show"));
    menuItem("Model and effort").click();
    await Wait.until(() => expect(saves).toHaveLength(2));

    await Wait.until(() => expect([shows("Alice"), shows("Bob")]).toEqual([["Idle", "40%", "gpt-5 · high"], ["Idle", "40%"]]));
    expect([one(".usage", card("Alice")).getAttribute("role"), one(".usage", card("Alice")).getAttribute("aria-valuenow")]).toEqual(["meter", "0.4"]);
    const refused = new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, 97, null)], "2026-10-22T10:00:00.000Z", null, true);
    context.emit(EventName.PlanUsageUpdated, refused.toJson());
    await Wait.until(() => expect([texts(".status", card("Alice")), texts(".usage-stop", card("Alice")), texts(".usage", card("Alice"))])
      .toEqual([["Usage limit"], [], []]));
    const left = new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, 40, null)], "2026-10-22T11:00:00.000Z");
    context.emit(EventName.PlanUsageUpdated, left.toJson());
    await Wait.until(() => expect(shows("Alice")[1]).toBe("40%"));
    expect(saves[1])
      .toEqual(expect.objectContaining({ cardsShow: { Status: true, Now: true, Usage: true, Last: false, Model: true, Git: false, PullRequests: false, Documents: false,
      Artifacts: false } }));
  });

  it("shows a teammate's work on its card only while a work field is on, and reads it only then", async () => {
    await create();
    await Wait.until(() => expect(all("nol-teamrun-organization-card")).toHaveLength(4));

    expect([all("nol-teamrun-teammate-work"), context.count(MethodName.TeammateWorkRead)]).toEqual([[], 0]);

    context.answer(MethodName.TeammateWorkRead, t => new TeammateWork(TeammateIdParams.fromJson(t).teammateId, null, [], []).toJson());
    await openMenu(one(".top .cards-show"));
    menuItem("Git branch").click();
    await Wait.until(() => expect(saves).toHaveLength(1));

    await Wait.until(() => expect(texts("[data-field=Git] .work-muted", card("Alice"))).toEqual(["The Git module isn't installed"]));
    const cards = all("nol-teamrun-organization-card").length;
    expect([cards, all("nol-teamrun-teammate-work").length, context.count(MethodName.TeammateWorkRead), saves[0]])
      .toEqual([4, cards, cards, expect.objectContaining({ cardsShow: expect.objectContaining({ Git: true }) })]);
  });

  it("shows no usage on a card whose provider's plan has no window with a percent, such as an unlimited one", async () => {
    await create(context => context.answer(MethodName.PlanUsageList, () =>
      [new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, null, null, null, null, true)], "2026-10-22T09:00:00.000Z").toJson()]));

    await openMenu(one(".top .cards-show"));
    menuItem("Usage today").click();
    await Wait.until(() => expect([saves.length, ChatStoreService.of(context).planUsageOf("codex", "a1", null)?.windows.length]).toEqual([1, 1]));
    await fixture.whenStable();

    expect([shows("Alice"), shows("Bob"), all(".usage")]).toEqual([["Idle"], ["Idle"], []]);
  });

  it("says on each card what its teammate runs now, the earliest first with for how long and how many more, ticking each second, and names the reply that waits, after a dot that waits, while one does", async () => {
    const clock = new FakeClock(Date.parse("2026-09-10T08:05:00.000Z"));
    TestBed.overrideProvider(ClockService, { useValue: clock });
    const reply = (id: string, chatId: string, started: string, status: MessageStatus): Message =>
      new Message(id, chatId, 1, MessageAuthor.Provider, null, status, [], SampleData.provenance, started, started,
        status === MessageStatus.Running || status === MessageStatus.AwaitingApproval ? null : started, [], "alice", "alice");
    const now = (name: string): string[] => [...texts(".now-icon", card(name)), ...[...card(name).querySelectorAll(".now-dot [role='img']")].map(t => t.getAttribute("aria-label") ?? ""),
      ...texts(".now-text", card(name)), ...texts(".now-for", card(name))];
    await create();
    await Wait.until(() => expect([now("Alice"), now("Offline"), clock.running]).toEqual([["pause_circle", "Nothing running"], ["pause_circle", "Its provider was deleted"], 0]));
    context.emit(EventName.MessageCreated, reply("r1", "c9", "2026-09-10T08:04:30.000Z", MessageStatus.Running).toJson());
    await Wait.until(() => expect(now("Alice")).toEqual(["Working", "Replying", "30 s"]));
    context.emit(EventName.MessageCreated, reply("r2", "c1", "2026-09-10T08:04:20.000Z", MessageStatus.Running).toJson());
    await Wait.until(() => expect(now("Alice")).toEqual(["Working", "First", "40 s +1"]));
    clock.advance(Resources.clockIntervalMilliseconds);
    await Wait.until(() => expect([now("Alice"), clock.intervals]).toEqual([["Working", "First", "41 s +1"], [Resources.clockIntervalMilliseconds]]));
    context.emit(EventName.MessageUpdated, reply("r1", "c9", "2026-09-10T08:04:30.000Z", MessageStatus.AwaitingApproval).toJson());
    await Wait.until(() => expect(now("Alice")).toEqual(["Waiting for you", "Replying", "31 s +1"]));
    context.emit(EventName.MessageUpdated, reply("r1", "c9", "2026-09-10T08:04:30.000Z", MessageStatus.Running).toJson());
    await Wait.until(() => expect(now("Alice")).toEqual(["Working", "First", "41 s +1"]));
    context.emit(EventName.MessageUpdated, reply("r2", "c1", "2026-09-10T08:04:20.000Z", MessageStatus.AwaitingApproval).toJson());
    await Wait.until(() => expect(now("Alice")).toEqual(["Waiting for you", "First", "41 s +1"]));
    context.emit(EventName.MessageUpdated, reply("r1", "c9", "2026-09-10T08:04:30.000Z", MessageStatus.Completed).toJson());
    context.emit(EventName.MessageUpdated, reply("r2", "c1", "2026-09-10T08:04:20.000Z", MessageStatus.Completed).toJson());

    await Wait.until(() => expect([now("Alice"), clock.running]).toEqual([["pause_circle", "Nothing running"], 0]));
    expect(card("Alice").querySelector(".now-icon")?.getAttribute("aria-hidden")).toBe("true");

    context.emit(EventName.MessageCreated, reply("r3", "c1", "2026-09-10T08:04:00.000Z", MessageStatus.Running).toJson());
    await openMenu(one(".tune", card("Alice")));
    menuItem("Current activity").click();
    await Wait.until(() => expect(saves).toHaveLength(1));

    await Wait.until(() => expect([all(".now", card("Alice")), now("Bob"), clock.running]).toEqual([[], ["pause_circle", "Nothing running"], 0]));
  });

  it("names no waiting chat on a teammate's card while the default teammate's reply in its Organization chat still runs with an open request", async () => {
    const reply = new Message("r1", OrganizationChats.alice.id, 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null);
    await create(t => t.answer(MethodName.ChatList, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [OrganizationChats.alice.toJson()] : []));
    const { id, kind, nativeKind, summary, options, createdAt } = SampleData.approval;
    const open = new Approval(id, "r1", kind, nativeKind, summary, null, options, ApprovalStatus.Pending, null, createdAt, null);
    const before = [...texts(".now-text", card("Alice")), shows("Alice").at(0)];
    context.emit(EventName.MessageCreated, reply.toJson());
    context.emit(EventName.ApprovalCreated, open.toJson());
    await Wait.until(() => expect(ChatStoreService.of(context).pendingApprovalsIn(OrganizationChats.alice.id)).toHaveLength(1));
    await fixture.whenStable();

    expect([...texts(".now-text", card("Alice")), shows("Alice").at(0)]).toEqual(before);
  });

  it("waits on a teammate's card and in its folded department while the default teammate's reply asks in its Organization chat", async () => {
    const reply = (status: MessageStatus): Message => new Message("r1", OrganizationChats.alice.id, 1, MessageAuthor.Provider, null, status, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null);
    const summary = (): string[] => texts(":scope > .department .department-summary", department("Design"));
    const now = (): string[] => [...texts(".now-text", card("Alice")), ...texts(".now-for", card("Alice"))];
    await create(t => t.answer(MethodName.ChatList, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [OrganizationChats.alice.toJson()] : []));
    const before = [shows("Alice").at(0), ...summary()];

    context.emit(EventName.MessageCreated, reply(MessageStatus.AwaitingApproval).toJson());
    await Wait.until(() => expect([shows("Alice").at(0), ...summary()]).toEqual(["Waiting for you", "1 waiting for you · 1 idle"]));
    expect(now()).toEqual(["Organization · Alice"]);
    one(":scope > .department .department-toggle", department("Design")).click();
    await Wait.until(() => expect(own(department("Design"), ".hidden")).toHaveLength(1));
    const folded = summary();
    context.emit(EventName.MessageUpdated, reply(MessageStatus.Running).toJson());
    await Wait.until(() => expect(summary()).toEqual(["2 idle"]));

    expect([before, folded]).toEqual([["Idle", "2 idle"], ["1 waiting for you · 1 idle"]]);
  });

  it("says on a card the last thing its teammate said, in at most two lines, and follows each reply it finishes", async () => {
    const said = "Linux passes; macOS and Windows are still running, and the review waits on both of them before it starts again tonight.";
    await create(context => context
      .answer(MethodName.OrganizationLayoutRead, () => ({ cardsShow: { Last: true } }))
      .answer(MethodName.TeammateLastReplyList, () => [new TeammateLastReply("alice", "c1", "r0", said, SampleData.timestamp).toJson()]));
    card("Alice").style.width = "12rem";
    await Wait.until(() => expect(texts(".last", card("Alice"))).toEqual([said]));
    const before = texts(".last", card("Bob"));
    context.emit(EventName.MessageUpdated, new Message("r1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, "Done: the header.")], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [],
      "bob", "bob").toJson());
    const height = AppearanceFixture.measureLook("line-label");

    await Wait.until(() => expect([before, texts(".last", card("Bob"))]).toEqual([[], ["Done: the header."]]));
    await Wait.until(() => {
      const last = one(".last", card("Alice"));
      AppearanceFixture.expectPixels(last.getBoundingClientRect().height, 2 * height);
      expect([getComputedStyle(last).webkitLineClamp, last.scrollHeight > last.clientHeight]).toEqual(["2", true]);
    });
  });

  it("says the last thing a teammate said as plain text, without the Markdown it was written in", async () => {
    await create(context => context
      .answer(MethodName.OrganizationLayoutRead, () => ({ cardsShow: { Last: true } }))
      .answer(MethodName.TeammateLastReplyList, () => [new TeammateLastReply("alice", "c1", "r0", "**Development**\n- Ran `npm test` on [Linux](https://example.com)",
        SampleData.timestamp).toJson()]));

    await Wait.until(() => expect(one(".last", card("Alice")).textContent).toBe("Development\nRan npm test on Linux"));
  });

  it("lets a card choose its own fields over every card's, until it or every card's choice is cleared", async () => {
    await create(context => context.answer(MethodName.OrganizationLayoutRead, () => ({ cardsShow: { Model: true } })));
    const tune = (name: string): HTMLElement => one(".tune", card(name));

    await Wait.until(() => expect([shows("Alice"), tune("Alice").getAttribute("aria-label")]).toEqual([["gpt-5 · high"], "Choose what Alice's card shows and where Alice works"]));

    await openMenu(tune("Alice"));
    expect(menuItem("Use what every card shows").getAttribute("aria-disabled")).toBe("true");
    menuItem("Model and effort").click();
    await Wait.until(() => expect(saves).toHaveLength(1));
    await closeMenu();

    await Wait.until(() => expect([shows("Alice"), shows("Code Reviewer")]).toEqual([[], []]));

    await openMenu(tune("Alice"));
    menuItem("Use what every card shows").click();
    await Wait.until(() => expect(saves).toHaveLength(2));
    await closeMenu();

    await Wait.until(() => expect(shows("Alice")).toEqual(["gpt-5 · high"]));

    await openMenu(tune("Alice"));
    menuItem("Model and effort").click();
    await Wait.until(() => expect(saves).toHaveLength(3));
    await closeMenu();
    await openMenu(one(".top .cards-show"));
    menuItem("Clear every card's own choice").click();
    await Wait.until(() => expect(saves).toHaveLength(4));

    await Wait.until(() => expect([shows("Alice"), saves[3]]).toEqual([["gpt-5 · high"], expect.objectContaining({ cards: {} })]));
  });

  it("switches the structure into editing and back from the header, without keeping it on the server", async () => {
    await create();
    const edit = (): HTMLElement => one(".top .edit");
    const looks = (): unknown[] => [edit().textContent?.trim(), edit().classList.contains("nol-button-secondary"), edit().getAttribute("aria-pressed")];
    await Wait.until(() => expect(looks()).toEqual(["account_treeEdit structure", true, "false"]));

    edit().click();
    await Wait.until(() => expect(looks()).toEqual(["account_treeDone editing", false, "true"]));
    edit().click();

    await Wait.until(() => expect(looks()).toEqual(["account_treeEdit structure", true, "false"]));
    await fixture.whenStable();
    expect(saves).toEqual([]);
  });

  it("draws a message on the Tree while it is written, a pulse once sent, then a glow on its receiver, and fades an answer that stops", async () => {
    holdFlows();
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    await create();
    await flow(asked, answer("r0", asked, "nobody", MessageStatus.Pending), answer("r1", asked, "bob", MessageStatus.Pending));
    await Wait.until(() => expect(routes()).toEqual(["writing"]));
    const dotted = getComputedStyle(one(".nol-teamrun-flow-overlay .dots"));
    expect([Number.parseFloat(dotted.opacity), dotted.backgroundImage, dotted.animationIterationCount])
      .toEqual([1, expect.stringMatching(/^radial-gradient\(/u), "infinite"]);
    await flow(answer("r1", asked, "bob", MessageStatus.Running));
    await Wait.until(() => expect([routes(), all(".nol-teamrun-flow-overlay .pulse").length]).toEqual([["sent", "writing"], 1]));
    await end(".pulse");
    await Wait.until(() => expect([routes(), all(".nol-teamrun-flow-overlay .glow").length]).toEqual([["writing"], 1]));
    await end(".glow");
    await flow(answer("r1", asked, "bob", MessageStatus.Failed));
    await Wait.until(() => expect(routes()).toEqual(["abandoned"]));
    await end("path.abandoned");

    await Wait.until(() => expect([routes(), all(".nol-teamrun-flow-overlay span")]).toEqual([[], []]));
  });

  it("draws a message to a unit's people in the unit type's colour, and one to a unit whose type has none in the accent colour", async () => {
    const teal = await createTeal();
    await flow(asked, answer("r1", asked, "bob", MessageStatus.Pending), answer("r2", asked, "alice", MessageStatus.Pending),
      answer("r3", asked, "offline", MessageStatus.Pending));

    await Wait.until(() => expect(lines().map(t => FlowLine.colorOf(t)))
      .toEqual([teal, teal, AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "accent")]));
    expect(teal).not.toBe(AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "accent"));
  });

  it("draws a reply from a unit's people back to you in the colour of the unit it comes from, and one from a unit whose type has none in the accent colour", async () => {
    const teal = await createTeal();
    await flow(asked, answer("r1", asked, "bob", MessageStatus.Running), answer("r2", asked, "alice", MessageStatus.Running),
      answer("r3", asked, "offline", MessageStatus.Running));

    await Wait.until(() => expect(lines().filter(t => t.matches(".writing")).map(t => FlowLine.colorOf(t)))
      .toEqual([teal, teal, AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "accent")]));
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("draws a message being written in the default theme's %s mode at 3:1 or more against the Tree's background", async mode => {
    AppearanceFixture.apply(DefaultTheme.theme, mode);
    await create();
    await flow(asked, answer("r1", asked, "bob", MessageStatus.Pending));
    await Wait.until(() => expect(routes()).toEqual(["writing"]));

    expect(FlowLine.colorOf(line())).toBe(AppearanceFixture.readColor(DefaultTheme.theme, mode, "accent"));
    expect(writingContrast()).toBeGreaterThanOrEqual(3);
  });

  it.each([ThemeMode.Light, ThemeMode.Dark].flatMap(t => swatches.map((u): [ThemeMode, string] => [t, u])))(
    "draws a message being written in the default theme's %s mode from a unit whose own color is %s at 3:1 or more against the Tree's background", async (mode, swatch) => {
      holdFlows();
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await create(() => {
        organization = new Organization("my-organization", "My organization", null, 0, SampleData.timestamp, SampleData.timestamp,
          [SampleData.departmentType, new NodeType("team", "Team", "groups", "teal", SampleData.timestamp, SampleData.timestamp)],
          sample.departments.map(t => t.id === "design" ? new Department("design", "Design", "team", OrganizationParent.person, "alice", 0, "c", "u", swatch)
            : t),
          sample.placements);
      });
      await flow(asked, answer("r1", asked, "bob", MessageStatus.Pending));
      await Wait.until(() => expect(routes()).toEqual(["writing"]));
      const probe = document.createElement("span");
      probe.style.color = `var(--nol-swatch-${swatch})`;
      element().append(probe);
      const own = getComputedStyle(probe).color;
      probe.remove();

      expect(FlowLine.colorOf(line())).toBe(own);
      expect(writingContrast()).toBeGreaterThanOrEqual(3);
    });

  it("draws a teammate's send from its start to the teammate of the Organization chat it goes to, from its card up to the middle of its head's edge above it, and none to a chat with no Organization teammate or one the window doesn't know", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    const organizationChat = new Chat("org-alice", null, "alice", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false,
      null, new OrganizationChat("my-organization", "alice"));
    const plain = new Chat("plain", null, "Plain", SampleData.timestamp, SampleData.timestamp);
    await create(t => t.answer(MethodName.ChatList, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [organizationChat.toJson(), plain.toJson()] : []));
    await Wait.until(() => expect(ChatStoreService.of(context).conversation("plain")).not.toBeNull());
    const sending = async (sendId: string, toChatId: string): Promise<void> => {
      context.emit(EventName.MessageSending, new MessageSendingPayload(sendId, "c7", "bob", toChatId).toJson());
      await fixture.whenStable();
    };
    await sending("s1", "plain");
    await sending("s2", "nowhere");
    const none = routes();
    await sending("s3", "org-alice");

    expect(none).toEqual([]);
    await Wait.until(() => {
      const tree = one(".tree");
      const area = tree.getBoundingClientRect();
      const scale = area.width / FlowFrame.layoutWidthOf(tree);
      const local = (box: DOMRect): DOMRect => new DOMRect((box.left - area.left) / scale, (box.top - area.top) / scale, box.width / scale, box.height / scale);
      const bob = local(one("[data-flow-node=bob]").getBoundingClientRect());
      const alice = local(one("[data-flow-node=alice]").getBoundingClientRect());
      const points = FlowLine.pointsOf(line());
      expect([routes(), FlowLine.isAt(points.at(0), bob.left + bob.width / 2, bob.top), FlowLine.isAt(points.at(-1), alice.left + alice.width / 2, alice.bottom),
        bob.top - alice.bottom > 0]).toEqual([["writing"], true, true, true]);
    });
  });

  it("draws a send from a card that renders after it starts, and draws it again from where the card moves while the tree keeps its size", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    const organizationChat = new Chat("org-reviewer", null, "reviewer", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false,
      false, null, new OrganizationChat("my-organization", "reviewer"));
    await create(t => t.answer(MethodName.ChatList, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [organizationChat.toJson()] : []));
    await Wait.until(() => expect(ChatStoreService.of(context).conversation("org-reviewer")).not.toBeNull());
    const placed = (bob: boolean, designIndex: number): Organization => SampleData.organizationOf([
      new Department("design", "Design", "department", OrganizationParent.person, "alice", designIndex, "c", "u"),
      new Department("build", "Build", "department", OrganizationParent.person, null, 1 - designIndex, "c", "u"),
      new Department("ui", "UI", "department", OrganizationParent.department("design"), "reviewer", 0, "c", "u")
    ], [new TeammatePlacement("alice", OrganizationParent.department("design"), 0), new TeammatePlacement("offline", OrganizationParent.department("build"), 0),
      new TeammatePlacement("reviewer", OrganizationParent.department("ui"), 0), ...bob ? [new TeammatePlacement("bob", OrganizationParent.department("design"), 1)] : []]);
    const change = async (next: Organization): Promise<void> => {
      context.emit(EventName.OrganizationChanged, next.toJson());
      await Wait.until(() => expect(texts(".chart .tree > .kids > nol-teamrun-organization-department > .department .department-name"))
        .toEqual(next.departmentsUnder(OrganizationParent.person).map(t => t.name)));
      await Wait.until(() => expect(all("nol-teamrun-organization-card").length).toBe(next.placements.length));
    };
    const fromBob = (): boolean => {
      const tree = one(".tree");
      const area = tree.getBoundingClientRect();
      const scale = area.width / FlowFrame.layoutWidthOf(tree);
      const bob = one("[data-flow-node=bob]").getBoundingClientRect();
      return FlowLine.isAt(FlowLine.pointsOf(line()).at(0), (bob.left - area.left + bob.width / 2) / scale, (bob.top - area.top) / scale);
    };
    await change(placed(false, 0));
    context.emit(EventName.MessageSending, new MessageSendingPayload("s1", "c7", "bob", "org-reviewer").toJson());
    await fixture.whenStable();
    const before = routes();
    await change(placed(true, 0));
    await Wait.until(() => expect([routes(), fromBob()]).toEqual([["writing"], true]));
    const size = one(".tree").getBoundingClientRect();
    await change(placed(true, 1));

    expect(before).toEqual([]);
    await Wait.until(() => {
      const moved = one(".tree").getBoundingClientRect();
      expect([[moved.width, moved.height], fromBob()]).toEqual([[size.width, size.height], true]);
    });
  });

  it.each([false, true])("draws a lead's message to each of its several reports from the lead's card down to that report, and a report's message to another " +
    "from its sender, with a unit under the lead: %s", async withUnit => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    const chats = ["bob", "offline", "reviewer"].map(t => new Chat(`org-${t}`, null, t, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null,
      false, [], false, false, null, new OrganizationChat("my-organization", t)));
    await create(t => t.answer(MethodName.ChatList, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? chats.map(v => v.toJson()) : []));
    await Wait.until(() => expect(ChatStoreService.of(context).conversation("org-reviewer")).not.toBeNull());
    const units = withUnit ? [new Department("ops", "Ops", "department", OrganizationParent.teammate("alice"), null, 0, "c", "u")] : [];
    context.emit(EventName.OrganizationChanged, SampleData.organizationOf(units, [new TeammatePlacement("alice", OrganizationParent.person, 0),
      new TeammatePlacement("bob", OrganizationParent.teammate("alice"), 0), new TeammatePlacement("offline", OrganizationParent.teammate("alice"), 1),
      new TeammatePlacement("reviewer", OrganizationParent.teammate("alice"), 2)]).toJson());
    await Wait.until(() => expect(all("nol-teamrun-organization-card").length).toBe(4));
    const reports = ["bob", "offline", "reviewer"];
    for (const report of reports)
      context.emit(EventName.MessageSending, new MessageSendingPayload(`to-${report}`, "c7", "alice", `org-${report}`).toJson());
    context.emit(EventName.MessageSending, new MessageSendingPayload("between", "c8", "bob", "org-reviewer").toJson());

    await Wait.until(() => {
      const tree = one(".tree");
      const area = tree.getBoundingClientRect();
      const scale = area.width / FlowFrame.layoutWidthOf(tree);
      const local = (key: string): DOMRect => {
        const box = one(`[data-flow-node=${key}]`).getBoundingClientRect();
        return new DOMRect((box.left - area.left) / scale, (box.top - area.top) / scale, box.width / scale, box.height / scale);
      };
      const paths = lines().map(t => FlowLine.pointsOf(t));
      const lead = local("alice");
      const fromLead = paths.slice(0, 3).map((t, i) => {
        const report = local(reports[i] ?? "");
        const start = t.at(0)?.x ?? Number.NaN;
        return [start >= lead.left && start <= lead.right, t.every(u => u.y >= lead.bottom - 0.1), FlowLine.isAt(t.at(-1), report.left + report.width / 2, report.top)];
      });
      const bob = local("bob");
      const reviewer = local("reviewer");
      const between = paths[3] ?? [];

      expect([paths.length, fromLead, FlowLine.isAt(between.at(0), bob.left + bob.width / 2, bob.top),
        FlowLine.isAt(between.at(-1), reviewer.left + reviewer.width / 2, reviewer.top), between.every(t => t.y >= lead.bottom - 0.1)])
        .toEqual([4, [[true, true, true], [true, true, true], [true, true, true]], true, true, true]);
    });
  });

  it("draws no message in the Tree while its setting is off or motion is reduced", async () => {
    const drawn = async (id: string): Promise<string[]> => {
      await flow(asked, answer(id, asked, "alice", MessageStatus.Pending));
      await fixture.whenStable();
      return routes();
    };
    await create(t => t.changeSetting(Resources.organizationMessageFlowSetting, false));
    const off = await drawn("r1");
    context.changeSetting(Resources.organizationMessageFlowSetting, true);
    await flow(asked, answer("r2", asked, "alice", MessageStatus.Pending));
    await Wait.until(() => expect(routes()).toEqual(["writing"]));
    let reduced: string[] = [];
    try {
      await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
      await flow(asked, answer("r3", asked, "alice", MessageStatus.Pending));
      await Wait.until(() => expect(routes()).toEqual([]));
      reduced = await drawn("r4");
    }
    finally {
      await EmulatedMediaFixture.resetAsync();
    }

    expect([off, reduced]).toEqual([[], []]);
  });

  it("ends the messages it can't draw, sent to a collapsed department's member, so the Tree shows none of them once it opens", async () => {
    const clock = new FakeClock(Date.parse("2026-09-10T08:05:00.000Z"));
    TestBed.overrideProvider(ClockService, { useValue: clock });
    await create();
    const flows = OrganizationFlowService.of(context, signal(false), clock, () => null);
    const drawn = (): number => all(".nol-teamrun-flow-overlay path, .nol-teamrun-flow-overlay span").length;
    const sendAndEnd = async (id: string): Promise<number[]> => {
      await flow(asked, answer(id, asked, "bob", MessageStatus.Running), answer(id, asked, "bob", MessageStatus.Completed));
      await Wait.until(() => expect(flows.flows()).toHaveLength(2));
      await fixture.whenStable();
      const shown = [drawn(), flows.flows().length];
      clock.advance(Resources.organizationFlowPulseDuration + Resources.organizationFlowGlowDuration);
      await Wait.until(() => expect(flows.flows()).toHaveLength(0));
      return [...shown, flows.flows().length];
    };
    const toggle = (): HTMLElement => one(":scope > .department .department-toggle", department("Design"));
    toggle().click();
    await Wait.until(() => expect(saves).toHaveLength(1));
    await Wait.until(() => expect(toggle().getAttribute("aria-expanded")).toBe("false"));
    const collapsed = await sendAndEnd("r3");
    toggle().click();
    await Wait.until(() => expect(toggle().getAttribute("aria-expanded")).toBe("true"));
    await Wait.until(() => expect(card("Bob").isConnected).toBe(true));
    await fixture.whenStable();

    expect([collapsed, drawn()]).toEqual([[0, 2, 0], 0]);
  });

  describe("with its messages beside the tree", () => {
    const heading = (): string[] => texts("aside.messages .nol-teamrun-organization-chat-title");

    afterEach(() => AppearanceFixture.reset());

    const select = (): HTMLElement => one("aside.messages .to-choice");
    const optionTexts = (): string[] => [...document.querySelectorAll<HTMLElement>(".nol-select-option")].map(t => t.textContent?.trim() ?? "");
    const pickAsync = async (label: string): Promise<string[]> => {
      await userEvent.click(one(".nol-select-button", select()));
      await Wait.until(() => expect(optionTexts().length).toBeGreaterThan(0));
      const shown = optionTexts();
      const option = [...document.querySelectorAll<HTMLElement>(".nol-select-option")].find(t => t.textContent?.trim() === label);
      if (Object.isUndefined(option))
        throw new PartReadError(`No option reads ${label}.`);
      await userEvent.click(option);
      await Wait.until(() => expect(optionTexts()).toEqual([]));
      return shown;
    };
    const chosenLabel = (): string => one(".nol-select-value", select()).textContent?.trim() ?? "";

    it("says why a send failed and whom it didn't reach once, in the panel, and not in the view's header", async () => {
      const reasons = ["The runtime is busy.", Resources.formatOrganizationMissed(["Alice", "Bob"], true)];
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await create(context => context.answer(MethodName.OrganizationChatOpen, () => Promise.reject(new Error("The runtime is busy."))));

      await userEvent.fill(one("aside.messages nol-teamrun-composer textarea"), "Status?");
      await Wait.until(() => expect(element().querySelector<HTMLButtonElement>("aside.messages .nol-teamrun-composer-send")?.disabled).toBe(false));
      await userEvent.click(one("aside.messages .nol-teamrun-composer-send"));
      await Wait.until(() => expect(texts("aside.messages nol-teamrun-organization-chat [role=alert]")).toEqual(reasons));
      await fixture.whenStable();

      expect([texts("[role=alert]"), texts(".action-error")]).toEqual([reasons, []]);
    });

    it("talks to the first department until a teammate's or a unit's name is chosen, but not by the rest of a card, Enter on it or its own buttons, and keeps that through editing", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await create();
      await Wait.until(() => expect([one("aside.messages").getAttribute("aria-label"), heading()]).toEqual(["Messages", ["Chat with Design"]]));
      expect(["Alice", "Bob"].map(t => [one(".name", card(t)).tagName, one(".name", card(t)).getAttribute("aria-label")]))
        .toEqual([["BUTTON", "Message Alice"], ["BUTTON", "Message Bob"]]);

      await userEvent.click(one(".name", card("Bob")));
      await Wait.until(() => expect(heading()).toEqual(["Chat with Bob"]));
      one(".status", card("Alice")).click();
      card("Alice").focus();
      await userEvent.keyboard("{Enter}");
      await fixture.whenStable();
      const rest = heading();
      one(".name", card("Alice")).focus();
      await userEvent.keyboard("{Enter}");
      await Wait.until(() => expect(heading()).toEqual(["Chat with Alice"]));
      const unitName = [one(":scope > .department .department-name", department("Build")).tagName, all(":scope > .department button", department("Build")).length];
      await userEvent.click(one(":scope > .department .department-name", department("Build")));
      await Wait.until(() => expect([one(":scope > .department .department-name", department("Build")).getAttribute("aria-label"), heading()])
        .toEqual(["Message Build", ["Chat with Build"]]));
      await userEvent.keyboard("{Escape}");
      one(".tune", card("Bob")).click();
      await Wait.until(() => expect(menuItems().length).toBeGreaterThan(0));
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(menuItems()).toEqual([]));
      const tuned = heading();
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("true"));
      card("Code Reviewer").click();
      await userEvent.click(one(":scope > .department .department-name", department("UI")));
      await Wait.until(() => expect([heading(), all(".message").length, all("button.name").length, one(":scope > .department .department-name", department("UI")).tagName])
        .toEqual([[], 0, 0, "SPAN"]));
      one(".top .edit").click();

      await Wait.until(() => expect(heading()).toEqual(["Chat with Build"]));
      expect([unitName, rest, tuned]).toEqual([["BUTTON", 2], ["Chat with Bob"], ["Chat with Build"]]);
    });

    it("chooses a teammate in a nested department too", async () => {
      await create();

      one(".name", card("Code Reviewer")).click();

      await Wait.until(() => expect(heading()).toEqual(["Chat with Code Reviewer"]));
    });

    it("pans the canvas when a card is dragged", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await create();
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      await Wait.until(() => expect(heading()).toEqual(["Chat with Design"]));
      await fittedAsync();
      const before = box(card("Bob"));
      const from = box(one(".status", card("Bob")));
      const to = box(card("Offline"));

      await userEvent.dragAndDrop(one(".status", card("Bob")), card("Offline"));

      await Wait.until(() => {
        const after = box(card("Bob"));
        AppearanceFixture.expectPixels(after.left - before.left, to.left + to.width / 2 - (from.left + from.width / 2));
        AppearanceFixture.expectPixels(after.top - before.top, to.top + to.height / 2 - (from.top + from.height / 2));
      });
      expect(heading()).toEqual(["Chat with Design"]);
    });

    it("offers whom to talk to under To: all leaders, everyone, then each department with its leader and members in the tree's order, and follows the choice", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await create();
      await Wait.until(() => expect([one("aside.messages .to-label").textContent?.trim(), select().querySelector(".nol-select-button")?.getAttribute("aria-label"), chosenLabel()])
        .toEqual(["To", "To, Design (Department)", "Design (Department)"]));

      const offered = await pickAsync("UI (Department)");
      await Wait.until(() => expect([heading(), chosenLabel()]).toEqual([["Chat with UI"], "UI (Department)"]));
      await pickAsync("All leaders and your direct reports");
      await Wait.until(() => expect([heading(), chosenLabel(), all("aside.messages .to-choice").length])
        .toEqual([["Chat with all leaders and your direct reports"], "All leaders and your direct reports", 1]));
      await pickAsync("Everyone");
      await Wait.until(() => expect([heading(), chosenLabel()]).toEqual([["Chat with Everyone"], "Everyone"]));
      await userEvent.click(one(".name", card("Offline")));

      await Wait.until(() => expect([heading(), chosenLabel()]).toEqual([["Chat with Offline"], "Offline"]));
      expect(offered).toEqual(["All leaders and your direct reports", "Everyone", "Design (Department)", "Alice (leads Design)", "Bob", "UI (Department)",
        "Code Reviewer (leads UI)", "Build (Department)", "Offline"]);
    });

    it("offers a teammate who reports to your direct report outside a department after your direct reports, at any depth", async () => {
      await create(() => {
        organization = SampleData.organizationOf([], [new TeammatePlacement("alice", OrganizationParent.person, 0),
          new TeammatePlacement("bob", OrganizationParent.teammate("alice"), 0), new TeammatePlacement("offline", OrganizationParent.teammate("bob"), 0)]);
      });

      expect(await pickAsync("Offline")).toEqual(["All leaders and your direct reports", "Everyone", "Alice", "Bob", "Offline"]);
      await Wait.until(() => expect(heading()).toEqual(["Chat with Offline"]));
    });

    it("offers your direct reports in the chart's order, then the teammates under them", async () => {
      await create(() => {
        organization = SampleData.organizationOf([], [new TeammatePlacement("offline", OrganizationParent.person, 0),
          new TeammatePlacement("reviewer", OrganizationParent.person, 1), new TeammatePlacement("alice", OrganizationParent.teammate("reviewer"), 0)]);
      });

      expect(await pickAsync("Alice")).toEqual(["All leaders and your direct reports", "Everyone", "Offline", "Code Reviewer", "Alice"]);
    });

    it("keeps whom it talks to when To answers with a choice no longer offered", async () => {
      await create();
      await pickAsync("Bob");
      await Wait.until(() => expect([heading(), chosenLabel()]).toEqual([["Chat with Bob"], "Bob"]));

      fixture.debugElement.query(By.directive(SelectComponent)).injector.get(SelectComponent).valueChange.emit("teammate:gone");
      await fixture.whenStable();

      expect([heading(), chosenLabel()]).toEqual([["Chat with Bob"], "Bob"]);
    });

    it("asks whom to message while there is no department to talk to", async () => {
      await create(context => context.answer(MethodName.OrganizationList, () => [SampleData.organizationOf([], []).toJson()]), false);

      await Wait.until(() => expect([heading(), texts("aside.messages .nol-teamrun-organization-empty")]).toEqual([[], ["Choose whom to message."]]));
    });

    it("sets the messages against the canvas behind a 1px line, as wide as their basis while the canvas takes the rest, and under it in a narrow view", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      onTestFinished(() => AppearanceFixture.reset());
      await create();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      element().style.width = "80rem";
      element().style.height = "50rem";
      const chart = one(".chart");
      const messages = one("aside.messages");
      const body = one(".body");

      await Wait.until(() => {
        const free = box(body).width - 57 * rem;
        const wideChart = box(chart);
        const wideMessages = box(messages);
        const wideBody = box(body);
        AppearanceFixture.expectPixels(wideMessages.left, wideChart.right);
        AppearanceFixture.expectPixels(wideMessages.width, 22 * rem + free / 1000);
        AppearanceFixture.expectPixels(wideMessages.right, wideBody.right);
        AppearanceFixture.expectPixels(wideMessages.top, wideChart.top);
        AppearanceFixture.expectPixels(wideMessages.bottom, wideBody.bottom);
        expect([getComputedStyle(messages).borderLeftWidth, getComputedStyle(messages).borderTopWidth]).toEqual(["1px", "0px"]);
      });
      element().style.width = "40rem";
      await Wait.until(() => {
        const narrowChart = box(chart);
        const narrowMessages = box(messages);
        const narrowBody = box(body);
        AppearanceFixture.expectPixels(narrowChart.top, narrowBody.top);
        AppearanceFixture.expectPixels(narrowMessages.top, narrowChart.bottom);
        AppearanceFixture.expectPixels(narrowMessages.bottom, narrowBody.bottom);
        AppearanceFixture.expectPixels(narrowMessages.left, narrowChart.left);
        AppearanceFixture.expectPixels(narrowMessages.width, narrowChart.width);
        expect([getComputedStyle(body).overflowY, getComputedStyle(messages).borderLeftWidth, getComputedStyle(messages).borderTopWidth])
          .toEqual(["auto", "0px", "1px"]);
        expect([body.scrollHeight === body.clientHeight, narrowChart.height < 32 * rem + 0.5]).toEqual([true, true]);
      });
    });
  });

  describe("while its structure is edited", () => {
    const changes = [MethodName.DepartmentCreate, MethodName.DepartmentUpdate, MethodName.DepartmentMove, MethodName.DepartmentDelete, MethodName.DepartmentMemberSet,
      MethodName.TeammatePlace];
    let asked: RecordedRequest[];

    const editAsync = async (answer: () => JsonValue | Promise<JsonValue> = () => null): Promise<void> => {
      asked = [];
      await create(context => {
        for (const method of changes)
          context.answer(method, t => {
            asked.push(new RecordedRequest(method, t));
            return answer();
          });
      });
      element().style.width = "72rem";
      element().style.height = "60rem";
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("true"));
      await measuredAsync();
      const map = one(".chart .nol-canvas-map-toggle").getAttribute("aria-pressed");
      one(".chart .nol-canvas-map-toggle").click();
      await Wait.until(() => expect(one(".chart .nol-canvas-map-toggle").getAttribute("aria-pressed")).not.toBe(map));
      one(".chart .nol-canvas-fit").click();
      await fixture.whenStable();
    };
    const inDialog = (selector: string): HTMLElement => {
      const found = document.querySelector<HTMLElement>(`nol-dialog ${selector}`);
      if (Object.isNull(found))
        throw new PartReadError(`No dialog shows ${selector}.`);
      return found;
    };
    const dialogAsync = async (): Promise<string[]> => {
      await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-confirm")?.textContent?.trim()).toBeTruthy());
      return [inDialog(".nol-dialog-title").textContent?.trim() ?? "", inDialog("[nolDialogDescription]").textContent?.trim() ?? "",
        inDialog(".nol-teamrun-confirm").textContent?.trim() ?? ""];
    };
    const fadedAsync = async (): Promise<void> => {
      await DialogBackdrop.goneAsync(".cdk-overlay-backdrop:not(.cdk-overlay-backdrop-showing)");
    };
    const answerAsync = async (selector: string): Promise<void> => {
      inDialog(selector).click();
      await Wait.until(() => expect(document.querySelector("nol-dialog")).toBeNull());
      await fadedAsync();
    };
    const optionsAsync = async (select: HTMLElement): Promise<string[]> => {
      await userEvent.click(one(".nol-select-button", select));
      await Wait.until(() => expect(document.querySelector(".nol-select-option")).not.toBeNull());
      return [...document.querySelectorAll<HTMLElement>(".nol-select-option")].map(t => t.textContent?.trim() ?? "");
    };
    const closeOptionsAsync = async (): Promise<void> => {
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(document.querySelector(".nol-select-option")).toBeNull());
    };
    const chooseAsync = async (select: HTMLElement, label: string): Promise<void> => {
      await optionsAsync(select);
      const option = [...document.querySelectorAll<HTMLElement>(".nol-select-option")].find(t => t.textContent?.trim() === label);
      if (Object.isUndefined(option))
        throw new PartReadError(`No option reads ${label}.`);
      await userEvent.click(option);
      await Wait.until(() => expect(document.querySelector(".nol-select-option")).toBeNull());
    };
    const editor = (): HTMLElement => one("aside.messages.editor nol-teamrun-organization-unit-editor");
    const editUnitAsync = async (name: string): Promise<HTMLElement> => {
      one(":scope > .department .edit-unit", department(name)).click();
      await Wait.until(() => expect(texts(".title", editor())).toEqual([name]));
      return editor();
    };
    const field = (): HTMLInputElement => {
      const found = editor().querySelector<HTMLInputElement>("input.name-field");
      if (Object.isNull(found))
        throw new PartReadError("The unit editor has no name field.");
      return found;
    };
    const rename = async (value: string): Promise<void> => {
      field().value = value;
      field().dispatchEvent(new Event("change"));
      await fixture.whenStable();
    };

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

    it("asks for a unit while editing, opens the unit chosen by its Edit button or a click on it in the editor beside the tree, outlined, and closes it from Close or Done editing", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await editAsync();
      const pressed = (name: string): string | null => one(":scope > .department .edit-unit", department(name)).getAttribute("aria-pressed");
      const outlined = (): string[] => all(".department.selected").map(t => t.querySelector(".department-name")?.textContent?.trim() ?? "");
      const asking = [one("aside.messages.editor").getAttribute("aria-label"), texts("aside.messages.editor .nol-teamrun-organization-empty"),
        all("aside.messages nol-teamrun-organization-chat").length, all("nol-teamrun-organization-unit-editor").length,
        one(":scope > .department .edit-unit", department("Build")).getAttribute("aria-label"), pressed("Build")];

      await editUnitAsync("Build");
      await Wait.until(() => expect([texts(".title", editor()), pressed("Build"), pressed("Design"), outlined(), texts("aside.messages.editor .nol-teamrun-organization-empty")])
        .toEqual([["Build"], "true", "false", ["Build"], []]));
      const look = getComputedStyle(one(":scope > .department", department("Build")));
      const outline = [look.outlineStyle, look.outlineColor, look.borderTopColor];
      one(":scope > .department .department-summary", department("Design")).click();
      await Wait.until(() => expect([texts(".title", editor()), outlined()]).toEqual([["Design"], ["Design"]]));
      one(":scope > .department .department-toggle", department("UI")).click();
      await Wait.until(() => expect(saves).toHaveLength(1));
      await Wait.until(() => expect(one(":scope > .department .department-toggle", department("UI")).getAttribute("aria-expanded")).toBe("false"));
      const toggled = texts(".title", editor());
      one(".close", editor()).click();
      await Wait.until(() => expect([all("nol-teamrun-organization-unit-editor").length, outlined(), texts("aside.messages.editor .nol-teamrun-organization-empty")])
        .toEqual([0, [], ["Select a unit to change its name, type, leader or who it reports to."]]));
      await editUnitAsync("UI");
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("false"));
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("true"));

      expect(asking).toEqual(["Edit unit", ["Select a unit to change its name, type, leader or who it reports to."], 0, 0, "Edit Build", "false"]);
      expect([toggled, all("nol-teamrun-organization-unit-editor").length, outlined()]).toEqual([["Design"], 0, []]);
      expect(outline).toEqual(["solid", AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "accent"),
        AppearanceFixture.readColor(FixtureTheme.theme, ThemeMode.Light, "accent")]);
    });

    it("renames the unit from the editor's Name field once it changes, follows the new name, and puts back a blank or unchanged name", async () => {
      await editAsync();
      await editUnitAsync("Design");
      const shown = [field().value, field().getAttribute("aria-label")];

      await rename("  ");
      await Wait.until(() => expect(field().value).toBe("Design"));
      await rename("Design");
      await rename(" Craft ");
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf(sample.departments.map(t => t.id === "design"
        ? new Department("design", "Craft", "department", OrganizationParent.person, "alice", 0, "c", "u") : t), sample.placements).toJson());

      await Wait.until(() => expect([texts(".title", editor()), field().value, asked]).toEqual([["Craft"], "Craft",
        [new RecordedRequest(MethodName.DepartmentUpdate, { organizationId: "my-organization", departmentId: "design", name: "Craft" })]]));
      expect(shown).toEqual(["Design", "Name"]);
    });

    it("asks for a unit again once the unit open in the editor leaves the organization", async () => {
      await editAsync();
      await editUnitAsync("Build");
      const opened = texts(".title", editor());
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf(sample.departments.filter(t => t.id !== "build"),
        sample.placements.filter(t => t.teammateId !== "offline")).toJson());

      await Wait.until(() => expect([opened, all("nol-teamrun-organization-unit-editor").length, texts("aside.messages.editor .nol-teamrun-organization-empty")])
        .toEqual([["Build"], 0, ["Select a unit to change its name, type, leader or who it reports to."]]));
    });

    it("chooses a unit's leader in the editor among its people in name order, then any other teammate, who joins it, or none", async () => {
      await editAsync();
      await editUnitAsync("Design");
      const leader = (): HTMLElement => one(".leader-field", editor());

      const options = await optionsAsync(leader());
      await closeOptionsAsync();
      await chooseAsync(leader(), "Bob");
      await chooseAsync(leader(), "Offline");
      await chooseAsync(leader(), "No leader");

      await Wait.until(() => expect([options, asked]).toEqual([["No leader", "Alice", "Bob", "Code Reviewer", "Offline"], [
        new RecordedRequest(MethodName.DepartmentUpdate, { organizationId: "my-organization", departmentId: "design", leaderId: "bob" }),
        new RecordedRequest(MethodName.DepartmentUpdate, { organizationId: "my-organization", departmentId: "design", leaderId: "offline" }),
        new RecordedRequest(MethodName.DepartmentUpdate, { organizationId: "my-organization", departmentId: "design", leaderId: null })
      ]]));
    });

    it("deletes a unit from the editor only once you confirm, saying where what it held goes", async () => {
      await editAsync();
      const remove = async (name: string): Promise<HTMLElement> => one(".delete", await editUnitAsync(name));

      (await remove("UI")).click();
      const nested = await dialogAsync();
      await answerAsync(".nol-teamrun-cancel");
      const cancelled = asked.length;
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf([...organization.departments,
        new Department("lab", "Lab", "department", OrganizationParent.teammate("offline"), null, 0, "c", "u")], organization.placements).toJson());
      await Wait.until(() => expect(department("Lab").isConnected).toBe(true));
      (await remove("Lab")).click();
      const underTeammate = await dialogAsync();
      await answerAsync(".nol-teamrun-cancel");
      const button = await remove("Build");
      const label = button.textContent?.trim();
      button.click();
      const top = await dialogAsync();
      await answerAsync(".nol-teamrun-confirm");

      await Wait.until(() => expect(asked).toHaveLength(1));
      expect([label, nested, cancelled, underTeammate, top, asked]).toEqual(["deleteDelete Build",
        ["Delete UI", "Delete UI? Its units and members move to Design.", "Delete"], 0,
        ["Delete Lab", "Delete Lab? Its units and members move to Offline.", "Delete"],
        ["Delete Build", "Delete Build? Its units move up to report to you, and its members leave every unit.", "Delete"],
        [new RecordedRequest(MethodName.DepartmentDelete, { organizationId: "my-organization", departmentId: "build" })]]);
    });

    it("moves a member out of its unit from its card once you confirm, moves it under any place in the tree, and shows neither once editing is done", async () => {
      await editAsync();

      one(".remove", card("Bob")).click();
      await dialogAsync();
      await answerAsync(".nol-teamrun-cancel");
      const cancelled = asked.length;
      one(".remove", card("Bob")).click();
      const asking = await dialogAsync();
      await answerAsync(".nol-teamrun-confirm");
      const departments = await optionsAsync(one(".move-choice", card("Bob")));
      await closeOptionsAsync();
      await chooseAsync(one(".move-choice", card("Bob")), "Build (Department)");
      const label = one(".remove", card("Bob")).getAttribute("aria-label");
      one(".top .edit").click();

      await Wait.until(() => expect(all(".remove, .move", card("Bob"))).toHaveLength(0));
      await Wait.until(() => expect(asked).toHaveLength(2));
      expect(all(".remove, .move", card("Alice"))).toEqual([]);
      expect([cancelled, asking, label, departments, all(".remove, .move", card("Bob")).length]).toEqual([0,
        ["Move out of unit", "Move Bob out of Design? Bob will report to you.", "Move out"], "Move Bob out of Design",
        ["You", "Design (Department)", "Alice", "UI (Department)", "Code Reviewer", "Build (Department)", "Offline"], 0]);
      expect(asked).toEqual([new RecordedRequest(MethodName.DepartmentMemberSet, { organizationId: "my-organization", teammateId: "bob", departmentId: null }),
        new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "bob", parent: { kind: "Department", id: "build" }, order: Resources.organizationLastOrder })]);
    });

    it("says a removed member will report to you, where the organization then places it, among your direct reports", async () => {
      await editAsync();
      const before = reports();

      one(".remove", card("Bob")).click();
      const asking = await dialogAsync();
      await answerAsync(".nol-teamrun-confirm");
      organization = SampleData.organizationOf(sample.departments,
        sample.placements.map(t => t.teammateId === "bob" ? new TeammatePlacement("bob", OrganizationParent.person, 0) : t));
      context.emit(EventName.OrganizationChanged, organization.toJson());
      await Wait.until(() => expect(reports()).toEqual(["Bob"]));
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("false"));

      expect([before, asking[1], reports()]).toEqual([[], "Move Bob out of Design? Bob will report to you.", ["Bob"]]);
      expect(asked)
        .toEqual([new RecordedRequest(MethodName.DepartmentMemberSet, { organizationId: "my-organization", teammateId: "bob", departmentId: null })]);
    });

    it("takes a unit member, a unit leader, a teammate with reports and a direct report out of the organization from their cards once you confirm, saying where the reports go", async () => {
      await editAsync();
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf([...sample.departments,
        new Department("lab", "Lab", "department", OrganizationParent.teammate("offline"), null, 0, "c", "u"),
        new Department("kit", "Kit", "department", OrganizationParent.teammate("reviewer"), null, 0, "c", "u")], [new TeammatePlacement("alice", OrganizationParent.department("design"), 0),
        new TeammatePlacement("bob", OrganizationParent.department("design"), 1), new TeammatePlacement("offline", OrganizationParent.person, 0),
        new TeammatePlacement("reviewer", OrganizationParent.teammate("alice"), 0)]).toJson());
      await Wait.until(() => expect([department("Lab").isConnected, department("Kit").isConnected]).toEqual([true, true]));
      const removeAsync = async (name: string, answer: string): Promise<string[]> => {
        one(".remove-from-organization", card(name)).click();
        const asking = await dialogAsync();
        await answerAsync(answer);
        return asking;
      };

      const label = one(".remove-from-organization", card("Bob")).getAttribute("aria-label");
      const cancelled = await removeAsync("Bob", ".nol-teamrun-cancel");
      const asked0 = asked.length;
      const member = await removeAsync("Bob", ".nol-teamrun-confirm");
      const leader = await removeAsync("Alice", ".nol-teamrun-confirm");
      const direct = await removeAsync("Offline", ".nol-teamrun-confirm");
      const report = await removeAsync("Code Reviewer", ".nol-teamrun-confirm");
      const placed = (id: string): RecordedRequest => new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: id, parent: null, order: Resources.organizationLastOrder });

      expect([label, cancelled, asked0]).toEqual(["Remove Bob from the organization",
        ["Remove teammate", "Remove Bob from My organization? Bob keeps its chats and can be added back.", "Remove"], 0]);
      expect([member[1], leader[1], direct[1], report[1]]).toEqual(["Remove Bob from My organization? Bob keeps its chats and can be added back.",
        "Remove Alice from My organization? Alice keeps its chats and can be added back. The teammates and units under Alice will report to Design.",
        "Remove Offline from My organization? Offline keeps its chats and can be added back. The teammates and units under Offline will report to you.",
        "Remove Code Reviewer from My organization? Code Reviewer keeps its chats and can be added back. The teammates and units under Code Reviewer will report to Alice."]);
      await Wait.until(() => expect(asked).toEqual([placed("bob"), placed("alice"), placed("offline"), placed("reviewer")]));
    });

    it("leaves a teammate taken out of the organization off the Tree and the To choices, and adds it back from Add teammate", async () => {
      await editAsync();
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf(sample.departments,
        sample.placements.filter(t => t.teammateId !== "bob")).toJson());
      const names = (): string[] => texts("nol-teamrun-organization-card .name");
      await Wait.until(() => expect(names()).not.toContain("Bob"));
      const tree = names();
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("false"));
      await userEvent.click(one("aside.messages .to-choice .nol-select-button"));
      await Wait.until(() => expect(document.querySelectorAll(".nol-select-option").length).toBeGreaterThan(0));
      const offered = [...document.querySelectorAll<HTMLElement>(".nol-select-option")].map(t => t.textContent?.trim() ?? "");
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(document.querySelectorAll(".nol-select-option")).toHaveLength(0));
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("true"));
      const adding = await openAddAsync(one(":scope > .adds > .add-member", department("Build")));
      await addAsync("Bob");
      await addClosedAsync();

      expect([tree.includes("Bob"), offered.some(t => t.includes("Bob")), adding.includes("Bob"), tree.includes("Alice")]).toEqual([false, false, true, true]);
      await Wait.until(() => expect(asked).toEqual([new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "bob", parent: { kind: "Department", id: "build" }, order: Resources.organizationLastOrder })]));
    });

    it("shows each teammate's name on its card as text, in no field, where it shows outside editing, and renames no teammate", async () => {
      const at = (name: string): DOMRect => {
        const box = card(name).getBoundingClientRect();
        const shown = one(".name", card(name)).getBoundingClientRect();
        return new DOMRect(shown.left - box.left, shown.top - box.top);
      };
      await editAsync();
      const named = all("nol-teamrun-organization-card .name").map(t => t.textContent?.trim());
      const fields = all("nol-teamrun-organization-card .head input").length;
      const editingOnly = [all("nol-teamrun-organization-card .name.plain").length, all(".move-choice").length];
      const alice = at("Alice");
      const bob = at("Bob");
      one(".top .edit").click();

      expect([named.includes("Alice"), named.includes("Bob"), fields, editingOnly.every(t => t > 0)]).toEqual([true, true, 0, true]);
      await Wait.until(() => {
        expect([all("nol-teamrun-organization-card .name.plain").length, all(".move-choice").length]).toEqual([0, 0]);
        AppearanceFixture.expectPixels(alice.x, at("Alice").x);
        AppearanceFixture.expectPixels(alice.y, at("Alice").y);
        AppearanceFixture.expectPixels(bob.x, at("Bob").x);
        AppearanceFixture.expectPixels(bob.y, at("Bob").y);
      });
      expect(context.count(MethodName.TeammateUpdate)).toBe(0);
    });

    const nodeOf = (name: string): HTMLElement => {
      const found = card(name).closest<HTMLElement>("nol-teamrun-organization-department");
      if (Object.isNull(found))
        throw new PartReadError(`${name} is drawn in no node.`);
      return found;
    };
    const addDialog = (): HTMLElement => one("nol-teamrun-organization-add-teammate-dialog", document);
    const teammateChoice = (): HTMLElement => one(".nol-teamrun-add-teammate-choice", addDialog());
    const openAddAsync = async (trigger: HTMLElement): Promise<string[]> => {
      await userEvent.click(trigger);
      await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-add-teammate-dialog .nol-teamrun-add-teammate-choice")).not.toBeNull());
      const offered = await optionsAsync(teammateChoice());
      await closeOptionsAsync();
      return offered;
    };
    const addAsync = async (name: string): Promise<void> => {
      await chooseAsync(teammateChoice(), name);
      one(".nol-teamrun-save", addDialog()).click();
    };
    const addClosedAsync = async (): Promise<void> => {
      await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-add-teammate-dialog")).toBeNull());
      await fadedAsync();
    };
    const dragData = (key: string): DataTransfer => {
      const data = new DataTransfer();
      data.setData(Resources.organizationDragType, key);
      return data;
    };
    const dragAsync = async (from: HTMLElement, to: HTMLElement, data: DataTransfer = new DataTransfer()): Promise<boolean> => {
      from.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: data }));
      const over = new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: data });
      to.dispatchEvent(over);
      await fixture.whenStable();
      to.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
      return over.defaultPrevented;
    };
    const lastDialog = (): ParentNode => [...document.querySelectorAll("nol-dialog")].at(-1) ?? document;

    it("adds a teammate under a unit from a dialog listing the team in name order, then a new teammate, and adds nothing until one is chosen", async () => {
      await editAsync();

      const offered = await openAddAsync(one(":scope > .adds > .add-member", department("Build")));
      const shown = [inDialog(".nol-dialog-title").textContent?.trim(), one(".nol-select-value", teammateChoice()).textContent?.trim(),
        one(".nol-teamrun-save", addDialog()).hasAttribute("disabled")];
      await addAsync("Alice");
      await addClosedAsync();

      await Wait.until(() => expect(asked).toHaveLength(1));
      expect([offered, shown, asked])
        .toEqual([["Choose a teammate", "Alice", "Bob", "Code Reviewer", "Offline", "New teammate…"], ["Add teammate", "Choose a teammate", true],
        [new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "alice", parent: { kind: "Department", id: "build" }, order: Resources.organizationLastOrder })]]);
    });

    it("adds a teammate under a teammate, offering every teammate but that one, and under you, and refuses one above the node in the server's words, sending nothing and staying open", async () => {
      await editAsync();
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf([], [new TeammatePlacement("alice", OrganizationParent.person, 0),
        new TeammatePlacement("bob", OrganizationParent.teammate("alice"), 0)]).toJson());
      await Wait.until(() => expect(nodeOf("Bob").isConnected).toBe(true));
      await Wait.until(() => expect(tree()).toEqual([]));

      const offered = await openAddAsync(one(":scope > .adds > .add-member", nodeOf("Bob")));
      await addAsync("Alice");
      await Wait.until(() => expect(texts("nol-teamrun-organization-add-teammate-dialog .nol-teamrun-dialog-error", document)).toHaveLength(1));
      const refused = [texts("nol-teamrun-organization-add-teammate-dialog .nol-teamrun-dialog-error", document), all("nol-teamrun-organization-add-teammate-dialog", document).length];
      one(".nol-teamrun-cancel", addDialog()).click();
      await addClosedAsync();
      await openAddAsync(one(".chart .tree > .adds > .add-member"));
      await addAsync("Offline");
      await addClosedAsync();

      await Wait.until(() => expect(asked).toHaveLength(1));
      expect([offered.includes("Bob"), refused, asked]).toEqual([false, [["A teammate or department can't be under itself."], 1],
        [new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "offline", parent: { kind: "Person", id: null }, order: Resources.organizationLastOrder })]]);
    });

    it("creates a teammate from the dialog's New teammate, chooses it and places it once you add it", async () => {
      await editAsync();
      const store = ChatStoreService.of(context);

      await openAddAsync(one(":scope > .adds > .add-member", department("Build")));
      await chooseAsync(teammateChoice(), "New teammate…");
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).not.toBeNull());
      const choosing = [one(".nol-teamrun-save", addDialog()).hasAttribute("disabled"), asked.length];
      await userEvent.type(one("input.nol-teamrun-teammate-name", document), "Dana");
      one("button[form='nol-teamrun-teammate-form']", document).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());
      await fadedAsync();
      await Wait.until(() => expect(one(".nol-select-value", teammateChoice()).textContent?.trim()).toBe("Dana"));
      const chosen = [one(".nol-select-value", teammateChoice()).textContent?.trim(), asked.length];
      one(".nol-teamrun-save", addDialog()).click();
      await addClosedAsync();
      const dana = Required.of(store.teammates().find(t => t.name === "Dana"));

      await Wait.until(() => expect(asked).toHaveLength(1));
      expect([choosing, chosen, asked]).toEqual([[true, 0], ["Dana", 0], [new RecordedRequest(MethodName.TeammatePlace,
        { organizationId: "my-organization", teammateId: dana.id, parent: { kind: "Department", id: "build" }, order: Resources.organizationLastOrder })]]);
    });

    it("keeps the teammate chosen before, and places no one, when the new teammate's dialog is closed", async () => {
      await editAsync();
      const before = ChatStoreService.of(context).teammates().length;

      await openAddAsync(one(":scope > .adds > .add-member", department("Build")));
      await chooseAsync(teammateChoice(), "Bob");
      await chooseAsync(teammateChoice(), "New teammate…");
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).not.toBeNull());
      one(".nol-teamrun-cancel", lastDialog()).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());
      await fadedAsync();
      await Wait.until(() => expect(one(".nol-select-value", teammateChoice()).textContent?.trim()).toBe("Bob"));
      const kept = [one(".nol-select-value", teammateChoice()).textContent?.trim(), one(".nol-teamrun-save", addDialog()).hasAttribute("disabled")];
      await chooseAsync(teammateChoice(), "New teammate…");
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).not.toBeNull());
      one(".nol-teamrun-cancel", lastDialog()).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());
      await fadedAsync();
      one(".nol-teamrun-cancel", addDialog()).click();
      await addClosedAsync();

      expect([kept, ChatStoreService.of(context).teammates().length, asked]).toEqual([["Bob", false], before, []]);
    });

    it("says why in the dialog and the organization when a teammate can't be placed, and keeps the dialog open", async () => {
      await editAsync(() => Promise.reject(new RuntimeRequestException(FailureCode.Unavailable, "The runtime is busy.")));

      await openAddAsync(one(":scope > .adds > .add-member", department("Build")));
      await addAsync("Bob");
      await Wait.until(() => expect(texts(".action-error")).toEqual(["The runtime is busy."]));
      const shown = [texts("nol-teamrun-organization-add-teammate-dialog .nol-teamrun-dialog-error", document), one(".nol-teamrun-save", addDialog()).hasAttribute("disabled")];
      one(".nol-teamrun-cancel", addDialog()).click();
      await addClosedAsync();

      expect([shown, asked.map(t => t.method)]).toEqual([[["The runtime is busy."], false], [MethodName.TeammatePlace]]);
    });

    it("creates a department under a teammate from a dialog asking its name and a leader among the whole team, and nothing for a blank name", async () => {
      await editAsync();

      one(":scope > .adds > .add-sub-department", nodeOf("Bob")).click();
      await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-department-name")).not.toBeNull());
      await Wait.until(() => expect(inDialog(".nol-dialog-title").textContent?.trim()).toBe("New unit"));
      const leaders = await optionsAsync(inDialog(".nol-teamrun-department-leader"));
      await closeOptionsAsync();
      await userEvent.type(inDialog(".nol-teamrun-department-name"), "{Enter}");
      await fixture.whenStable();
      const blank = [asked.length, inDialog(".nol-teamrun-save").hasAttribute("disabled")];
      await userEvent.type(inDialog(".nol-teamrun-department-name"), "Craft");
      await chooseAsync(inDialog(".nol-teamrun-department-leader"), "Offline");
      inDialog(".nol-teamrun-save").click();
      await Wait.until(() => expect(document.querySelector("nol-dialog")).toBeNull());

      await Wait.until(() => expect(asked).toHaveLength(1));
      expect([leaders, blank, asked]).toEqual([["No leader", "Alice", "Bob", "Code Reviewer", "Offline", "New teammate…"], [0, true],
        [new RecordedRequest(MethodName.DepartmentCreate, { organizationId: "my-organization", name: "Craft", typeId: "department", parent: { kind: "Teammate", id: "bob" }, leaderId: "offline" })]]);
    });

    it("leads a new department with a new teammate made from the dialog, keeps the leader chosen before when that is closed, and stays open when it fails", async () => {
      await editAsync();
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf([], [new TeammatePlacement("alice", OrganizationParent.person, 0)]).toJson());
      await Wait.until(() => expect([tree(), reports()]).toEqual([[], ["Alice"]]));

      one(".chart .add-department").click();
      await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-department-name")).not.toBeNull());
      await chooseAsync(inDialog(".nol-teamrun-department-leader"), "Bob");
      await chooseAsync(inDialog(".nol-teamrun-department-leader"), "New teammate…");
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).not.toBeNull());
      one(".nol-teamrun-cancel", lastDialog()).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());
      await fadedAsync();
      await Wait.until(() => expect(inDialog(".nol-teamrun-department-leader .nol-select-value").textContent?.trim()).toBe("Bob"));
      const kept = inDialog(".nol-teamrun-department-leader .nol-select-value").textContent?.trim();
      await chooseAsync(inDialog(".nol-teamrun-department-leader"), "New teammate…");
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).not.toBeNull());
      await userEvent.type(one("input.nol-teamrun-teammate-name", document), "Dana");
      one("button[form='nol-teamrun-teammate-form']", document).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());
      await fadedAsync();
      await userEvent.type(inDialog(".nol-teamrun-department-name"), "Craft");
      inDialog(".nol-teamrun-save").click();
      await Wait.until(() => expect(asked).toHaveLength(1));
      const dana = Required.of(ChatStoreService.of(context).teammates().find(t => t.name === "Dana"));

      expect([kept, dana.name, asked]).toEqual(["Bob", "Dana",
        [new RecordedRequest(MethodName.DepartmentCreate, { organizationId: "my-organization", name: "Craft", typeId: "department", parent: { kind: "Person", id: null }, leaderId: dana.id })]]);
    });

    it("keeps the department dialog open, saying why, when the department can't be made", async () => {
      await editAsync(() => Promise.reject(new RuntimeRequestException(FailureCode.Unavailable, "The runtime is busy.")));

      one(".chart .add-department").click();
      await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-department-name")).not.toBeNull());
      await userEvent.type(inDialog(".nol-teamrun-department-name"), "Craft");
      inDialog(".nol-teamrun-save").click();
      await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-dialog-error")?.textContent?.trim()).toBe("The runtime is busy."));
      inDialog(".nol-teamrun-cancel").click();
      await Wait.until(() => expect(document.querySelector("nol-dialog")).toBeNull());
    });

    const team = new NodeType("team", "Team", "groups", "teal", SampleData.timestamp, SampleData.timestamp);
    const typed = (types: readonly NodeType[], departments: readonly Department[] = organization.departments,
      placements: readonly TeammatePlacement[] = organization.placements): Organization =>
      new Organization("my-organization", "My organization", null, 0, SampleData.timestamp, SampleData.timestamp, types, departments, placements);
    const changeTo = async (changed: Organization): Promise<void> => {
      organization = changed;
      context.emit(EventName.OrganizationChanged, changed.toJson());
      await Wait.until(() => expect(texts(".chart .tree > .kids > nol-teamrun-organization-department > .department .department-name"))
        .toEqual(changed.departmentsUnder(OrganizationParent.person).map(t => t.name)));
      await fixture.whenStable();
    };
    const makesType = (made: NodeType): JsonValue[] => {
      const sent: JsonValue[] = [];
      context.answer(MethodName.NodeTypeCreate, t => {
        sent.push(t);
        organization = typed([...organization.nodeTypes, made]);
        context.emit(EventName.OrganizationChanged, organization.toJson());
        return made.toJson();
      });
      return sent;
    };
    const makeTypeAsync = async (name: string): Promise<void> => {
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-type-name")).not.toBeNull());
      await userEvent.type(one("input.nol-teamrun-type-name", document), name);
      one(".nol-teamrun-save", lastDialog()).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-type-name")).toBeNull());
    };
    const addDepartmentAsync = async (): Promise<void> => {
      one(".chart .add-department").click();
      await Wait.until(() => expect(document.querySelector("nol-dialog .nol-teamrun-department-type .nol-select-value")?.textContent?.trim()).toBeTruthy());
    };
    const typeShown = (): string | undefined => inDialog(".nol-teamrun-department-type .nol-select-value").textContent?.trim();

    it("adds a department of the organization's first type unless another is chosen, and chooses a type made from the dialog's New type", async () => {
      await editAsync();
      const made = makesType(team);

      await addDepartmentAsync();
      const first = typeShown();
      const offered = await optionsAsync(inDialog(".nol-teamrun-department-type"));
      await closeOptionsAsync();
      await chooseAsync(inDialog(".nol-teamrun-department-type"), "New type…");
      await makeTypeAsync("Team");
      await Wait.until(() => expect(typeShown()).toBe("Team"));
      const chosen = typeShown();
      await userEvent.type(inDialog(".nol-teamrun-department-name"), "Craft");
      inDialog(".nol-teamrun-save").click();
      await Wait.until(() => expect(document.querySelector("nol-dialog")).toBeNull());

      expect([first, offered, chosen, made, asked]).toEqual(["Department", ["Department", "New type…"], "Team",
        [{ organizationId: "my-organization", name: "Team", icon: null, color: "blue" }],
        [new RecordedRequest(MethodName.DepartmentCreate, { organizationId: "my-organization", name: "Craft", typeId: "team", parent: { kind: "Person", id: null }, leaderId: null })]]);
    });

    it("puts back the type chosen before when the new type's dialog closes without making one", async () => {
      await editAsync();
      await changeTo(typed([SampleData.departmentType, team]));

      await addDepartmentAsync();
      await chooseAsync(inDialog(".nol-teamrun-department-type"), "Team");
      await chooseAsync(inDialog(".nol-teamrun-department-type"), "New type…");
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-type-name")).not.toBeNull());
      one(".nol-teamrun-cancel", lastDialog()).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-type-name")).toBeNull());
      await Wait.until(() => expect(typeShown()).toBe("Team"));
      const kept = typeShown();
      await userEvent.type(inDialog(".nol-teamrun-department-name"), "Craft");
      inDialog(".nol-teamrun-save").click();
      await Wait.until(() => expect(asked).toHaveLength(1));

      expect([kept, context.count(MethodName.NodeTypeCreate), asked]).toEqual(["Team", 0,
        [new RecordedRequest(MethodName.DepartmentCreate, { organizationId: "my-organization", name: "Craft", typeId: "team", parent: { kind: "Person", id: null }, leaderId: null })]]);
    });

    it("opens New type at once when it adds a department to an organization with no types, asks for a type when that closes with none, and adds it once one is made", async () => {
      await editAsync();
      await changeTo(typed([], [], [new TeammatePlacement("alice", OrganizationParent.person, 0)]));
      const made = makesType(team);

      await addDepartmentAsync();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-type-name")).not.toBeNull());
      one(".nol-teamrun-cancel", lastDialog()).click();
      await Wait.until(() => expect(document.querySelector("input.nol-teamrun-type-name")).toBeNull());
      await Wait.until(() => expect(typeShown()).toBe("Choose a type"));
      const first = typeShown();
      await userEvent.type(inDialog(".nol-teamrun-department-name"), "Craft");
      await fixture.whenStable();
      const blocked = inDialog(".nol-teamrun-save").hasAttribute("disabled");
      await chooseAsync(inDialog(".nol-teamrun-department-type"), "New type…");
      await makeTypeAsync("Team");
      await Wait.until(() => expect([typeShown(), inDialog(".nol-teamrun-save").hasAttribute("disabled")]).toEqual(["Team", false]));
      const ready = [typeShown(), inDialog(".nol-teamrun-save").hasAttribute("disabled")];
      inDialog(".nol-teamrun-save").click();
      await Wait.until(() => expect(asked).toHaveLength(1));

      expect([first, blocked, ready, made.length, asked]).toEqual(["Choose a type", true, ["Team", false], 1,
        [new RecordedRequest(MethodName.DepartmentCreate, { organizationId: "my-organization", name: "Craft", typeId: "team", parent: { kind: "Person", id: null }, leaderId: null })]]);
    });

    it("sets a unit's type from the editor's Type choice among the organization's types, as wide as the editor's fields", async () => {
      await editAsync();
      await changeTo(typed([SampleData.departmentType, team]));
      await editUnitAsync("Build");
      const choice = (): HTMLElement => one(".type-field .type-choice", editor());
      await Wait.until(() => AppearanceFixture.expectPixels(choice().getBoundingClientRect().width, one(".leader-field", editor()).getBoundingClientRect().width));
      const width = [choice().getBoundingClientRect().width, one(".leader-field", editor()).getBoundingClientRect().width];

      const offered = await optionsAsync(choice());
      await closeOptionsAsync();
      const shown = one(".nol-select-value", choice()).textContent?.trim();
      await chooseAsync(choice(), "Team");

      AppearanceFixture.expectPixels(width[0] ?? Number.NaN, width[1] ?? Number.NaN);
      await Wait.until(() => expect(asked).toHaveLength(1));
      expect([offered, shown, asked]).toEqual([["Department", "Team", "New type…"], "Department",
        [new RecordedRequest(MethodName.DepartmentUpdate, { organizationId: "my-organization", departmentId: "build", typeId: "team" })]]);
    });

    it("makes a new type from the editor's Type choice and gives that unit the type", async () => {
      await editAsync();
      const made = makesType(team);

      await chooseAsync(one(".type-field .type-choice", await editUnitAsync("Build")), "New type…");
      await makeTypeAsync("Team");
      await Wait.until(() => expect(asked).toHaveLength(1));

      expect([made.length, asked])
        .toEqual([1, [new RecordedRequest(MethodName.DepartmentUpdate, { organizationId: "my-organization", departmentId: "build", typeId: "team" })]]);
    });

    it("lists the organization's types from a Types button shown only while its structure is edited", async () => {
      await editAsync();
      await changeTo(typed([SampleData.departmentType, team]));

      one(".top .types").click();
      await Wait.until(() => expect(document.querySelector("nol-teamrun-organization-types-dialog .type-name")).not.toBeNull());
      const listed = [inDialog(".nol-dialog-title").textContent?.trim(), texts("nol-teamrun-organization-types-dialog .type-name", document)];
      await answerAsync(".nol-teamrun-cancel");
      one(".top .edit").click();

      await Wait.until(() => expect([listed, all(".top .types")]).toEqual([["Types", ["Department", "Team"]], []]));
    });

    it("moves a nested unit anywhere from the editor's Reports to choice, refusing one under itself in the server's words before it is sent", async () => {
      await editAsync();

      const offered = await optionsAsync(one(".place-field", await editUnitAsync("UI")));
      await closeOptionsAsync();
      await chooseAsync(one(".place-field", editor()), "Offline");
      await chooseAsync(one(".place-field", await editUnitAsync("Design")), "UI (Department)");
      await Wait.until(() => expect(texts(".action-error")).toHaveLength(1));
      const refused = texts(".action-error");

      expect([offered, refused, asked]).toEqual([["You", "Design (Department)", "Alice", "Code Reviewer", "Bob", "Build (Department)", "Offline"],
        ["A teammate or department can't be under itself."],
        [new RecordedRequest(MethodName.DepartmentMove, { organizationId: "my-organization", departmentId: "ui", parent: { kind: "Teammate", id: "offline" }, order: Resources.organizationLastOrder })]]);
    });

    it("drags a teammate or a department onto any node while editing, you included, refusing one dropped under itself, and drags nothing outside editing", async () => {
      await editAsync();

      const own = card("Offline");
      own.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
      const ownOver = new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dragData("Teammate:offline") });
      own.dispatchEvent(ownOver);
      await fixture.whenStable();
      const marks = [ownOver.defaultPrevented, own.classList.contains("nol-teamrun-organization-drop-over"),
        one(":scope > .department", department("Design")).classList.contains("nol-teamrun-organization-drop-over")];
      own.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dragData("Teammate:offline") }));
      own.dispatchEvent(new DragEvent("dragend", { bubbles: true }));
      await fixture.whenStable();
      const self = [marks, texts(".action-error"), asked.length];
      const accepted = await dragAsync(card("Offline"), one(":scope > .department", department("Design")));
      await Wait.until(() => expect(asked).toHaveLength(1));
      await dragAsync(one(":scope > .department", department("UI")), card("Offline"));
      await Wait.until(() => expect(asked).toHaveLength(2));
      await dragAsync(card("Bob"), one(".owner"));
      await Wait.until(() => expect(asked).toHaveLength(3));
      await dragAsync(one(":scope > .department", department("Design")), one(":scope > .department", department("UI")));
      await Wait.until(() => expect(texts(".action-error")).toHaveLength(1));
      const refused = texts(".action-error");
      const foreign = new DataTransfer();
      foreign.setData("text/plain", "Offline");
      const otherData = await dragAsync(one(".owner"), card("Bob"), foreign);
      const owner = one(".owner").getAttribute("draggable");
      const target = one(":scope > .department", department("Build"));
      target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dragData("Teammate:bob") }));
      await Wait.until(() => expect(target.classList.contains("nol-teamrun-organization-drop-over")).toBe(true));
      const marked = target.classList.contains("nol-teamrun-organization-drop-over");
      target.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
      target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true }));
      target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true }));
      target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dragData("Teammate:") }));
      card("Bob").dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true }));
      await fixture.whenStable();
      const left = target.classList.contains("nol-teamrun-organization-drop-over");
      const sent = asked.length;
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("false"));
      const draggable = card("Bob").getAttribute("draggable");
      await dragAsync(card("Bob"), one(":scope > .department", department("Build")), dragData("Teammate:bob"));
      await fixture.whenStable();

      expect([self, accepted, refused, otherData, owner, marked, left, draggable, asked.length - sent]).toEqual([[[false, false, false], [], 0], true,
        ["A teammate or department can't be under itself."], false, null, true, false, null, 0]);
      expect(asked)
        .toEqual([new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "offline", parent: { kind: "Department", id: "design" }, order: Resources.organizationLastOrder }),
        new RecordedRequest(MethodName.DepartmentMove, { organizationId: "my-organization", departmentId: "ui", parent: { kind: "Teammate", id: "offline" }, order: Resources.organizationLastOrder }),
        new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "bob", parent: { kind: "Person", id: null }, order: Resources.organizationLastOrder })]);
    });

    it("lands two drops made within one round trip in the order they were made, each sent once the one before it is answered", async () => {
      let release: () => void = () => undefined;
      const held = new Promise<JsonValue>(resolve => release = () => resolve(null));
      await editAsync(() => asked.length === 1 ? held : null);

      await dragAsync(card("Offline"), one(":scope > .department", department("Design")));
      await Wait.until(() => expect(asked).toHaveLength(1));
      await dragAsync(card("Bob"), one(":scope > .department", department("Design")));
      await fixture.whenStable();
      const whileHeld = asked.length;
      release();
      await Wait.until(() => expect(asked.length).toBe(2));

      expect([whileHeld, asked]).toEqual([1, [
        new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "offline", parent: { kind: "Department", id: "design" }, order: Resources.organizationLastOrder }),
        new RecordedRequest(MethodName.TeammatePlace, { organizationId: "my-organization", teammateId: "bob", parent: { kind: "Department", id: "design" }, order: Resources.organizationLastOrder })]]);
    });

    it("says why a change failed until it is dismissed", async () => {
      await editAsync(() => Promise.reject(new RuntimeRequestException(FailureCode.Unavailable, "The runtime is busy.")));

      await chooseAsync(one(".move-choice", card("Bob")), "Build (Department)");
      await Wait.until(() => expect(texts(".action-error")).toEqual(["The runtime is busy."]));
      await fixture.whenStable();
      const alerts = all("[role=alert]").map(t => t.matches(".action-error"));
      one(".dismiss").click();

      await Wait.until(() => expect([alerts, texts("[role=alert]")]).toEqual([[true], []]));
    });
  });

  describe.each(ThemeCase.every)("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("lines a card's current activity up inside its padding: the working dot in the icon's box, centred on the text's first line, its text a small space after, and the time at the end", async () => {
      await create();
      context.emit(EventName.MessageCreated, new Message("r1", "c9", 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null, [], "alice", "alice").toJson());

      await Wait.until(() => {
        const alice = card("Alice");
        const icon = one(".now-dot", alice);
        const dot = one(".now-dot .dot", alice);
        const text = one(".now-text", alice);
        const lasted = one(".now-for", alice);
        const style = getComputedStyle(alice);
        const inner = alice.getBoundingClientRect();
        const left = inner.left + Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.borderLeftWidth);
        const right = inner.right - Number.parseFloat(style.paddingRight) - Number.parseFloat(style.borderRightWidth);
        AppearanceFixture.expectPixels(icon.getBoundingClientRect().left, left);
        AppearanceFixture.expectPixels(icon.getBoundingClientRect().width, AppearanceFixture.measureLook("icon"));
        AppearanceFixture.expectPixels(text.getBoundingClientRect().left - icon.getBoundingClientRect().right,
          AppearanceFixture.measureLook("space-1") + AppearanceFixture.measureLook("space-half"));
        AppearanceFixture.expectPixels(lasted.getBoundingClientRect().right, right);
        AppearanceFixture.expectPixels(icon.getBoundingClientRect().top, text.getBoundingClientRect().top);
        AppearanceFixture.expectPixels(icon.getBoundingClientRect().height, Number.parseFloat(getComputedStyle(text).lineHeight));
        AppearanceFixture.expectPixels(dot.getBoundingClientRect().top + dot.getBoundingClientRect().height / 2, icon.getBoundingClientRect().top + icon.getBoundingClientRect().height / 2);
        AppearanceFixture.expectPixels(dot.getBoundingClientRect().left + dot.getBoundingClientRect().width / 2, icon.getBoundingClientRect().left + icon.getBoundingClientRect().width / 2);
        AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(text).fontSize), AppearanceFixture.measureLook("text-panel"));
        AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(lasted).fontSize), AppearanceFixture.measureLook("text-panel"));
        expect([getComputedStyle(lasted).whiteSpace, getComputedStyle(text).whiteSpace]).toEqual(["nowrap", "nowrap"]);
      });
    });

    it("lines a card's status up with its activity row, dot over dot and label over text, keeps a long chat name on one line ending in an ellipsis,"
      + " with the time in the card's own figures under it", async () => {
      const name = "Organization · A working chat whose name is far too long for the card";
      await create(t => t.answer(MethodName.ChatList, u => ChatListParams.fromJson(u).projectId === SampleData.project.id
        ? [new Chat("c1", "p1", name, SampleData.timestamp, SampleData.timestamp).toJson()] : []));
      await ChatStoreService.of(context).conversationInView("c1");
      context.emit(EventName.MessageCreated, new Message("r1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null, [], "alice", "alice").toJson());
      await Wait.until(() => expect(one(".now-text", card("Alice")).textContent).toBe(name));

      await Wait.until(() => {
        const alice = card("Alice");
        const bob = card("Bob");
        const text = one(".now-text", alice);
        const lasted = one(".now-for", alice);
        const dot = one(".status .dot", alice).getBoundingClientRect();
        const nowDot = one(".now-dot .dot", alice).getBoundingClientRect();
        const idleDot = one(".status .dot", bob).getBoundingClientRect();
        const idleIcon = one(".now-icon", bob).getBoundingClientRect();
        const style = getComputedStyle(alice);
        const right = alice.getBoundingClientRect().right - Number.parseFloat(style.paddingRight) - Number.parseFloat(style.borderRightWidth);
        AppearanceFixture.expectPixels(dot.left + dot.width / 2, nowDot.left + nowDot.width / 2);
        AppearanceFixture.expectPixels(one(".status .label", alice).getBoundingClientRect().left, text.getBoundingClientRect().left);
        AppearanceFixture.expectPixels(idleDot.left + idleDot.width / 2, idleIcon.left + idleIcon.width / 2);
        AppearanceFixture.expectPixels(one(".status .label", bob).getBoundingClientRect().left, one(".now-text", bob).getBoundingClientRect().left);
        AppearanceFixture.expectPixels(text.getBoundingClientRect().height, Number.parseFloat(getComputedStyle(text).lineHeight));
        AppearanceFixture.expectPixels(text.getBoundingClientRect().right, right);
        AppearanceFixture.expectPixels(lasted.getBoundingClientRect().left, text.getBoundingClientRect().left);
        expect(lasted.getBoundingClientRect().top).toBeGreaterThanOrEqual(text.getBoundingClientRect().bottom - 1);
        expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
        expect([text.title, getComputedStyle(text).textOverflow, getComputedStyle(lasted).fontFamily, getComputedStyle(lasted).fontVariantNumeric])
          .toEqual([name, "ellipsis", getComputedStyle(text).fontFamily, "tabular-nums"]);
      });
    });

    it("sets To under the chat's head over a select as wide as the panel's padding allows, above the recipients and then the composer, a unit's name as plain text on its row, and a teammate's name as plain text", async () => {
      await create();
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      await Wait.until(() => {
        const aside = one("aside.messages");
        const border = Number.parseFloat(getComputedStyle(aside).borderLeftWidth);
        const head = one(".nol-teamrun-organization-chat-title", aside);
        const label = one(".to-label", aside);
        const choice = one(".to-choice", aside);
        const recipients = one(".nol-teamrun-organization-recipients", aside);
        const thread = one("nol-teamrun-composer", aside);
        const design = one(":scope > .department", department("Design"));
        const toggle = one(".department-toggle", design);
        const message = one(".department-name", design);
        const unitStyle = getComputedStyle(message);
        const alice = card("Alice");
        const name = one(".name", alice);
        const role = one(".role", alice);
        const labelStyle = getComputedStyle(label);
        const nameStyle = getComputedStyle(name);

        AppearanceFixture.expectPixels(box(label).left, box(aside).left + border + space(3));
        AppearanceFixture.expectPixels(box(head).top, box(aside).top + space(3));
        AppearanceFixture.expectPixels(box(label).top - box(head).bottom, space(3));
        AppearanceFixture.expectPixels(box(recipients).top - box(choice).bottom, space(3));
        expect([box(thread).top >= box(recipients).bottom, recipients.nextElementSibling === thread]).toEqual([true, true]);
        AppearanceFixture.expectPixels(box(choice).left, box(label).left);
        AppearanceFixture.expectPixels(box(choice).right, box(aside).right - space(3));
        AppearanceFixture.expectPixels(box(choice).top - box(label).bottom, space(3));
        AppearanceFixture.expectPixels(Number.parseFloat(labelStyle.fontSize), AppearanceFixture.measureLook("text-small"));
        AppearanceFixture.expectPixels(Number.parseFloat(labelStyle.lineHeight), AppearanceFixture.measureLook("line-label"));
        expect(labelStyle.fontWeight).toBe(getComputedStyle(element()).getPropertyValue("--nol-weight-emphasis").trim());
        expect(Math.abs(box(message).top + box(message).height / 2 - (box(toggle).top + box(toggle).height / 2))).toBeLessThanOrEqual(1);
        expect([message.tagName, unitStyle.paddingLeft, unitStyle.paddingTop, unitStyle.borderTopWidth, unitStyle.backgroundColor, unitStyle.cursor, unitStyle.textAlign])
          .toEqual(["BUTTON", "0px", "0px", "0px", expect.stringMatching(/^rgba\(.*, 0\)$/u), "pointer", "start"]);
        AppearanceFixture.expectPixels(box(name).left, box(role).left);
        AppearanceFixture.expectPixels(box(role).top, box(name).bottom);
        expect([nameStyle.paddingLeft, nameStyle.paddingTop, nameStyle.borderTopWidth, nameStyle.fontWeight]).toEqual(["0px", "0px", "0px",
          getComputedStyle(element()).getPropertyValue("--nol-weight-emphasis").trim()]);
      });
    });

    it("sizes the cards, hangs each leader under its department, its members first in a row with its nested departments, as wide as a unit, and joins the departments to you through one bar", async () => {
      await create();
      element().style.width = "100rem";
      element().style.height = "76rem";
      await actualSize();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      const line = (view: Element, pseudo: string): CSSStyleDeclaration => getComputedStyle(view, pseudo);
      await Wait.until(() => {
        const design = department("Design");
        const build = department("Build");
        const designCard = one(":scope > .department", design);
        const leader = one(":scope > .leader", design);
        const stem = one(":scope > .stem", design);
        const members = one(":scope > .kids", design);
        const report = Required.of(card("Bob").closest<HTMLElement>(".kid"));
        const member = one(":scope > .self", report);
        const ui = one(":scope > .department", department("UI"));
        const owner = one(".owner");
        const kids = one(".chart .tree > .kids");

        for (const view of [owner, designCard, leader, one(":scope > .department", build), ui])
          AppearanceFixture.expectPixels(box(view).width, 15 * rem);
        AppearanceFixture.expectPixels(box(member).width, 15 * rem);
        AppearanceFixture.expectPixels(box(stem).height, space(3));
        AppearanceFixture.expectPixels(box(stem).left + box(stem).width / 2, box(designCard).left + box(designCard).width / 2);
        AppearanceFixture.expectPixels(box(leader).top - box(designCard).bottom, space(3));
        AppearanceFixture.expectPixels(box(leader).left, box(designCard).left);
        AppearanceFixture.expectPixels(box(members).left + box(members).width / 2, box(leader).left + box(leader).width / 2);
        AppearanceFixture.expectPixels(box(member).top - box(leader).bottom, space(3) * 2);
        AppearanceFixture.expectPixels(box(ui).top, box(member).top);
        AppearanceFixture.expectPixels(box(ui).left - box(member).right, space(4));
        expect([all(".reports", design).length, report.nextElementSibling, line(members, "::before").borderLeftStyle, line(report, "::after").borderLeftStyle,
          line(report, "::before").borderTopStyle]).toEqual([0, department("UI"), "solid", "solid", "solid"]);
        for (const length of [line(members, "::before").height, line(report, "::after").height])
          AppearanceFixture.expectPixels(Number.parseFloat(length), space(3));
        AppearanceFixture.expectPixels(Number.parseFloat(line(report, "::before").left), box(report).width / 2);
        AppearanceFixture.expectPixels(box(kids).top - box(owner).bottom, 0);
        AppearanceFixture.expectPixels(box(designCard).top - box(kids).top, space(3) * 2);
        AppearanceFixture.expectPixels(box(owner).left + box(owner).width / 2, box(kids).left + box(kids).width / 2);
        AppearanceFixture.expectPixels(box(build).left - box(design).right, 0);
        AppearanceFixture.expectPixels(Number.parseFloat(line(design, "::before").left), box(design).width / 2);
        AppearanceFixture.expectPixels(Number.parseFloat(line(build, "::before").right), box(build).width / 2);
        AppearanceFixture.expectPixels(Number.parseFloat(line(design, "::after").height), space(3));
        expect(getComputedStyle(one(":scope > .department .department-name", design)).fontWeight)
          .toBe(getComputedStyle(element()).getPropertyValue("--nol-weight-emphasis").trim());
      });
    });

    it("routes a message along the lines from you down the bar and a department's stem to a member beside its nested department, and from that department's leader to the member over the bar they share, with the pulse drawn over the cards", async () => {
      holdFlows();
      await create();
      await actualSize();
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      const tree = one(".chart .tree");
      const scale = box(tree).width / FlowFrame.layoutWidthOf(tree);
      const at = (x: number, y: number): FlowPoint => new FlowPoint(x, y);
      const points = (): FlowPoint[] => FlowLine.pointsOf(line()).map(t => at(box(tree).left + t.x * scale, box(tree).top + t.y * scale));
      const expectRoute = (shown: readonly FlowPoint[], listed: readonly FlowPoint[]): void => {
        const expected = listed.filter((point, i) => i === 0 || Math.hypot(point.x - (listed.at(i - 1)?.x ?? 0), point.y - (listed.at(i - 1)?.y ?? 0)) > 0.01);
        expect(shown.length).toBe(expected.length);
        expected.forEach((point, i) => {
          AppearanceFixture.expectPixels(shown.at(i)?.x ?? Number.NaN, point.x);
          AppearanceFixture.expectPixels(shown.at(i)?.y ?? Number.NaN, point.y);
        });
      };
      const middle = (view: Element): number => box(view).left + box(view).width / 2;
      const design = department("Design");
      const ui = department("UI");
      const kids = one(".chart .tree > .kids");
      const stem = one(":scope > .stem", design);
      const uiStem = one(":scope > .stem", ui);
      const members = one(":scope > .kids", design);
      const bob = card("Bob");
      const bobKid = Required.of(bob.closest<HTMLElement>(".kid"));
      const uiCard = one(":scope > .department", ui);
      const alice = card("Alice");
      const cards = all(".chart nol-teamrun-organization-card, .chart .department").filter(t => t !== uiCard && t !== alice);
      const crosses = (from: FlowPoint, to: FlowPoint, view: Element): boolean => {
        const inside = box(view);
        const across = Math.max(Math.min(from.x, to.x), inside.left + 1) < Math.min(Math.max(from.x, to.x), inside.right - 1)
          || (from.x === to.x && from.x > inside.left + 1 && from.x < inside.right - 1);
        const down = Math.max(Math.min(from.y, to.y), inside.top + 1) < Math.min(Math.max(from.y, to.y), inside.bottom - 1)
          || (from.y === to.y && from.y > inside.top + 1 && from.y < inside.bottom - 1);
        return across && down;
      };
      const toBob = [at(middle(members), box(members).top), at(middle(members), box(bobKid).top), at(middle(bob), box(bobKid).top), at(middle(bob), box(bob).top)];

      const youRoute = (): FlowPoint[] => [at(middle(kids), box(kids).top), at(middle(kids), box(design).top), at(middle(design), box(design).top),
        at(middle(design), box(one(":scope > .department", design)).top), at(middle(stem), box(stem).top), at(middle(stem), box(card("Alice")).top), ...toBob];
      const reviewerRoute = (): FlowPoint[] => [at(middle(uiStem), box(card("Code Reviewer")).top), at(middle(uiStem), box(uiStem).top), at(middle(uiCard), box(uiCard).top),
        at(middle(uiCard), box(ui).top), at(middle(members), box(ui).top), at(middle(bob), box(bobKid).top), at(middle(bob), box(bob).top)];

      await flow(asked, answer("r1", asked, "bob", MessageStatus.Pending));
      await Wait.until(() => expectRoute(points(), youRoute()));
      await flow(forwarded, answer("r2", forwarded, "bob", MessageStatus.Pending));
      await Wait.until(() => expectRoute(points(), reviewerRoute()));
      const fromReviewer = points();
      const pulse = one(".nol-teamrun-flow-overlay .pulse");
      const motion = pulse.getAnimations().at(0);
      if (Object.isUndefined(motion))
        throw new PartReadError("The pulse doesn't move.");
      motion.pause();
      const layers = [".lines", ".pulse"].map(t => getComputedStyle(one(`.nol-teamrun-flow-overlay ${t}`)).zIndex);
      const centreAt = (time: number): FlowPoint => {
        motion.currentTime = time;
        return at(box(pulse).left + box(pulse).width / 2, box(pulse).top + box(pulse).height / 2);
      };
      const pulseEnds = [centreAt(0), centreAt(Resources.organizationFlowPulseDuration)];
      await end(".pulse");
      const overlay = getComputedStyle(one(".nol-teamrun-flow-overlay"));

      expectRoute(pulseEnds, [fromReviewer.at(0) ?? at(Number.NaN, Number.NaN), fromReviewer.at(-1) ?? at(Number.NaN, Number.NaN)]);
      expect([box(ui).top, middle(bob) < middle(members), middle(members) < middle(uiCard)]).toEqual([box(bobKid).top, true, true]);
      expect(fromReviewer.slice(1).flatMap((point, i) => cards.filter(t => crosses(fromReviewer.at(i) ?? point, point, t)).map(t => (t.textContent ?? "").trim().slice(0, 12))))
        .toEqual([]);
      await Wait.until(() => {
        const glow = box(one(".nol-teamrun-flow-overlay .glow"));
        AppearanceFixture.expectPixels(glow.left, box(bob).left);
        AppearanceFixture.expectPixels(glow.top, box(bob).top);
        AppearanceFixture.expectPixels(glow.width, box(bob).width);
        AppearanceFixture.expectPixels(glow.height, box(bob).height);
      });
      expect([overlay.pointerEvents, getComputedStyle(tree).isolation, layers]).toEqual(["none", "isolate", ["-1", "1"]]);
    });

    it("lays your direct reports first in the row of departments under you, each card as wide as a unit's, level with the departments' heads", async () => {
      await create(() => {
        organization = SampleData.organizationOf([new Department("design", "Design", "department", OrganizationParent.person, "alice", 0, "c", "u"),
          new Department("build", "Build", "department", OrganizationParent.person, null, 1, "c", "u")],
          [new TeammatePlacement("alice", OrganizationParent.department("design"), 0),
            new TeammatePlacement("bob", OrganizationParent.department("design"), 1),
            new TeammatePlacement("reviewer", OrganizationParent.person, 0), new TeammatePlacement("offline", OrganizationParent.person, 1)]);
      });
      await actualSize();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      await Wait.until(() => {
        const owner = one(".owner");
        const kids = one(".chart .tree > .kids");
        const reviewer = card("Code Reviewer");
        const offline = card("Offline");
        const design = one(":scope > .department", department("Design"));
        const named = all(":scope > .kid", kids).map(t => t.querySelector(":scope > .self .name, :scope > .department .department-name")?.textContent?.trim());

        expect([all(".chart .tree > .reports").length, named]).toEqual([0, ["Code Reviewer", "Offline", "Design", "Build"]]);
        for (const view of [reviewer, offline, design])
          AppearanceFixture.expectPixels(box(view).width, 15 * rem);
        AppearanceFixture.expectPixels(box(kids).left + box(kids).width / 2, box(owner).left + box(owner).width / 2);
        AppearanceFixture.expectPixels(box(reviewer).top - box(owner).bottom, space(3) * 2);
        AppearanceFixture.expectPixels(box(offline).top, box(reviewer).top);
        AppearanceFixture.expectPixels(box(design).top, box(reviewer).top);
        AppearanceFixture.expectPixels(box(offline).left - box(reviewer).right, space(4));
        AppearanceFixture.expectPixels(box(design).left - box(offline).right, space(4));
      });
    });

    it.each([24, 47.75, 48, 120])("lays the chat panel out across the messages in a %drem view, for a group and a teammate, its composer's card inset as far as the To choice", async width => {
      await create();
      element().style.width = `${width}rem`;
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      const border = (): number => Number.parseFloat(getComputedStyle(one("aside.messages")).borderLeftWidth);
      const across = (): number => {
        const inner = box(one(".body")).width;
        if (width < 48)
          return inner;
        const free = inner - 57 * rem;
        if (free >= 0)
          return 22 * rem + free / 1000;
        const shrinks = 22 * rem - border();
        return 22 * rem + free * shrinks / (35 * rem + shrinks);
      };
      const laidOut = (): HTMLElement => {
        const aside = one("aside.messages");
        const panel = one(":scope > nol-teamrun-organization-chat", aside);
        const title = box(one(".nol-teamrun-organization-chat-title", panel));
        const composer = box(one("nol-teamrun-composer", panel));
        const composerCard = box(one(".nol-teamrun-composer-card", panel));
        AppearanceFixture.expectPixels(box(aside).width, across());
        AppearanceFixture.expectPixels(box(panel).left, box(aside).left + border());
        AppearanceFixture.expectPixels(box(panel).right, box(aside).right);
        AppearanceFixture.expectPixels(title.right, box(panel).right - space(3));
        AppearanceFixture.expectPixels(composer.left, box(panel).left);
        AppearanceFixture.expectPixels(composer.right, box(panel).right);
        AppearanceFixture.expectPixels(composerCard.left, box(panel).left + space(3));
        AppearanceFixture.expectPixels(composerCard.right, box(panel).right - space(3));
        AppearanceFixture.expectPixels(composer.bottom - composerCard.bottom, space(3));
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
        return panel;
      };

      await Wait.until(() => {
        const group = laidOut();
        const icon = box(one(".nol-teamrun-organization-chat-icon", group));
        const title = box(one(".nol-teamrun-organization-chat-title", group));
        const choice = box(one(".to-choice", group));
        const composerCard = box(one(".nol-teamrun-composer-card", group));
        AppearanceFixture.expectPixels(icon.left, box(group).left + space(3));
        AppearanceFixture.expectPixels(title.left, icon.right + space(2));
        AppearanceFixture.expectPixels(choice.left, box(group).left + space(3));
        AppearanceFixture.expectPixels(choice.right, box(group).right - space(3));
        AppearanceFixture.expectPixels(composerCard.left, choice.left);
        AppearanceFixture.expectPixels(composerCard.right, choice.right);
        const rows = all(".nol-teamrun-organization-recipient", group);
        for (const row of rows) {
          AppearanceFixture.expectPixels(box(row).left, box(group).left + space(1));
          AppearanceFixture.expectPixels(box(row).right, box(group).right - space(1));
          AppearanceFixture.expectPixels(box(one(".nol-teamrun-organization-recipient-status", row)).right, box(row).right - space(2));
        }
        expect([rows.length > 0, box(Required.of(rows.at(-1))).bottom <= composerCard.top]).toEqual([true, true]);
      });
      one(".name", card("Alice")).click();
      await Wait.until(() => expect(texts("aside.messages .nol-teamrun-organization-chat-title")).toEqual(["Chat with Alice"]));
      await Wait.until(() => {
        const teammate = laidOut();
        AppearanceFixture.expectPixels(box(one(".nol-teamrun-organization-chat-title", teammate)).left, box(teammate).left + space(3));
        AppearanceFixture.expectPixels(box(one(".history", teammate)).bottom, box(one("nol-teamrun-composer", teammate)).top);
        AppearanceFixture.expectPixels(box(one(".nol-teamrun-composer-card", teammate)).left, box(one(".to-choice", teammate)).left);
        expect(getComputedStyle(one("aside.messages")).borderLeftWidth).toBe(width < 48 ? "0px" : "1px");
      });
    });

    it.each([ThemeMode.Light, ThemeMode.Dark])("hides the chat from the header's Chat toggle, the chart taking the freed width at the same zoom and place, and shows it again with its recipient, draft and scroll, keeping the choice on the server, in %s", async mode => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      const aliceChat = new Chat("org-alice", null, "alice", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false,
        false, null, new OrganizationChat("my-organization", "alice"));
      const lower = "\nLower line".repeat(9);
      const lines = (chatId: string): Message[] => Array.from({ length: 20 }, (_, index) => new Message(`m${index}`, chatId, index, MessageAuthor.User, null,
        MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Line ${index}${lower}`)], null, SampleData.timestamp, null, SampleData.timestamp));
      await create(context => context
        .answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [aliceChat.toJson()] : [])
        .answer(MethodName.MessagePage, t => SampleData.page(lines(MessagePageParams.fromJson(t).chatId), false, false).toJson()));
      const box = (selector: string): DOMRect => one(selector).getBoundingClientRect();
      const toggle = (): HTMLElement => one(".top .chat-shown");
      const looks = (): unknown[] => [toggle().textContent?.trim(), toggle().classList.contains("nol-button-secondary"), toggle().getAttribute("aria-pressed")];
      const viewport = (): HTMLElement => one("aside.messages .nol-virtual-list-viewport");
      const draft = (): string | null => {
        const field = one("aside.messages nol-teamrun-composer textarea");
        return field instanceof HTMLTextAreaElement ? field.value : null;
      };
      const place = (): number[] => [box(".chart .tree").left - box(".chart").left, box(".chart .tree").top - box(".chart").top, box(".chart .tree").width];
      const listShape = (): string => `${all("[data-nol-row]", viewport()).length} ${viewport().scrollHeight} ${viewport().scrollTop}`;
      const rowsMeasuredAsync = (): Promise<void> => new Promise<void>(resolve => {
        const observer = new ResizeObserver(() => {
          observer.disconnect();
          resolve();
        });
        for (const row of all("[data-nol-row]", viewport()))
          observer.observe(row);
      });
      one(".name", card("Alice")).click();
      await Wait.until(() => expect(viewport().scrollHeight).toBeGreaterThan(viewport().clientHeight * 2));
      await userEvent.fill(one("aside.messages nol-teamrun-composer textarea"), "Status?");
      viewport().dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
      viewport().scrollTop = viewport().scrollHeight / 3;
      viewport().dispatchEvent(new Event("scroll"));
      await Wait.until(async () => {
        const before = listShape();
        await rowsMeasuredAsync();
        await fixture.whenStable();
        const shown = viewport().getBoundingClientRect();
        const rows = all("[data-nol-row]", viewport()).map(t => t.getBoundingClientRect());
        expect([listShape(), viewport().scrollTop > 0, rows.some(t => t.top <= shown.top), rows.some(t => t.bottom >= shown.bottom)])
          .toEqual([before, true, true, true]);
      }, { timeout: 5_000 });
      const scrolled = viewport().scrollTop;
      const bottom = viewport().scrollHeight - viewport().clientHeight;
      const shownLooks = looks();
      const shownChart = box(".chart");
      const shownMessages = box("aside.messages");
      const shownPlace = place();

      toggle().click();
      await Wait.until(() => {
        expect([saves.length, looks()]).toEqual([1, ["forumChat", true, "false"]]);
        AppearanceFixture.expectPixels(box(".chart").width, box(".body").width);
      });
      await measuredAsync();
      for (const [index, value] of place().entries())
        AppearanceFixture.expectPixels(value, shownPlace[index] ?? Number.NaN);
      const hiddenLooks = looks();
      const hiddenChart = box(".chart");
      const hiddenBody = box(".body");
      const hiddenMessages = all("aside.messages").map(t => [t.hidden, getComputedStyle(t).visibility]);
      const hiddenPanel = box("aside.messages");
      const hiddenPlace = place();
      toggle().click();
      await Wait.until(() => {
        expect(saves).toHaveLength(2);
        AppearanceFixture.expectPixels(viewport().scrollTop, scrolled);
        AppearanceFixture.expectPixels(box(".chart").width, shownChart.width);
        AppearanceFixture.expectPixels(box("aside.messages").left, shownMessages.left);
        AppearanceFixture.expectPixels(box("aside.messages").width, shownMessages.width);
      });

      AppearanceFixture.expectPixels(hiddenChart.left, hiddenBody.left);
      AppearanceFixture.expectPixels(hiddenChart.width, hiddenBody.width);
      AppearanceFixture.expectPixels(hiddenChart.width, shownChart.width + shownMessages.width);
      AppearanceFixture.expectPixels(hiddenPanel.width, shownMessages.width);
      AppearanceFixture.expectPixels(hiddenPanel.height, shownMessages.height);
      for (const [index, value] of hiddenPlace.entries())
        AppearanceFixture.expectPixels(value, shownPlace[index] ?? Number.NaN);
      expect([shownLooks, hiddenLooks, hiddenMessages, looks(), texts("aside.messages .nol-teamrun-organization-chat-title"), draft(), scrolled > 0 && scrolled < bottom])
        .toEqual([["forumChat", false, "true"], ["forumChat", true, "false"], [[true, "hidden"]], ["forumChat", false, "true"], ["Chat with Alice"], "Status?", true]);
      expect(saves.map(t => OrganizationLayout.fromJson(t).isChatShown)).toEqual([false, true]);
    });

    it("has its teammate's chat in view only while the header's Chat toggle shows it, by the recipient chosen last", async () => {
      const chats = ["alice", "bob"].map(t => new Chat(`org-${t}`, null, t, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [],
        false, false, null, new OrganizationChat("my-organization", t)).toJson());
      await create(context => context.answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? chats : []));
      const expectViewed = (title: string, viewed: readonly string[]): Promise<void> => Wait.until(() =>
        expect([texts("aside.messages .nol-teamrun-organization-chat-title"), ChatStoreService.of(context).viewedConversations()]).toEqual([[title], viewed]));
      one(".name", card("Alice")).click();
      await expectViewed("Chat with Alice", ["org-alice"]);

      one(".top .chat-shown").click();
      await expectViewed("Chat with Alice", []);
      one(".name", card("Bob")).click();
      await expectViewed("Chat with Bob", []);
      one(".top .chat-shown").click();

      await expectViewed("Chat with Bob", ["org-bob"]);
    });

    it("gives a narrow view's chart the body's whole height while the chat under it is hidden, keeping the hidden chat as wide as the body and as tall as shown, and puts the chat back under the chart when shown, the chart giving up height only once the chat is down to its own", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await create();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const box = (selector: string): DOMRect => one(selector).getBoundingClientRect();
      for (const height of ["76rem", "40rem"]) {
        element().style.width = "40rem";
        element().style.height = height;
        const body = one(".body");
        const inner = (): number => body.getBoundingClientRect().width - (body.offsetWidth - body.clientWidth);
        await Wait.until(() => {
          AppearanceFixture.expectPixels(box(".chart").height, Math.min(32 * rem, body.getBoundingClientRect().height - box("aside.messages").height));
          AppearanceFixture.expectPixels(box("aside.messages").width, inner());
        });
        const shownChart = box(".chart");
        const shownMessages = box("aside.messages");
        const shownBodyWidth = inner();

        one(".top .chat-shown").click();
        await Wait.until(() => {
          expect(one("aside.messages").hidden).toBe(true);
          AppearanceFixture.expectPixels(box(".chart").top, body.getBoundingClientRect().top);
          AppearanceFixture.expectPixels(box(".chart").bottom, body.getBoundingClientRect().bottom);
        });
        const hiddenChart = box(".chart");
        const hiddenMessages = box("aside.messages");
        const bodyBox = body.getBoundingClientRect();
        const hiddenBodyWidth = inner();
        one(".top .chat-shown").click();
        await Wait.until(() => expect(one("aside.messages").hidden).toBe(false));

        AppearanceFixture.expectPixels(shownChart.height, Math.min(32 * rem, bodyBox.height - shownMessages.height));
        AppearanceFixture.expectPixels(hiddenChart.top, bodyBox.top);
        AppearanceFixture.expectPixels(hiddenChart.bottom, bodyBox.bottom);
        AppearanceFixture.expectPixels(hiddenChart.left, shownChart.left);
        AppearanceFixture.expectPixels(hiddenChart.width, shownChart.width);
        AppearanceFixture.expectPixels(shownMessages.width, shownBodyWidth);
        AppearanceFixture.expectPixels(hiddenMessages.width, hiddenBodyWidth);
        AppearanceFixture.expectPixels(hiddenMessages.height, shownMessages.height);
        const sizes = (rect: DOMRect): number[] => [rect.left, rect.top, rect.width, rect.height];
        await Wait.until(() => {
          const again = [...sizes(box(".chart")), ...sizes(box("aside.messages"))];
          for (const [index, value] of [...sizes(shownChart), ...sizes(shownMessages)].entries())
            AppearanceFixture.expectPixels(again[index] ?? Number.NaN, value);
        });
      }
    });

    const expectComposerKeptAsync = async (yielding: string): Promise<void> => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const box = (selector: string): DOMRect => one(selector).getBoundingClientRect();
      const measureAsync = async (height: string): Promise<NarrowChatHeights> => {
        element().style.width = "40rem";
        element().style.height = height;
        const body = one(".body");
        const measure = (): NarrowChatHeights => new NarrowChatHeights(box("aside.messages nol-teamrun-composer").bottom,
          Math.min(element().getBoundingClientRect().bottom, box("aside.messages").bottom), box(".chart").height, box("aside.messages").height,
          box(`aside.messages ${yielding}`).height, body.scrollHeight - body.clientHeight);
        await Wait.until(() => expect([measure().isComposerInside, measure().scroll]).toEqual([true, 0]));
        return measure();
      };

      const tall = await measureAsync("76rem");
      const usual = await measureAsync("64rem");
      const short = await measureAsync("44rem");

      AppearanceFixture.expectPixels(tall.chart, 32 * rem);
      AppearanceFixture.expectPixels(tall.panel, 30 * rem);
      AppearanceFixture.expectPixels(usual.chart, 32 * rem);
      expect([usual.isComposerInside, usual.panel < tall.panel, usual.yielding < tall.yielding, usual.scroll, short.isComposerInside, short.yielding < usual.yielding,
        short.chart < usual.chart, short.chart >= 12 * rem - 0.5, short.scroll]).toEqual([true, true, true, 0, true, true, true, true, 0]);
    };

    it("keeps a narrow view's whole composer inside the chat panel and the view, the department chat's recipients giving up height first and the chart only once the chat is down to its head, To and composer", async () => {
      await create();

      await expectComposerKeptAsync(".nol-teamrun-organization-recipients");
    });

    it("keeps a narrow view's whole composer inside the chat panel and the view with a teammate's chat open, its long history giving up height first and the chart only once the chat is down to its head, To and composer", async () => {
      const aliceChat = new Chat("org-alice", null, "alice", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false,
        false, null, new OrganizationChat("my-organization", "alice"));
      const lines = (chatId: string): Message[] => Array.from({ length: 80 }, (_, index) => new Message(`m${index}`, chatId, index, MessageAuthor.User, null,
        MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Line ${index}`)], null, SampleData.timestamp, null, SampleData.timestamp));
      await create(context => context
        .answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [aliceChat.toJson()] : [])
        .answer(MethodName.MessagePage, t => SampleData.page(lines(MessagePageParams.fromJson(t).chatId), false, false).toJson()));
      const viewport = (): HTMLElement => one("aside.messages .nol-virtual-list-viewport");
      one(".name", card("Alice")).click();
      await Wait.until(() => expect(viewport().scrollHeight).toBeGreaterThan(viewport().clientHeight * 2));

      await expectComposerKeptAsync(".history");
    });

    it.each([new NarrowedViewCase("40rem", "64rem"), new NarrowedViewCase("80rem", "48rem")])("keeps every card of the chart inside the canvas and clear of its map and zoom bar when a wide view narrows to $width by $height, with the chat shown, hidden and shown again", async ({ width, height }) => {
      const meets = (a: DOMRect, b: DOMRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const holds = (outer: DOMRect, inner: DOMRect): boolean => outer.left <= inner.left && inner.right <= outer.right && outer.top <= inner.top && inner.bottom <= outer.bottom;
      const misplaced = (): string[] => {
        const area = one("nol-canvas").getBoundingClientRect();
        const controls = [one(".nol-canvas-map"), one(".nol-canvas-bar")].filter(t => getComputedStyle(t).visibility === "visible").map(t => t.getBoundingClientRect());
        return all("nol-teamrun-organization-card").filter(t => !holds(area, t.getBoundingClientRect()) || controls.some(u => meets(t.getBoundingClientRect(), u)))
          .map(t => t.querySelector(".name")?.textContent?.trim() ?? String.empty);
      };
      const expectPlacedAsync = async (): Promise<void> => {
        await Wait.until(() => expect(misplaced()).toEqual([]));
        expect(all("nol-teamrun-organization-card").length).toBe(4);
      };
      await create();
      await fittedAsync();
      await expectPlacedAsync();

      element().style.width = width;
      element().style.height = height;
      await expectPlacedAsync();
      one(".top .chat-shown").click();
      await Wait.until(() => expect(one("aside.messages").hidden).toBe(true));
      await expectPlacedAsync();
      one(".top .chat-shown").click();
      await Wait.until(() => expect(one("aside.messages").hidden).toBe(false));
      await expectPlacedAsync();
    });

    it("opens with the chart across the whole width and the toggle off when its organization's layout keeps the chat hidden", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      await create(context => context.answer(MethodName.OrganizationLayoutRead, () => new OrganizationLayout().withChatShown(false).toJson()));
      await Wait.until(() => {
        expect(one(".top .chat-shown").getAttribute("aria-pressed")).toBe("false");
        AppearanceFixture.expectPixels(one(".chart").getBoundingClientRect().width, one(".body").getBoundingClientRect().width);
      });
      expect([one("aside.messages").hidden, getComputedStyle(one("aside.messages")).visibility, saves]).toEqual([true, "hidden", []]);
    });

    it("fills the space under the header with the canvas and the messages beside it, 22rem wide as the chart takes the rest, fits the chart at 100% a step below its top, and floats the canvas's tools a step inside its bottom right", async () => {
      await create();
      element().style.width = "100rem";
      element().style.height = "76rem";
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const box = (selector: string): DOMRect => one(selector).getBoundingClientRect();
      await fittedAsync();
      await Wait.until(() => {
        const host = element().getBoundingClientRect();
        const top = box(".top");
        const canvas = box(".chart > nol-canvas");
        const messages = box("aside.messages");
        const bar = box(".chart .nol-canvas-bar");
        const tree = box(".chart .tree");
        const space = AppearanceFixture.measureLook("space-3");

        AppearanceFixture.expectPixels(canvas.top, top.bottom);
        AppearanceFixture.expectPixels(canvas.left, host.left);
        AppearanceFixture.expectPixels(canvas.right, messages.left);
        AppearanceFixture.expectPixels(messages.right, host.right);
        AppearanceFixture.expectPixels(canvas.bottom, host.bottom);
        AppearanceFixture.expectPixels(messages.top, canvas.top);
        AppearanceFixture.expectPixels(messages.bottom, canvas.bottom);
        AppearanceFixture.expectPixels(messages.width, 22 * rem + (host.width - 57 * rem) / 1000);
        AppearanceFixture.expectPixels(bar.right, canvas.right - space);
        AppearanceFixture.expectPixels(bar.bottom, canvas.bottom - space);
        expect([texts(".chart .nol-canvas-zoom"), tree.top >= canvas.top + space - 0.5, tree.top - canvas.top < box(".owner").height, all(".chart .nol-canvas-hint").map(u => getComputedStyle(u).display)])
          .toEqual([["100%"], true, true, ["none"]]);
      });
    });

    it("keeps the cards at their widths while editing, with a unit's Edit button and a card's choices and buttons inside the cards' padding", async () => {
      await create();
      element().style.width = "72rem";
      element().style.height = "60rem";
      one(".top .edit").click();
      await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("true"));
      await actualSize();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const inset = AppearanceFixture.measureLook("space-3") + 1;
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      await Wait.until(() => {
        const design = department("Design");
        const unit = box(one(":scope > .department", design));
        const toggle = box(one(":scope > .department .department-toggle", design));
        const name = box(one(":scope > .department .department-name", design));
        const edit = box(one(":scope > .department .edit-unit", design));
        const bob = box(card("Bob"));
        const move = box(one(".move", card("Bob")));
        const drop = box(one(".remove", card("Bob")));
        const tune = box(one(".tune", card("Bob")));

        AppearanceFixture.expectPixels(unit.width, 15 * rem);
        AppearanceFixture.expectPixels(bob.width, 15 * rem);
        AppearanceFixture.expectPixels(toggle.left, unit.left + inset);
        AppearanceFixture.expectPixels(edit.right, unit.right - inset);
        AppearanceFixture.expectPixels(edit.top + edit.height / 2, name.top + name.height / 2);
        AppearanceFixture.expectPixels(move.left, bob.left + inset);
        AppearanceFixture.expectPixels(move.right, bob.right - inset);
        AppearanceFixture.expectPixels(tune.right, bob.right - inset);
        expect([name.right <= edit.left, drop.right <= tune.left, texts(".chart .nol-canvas-zoom")]).toEqual([true, true, ["100%"]]);
      });
    });

    it("wraps your direct reports after four columns, filling each row in placement order before the next", async () => {
      const named = (id: string, name: string): Teammate => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t");
      const team = [named("fay", "Fay"), named("ada", "Ada"), named("eve", "Eve"), named("bea", "Bea"), named("dee", "Dee"), named("cy", "Cy")];
      await create(t => {
        organization = SampleData.organizationOf([], team.map(u => new TeammatePlacement(u.id, OrganizationParent.person, ["ada", "bea", "cy", "dee", "eve", "fay"].indexOf(u.id))));
        t.answer(MethodName.TeammateList, () => team.map(u => u.toJson()));
      });
      await actualSize();
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      await Wait.until(() => {
        const reports = one(".chart .tree > .reports");
        const ada = box(card("Ada"));
        const bea = box(card("Bea"));
        const dee = box(card("Dee"));
        const eve = box(card("Eve"));
        const fay = box(card("Fay"));

        expect(texts(":scope > .report > .self .name", reports)).toEqual(["Ada", "Bea", "Cy", "Dee", "Eve", "Fay"]);
        AppearanceFixture.expectPixels(bea.top, ada.top);
        AppearanceFixture.expectPixels(box(card("Cy")).top, ada.top);
        AppearanceFixture.expectPixels(dee.top, ada.top);
        AppearanceFixture.expectPixels(fay.top, eve.top);
        AppearanceFixture.expectPixels(eve.left, ada.left);
        AppearanceFixture.expectPixels(fay.left, bea.left);
        AppearanceFixture.expectPixels(eve.top - ada.bottom, space(3) * 2);
        AppearanceFixture.expectPixels(dee.right - ada.left, box(reports).width);
      });
    });

    it("routes a message to a report below the grid's first row along the bus, down the grid's left rail and along its own row's bar", async () => {
      const named = (id: string, name: string): Teammate => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t");
      const team = [named("fay", "Fay"), named("ada", "Ada"), named("eve", "Eve"), named("bea", "Bea"), named("dee", "Dee"), named("cy", "Cy")];
      await create(t => {
        organization = SampleData.organizationOf([], team.map(u => new TeammatePlacement(u.id, OrganizationParent.person, ["ada", "bea", "cy", "dee", "eve", "fay"].indexOf(u.id))));
        t.answer(MethodName.TeammateList, () => team.map(u => u.toJson()));
      });
      await actualSize();
      await flow(asked, answer("r1", asked, "fay", MessageStatus.Pending));
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      const tree = one(".chart .tree");
      await Wait.until(() => {
        const scale = box(tree).width / FlowFrame.layoutWidthOf(tree);
        const reports = one(".chart .tree > .reports");
        const middle = box(reports).left + box(reports).width / 2;
        const bus = box(reports).top + AppearanceFixture.measureLook("space-3") * scale;
        const fay = box(card("Fay"));
        const rail = box(card("Ada")).left - AppearanceFixture.measureLook("space-4") / 2 * scale;
        const bar = fay.top - AppearanceFixture.measureLook("space-3") * scale;
        const shown = FlowLine.pointsOf(line()).map(t => new FlowPoint(box(tree).left + t.x * scale, box(tree).top + t.y * scale));
        const expected = [new FlowPoint(middle, box(reports).top), new FlowPoint(middle, bus), new FlowPoint(rail, bus), new FlowPoint(rail, bar),
          new FlowPoint(fay.left + fay.width / 2, bar), new FlowPoint(fay.left + fay.width / 2, fay.top)];

        expect(shown.length).toBe(expected.length);
        expected.forEach((point, i) => {
          AppearanceFixture.expectPixels(shown.at(i)?.x ?? Number.NaN, point.x);
          AppearanceFixture.expectPixels(shown.at(i)?.y ?? Number.NaN, point.y);
        });
      });
    });

    it("hangs a teammate's reports and departments under its card at any depth, each card centred over its own, its reports a member wide in a grid and as wide as a unit first in a row with its departments", async () => {
      await create(() => {
        organization = SampleData.organizationOf([new Department("ui", "UI", "department", OrganizationParent.teammate("bob"), null, 0, "c", "u")],
          [new TeammatePlacement("alice", OrganizationParent.person, 0), new TeammatePlacement("bob", OrganizationParent.teammate("alice"), 0),
            new TeammatePlacement("reviewer", OrganizationParent.teammate("alice"), 1), new TeammatePlacement("offline", OrganizationParent.teammate("bob"), 0)]);
      });
      await actualSize();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      const centre = (view: Element): number => box(view).left + box(view).width / 2;
      await Wait.until(() => {
        const alice = card("Alice");
        const bob = card("Bob");
        const reviewer = card("Code Reviewer");
        const offline = card("Offline");
        const ui = one(":scope > .department", department("UI"));
        const bobNode = one(":scope > .reports > .report:nth-child(1)", one(".chart .tree > .reports > .report"));
        const reviewerNode = one(":scope > .reports > .report:nth-child(2)", one(".chart .tree > .reports > .report"));

        for (const view of [alice, bob, reviewer])
          AppearanceFixture.expectPixels(box(view).width, 13.25 * rem);
        AppearanceFixture.expectPixels(box(offline).width, 15 * rem);
        AppearanceFixture.expectPixels(box(bob).top - box(alice).bottom, space(3) * 2);
        AppearanceFixture.expectPixels(box(reviewer).top, box(bob).top);
        AppearanceFixture.expectPixels(box(reviewerNode).left - box(bobNode).right, space(4));
        AppearanceFixture.expectPixels((box(bobNode).left + box(reviewerNode).right) / 2, centre(alice));
        AppearanceFixture.expectPixels(centre(bob), centre(bobNode));
        AppearanceFixture.expectPixels(centre(reviewer), centre(reviewerNode));
        const under = one(":scope > .kids", bobNode);
        AppearanceFixture.expectPixels(box(offline).top - box(bob).bottom, space(3) * 2);
        AppearanceFixture.expectPixels(centre(under), centre(bob));
        AppearanceFixture.expectPixels(box(ui).top, box(offline).top);
        AppearanceFixture.expectPixels(box(ui).left - box(offline).right, space(4));
        expect([all(":scope > .reports", bobNode).length, box(ui).left >= box(bobNode).left, box(ui).right <= box(bobNode).right]).toEqual([0, true, true]);
      });
    });

    describe("while editing", () => {
      const chain = SampleData.organizationOf([], [new TeammatePlacement("alice", OrganizationParent.person, 0),
        new TeammatePlacement("bob", OrganizationParent.teammate("alice"), 0), new TeammatePlacement("offline", OrganizationParent.teammate("bob"), 0)]);
      const wide = SampleData.organizationOf([], [new TeammatePlacement("alice", OrganizationParent.person, 0),
        new TeammatePlacement("bob", OrganizationParent.teammate("alice"), 0), new TeammatePlacement("reviewer", OrganizationParent.teammate("alice"), 1)]);
      const box = (view: Element): DOMRect => view.getBoundingClientRect();
      const centre = (view: Element): number => box(view).left + box(view).width / 2;
      const nodeOf = (name: string): HTMLElement => Required.of(card(name).closest<HTMLElement>("nol-teamrun-organization-department"));
      const editAsync = async (shown: Organization, team: readonly Teammate[] = []): Promise<void> => {
        await create(t => {
          organization = shown;
          if (team.length > 0)
            t.answer(MethodName.TeammateList, () => team.map(u => u.toJson()));
        });
        element().style.width = "72rem";
        element().style.height = "60rem";
        one(".top .edit").click();
        await Wait.until(() => expect(one(".top .edit").getAttribute("aria-pressed")).toBe("true"));
        await actualSize();
      };
      const expectAddsUnder = (owner: HTMLElement, adds: HTMLElement): void => {
        const member = one(":scope > .add-member", adds);
        const other = one(":scope > button:last-child", adds);
        const line = getComputedStyle(adds, "::before");
        const next = adds.nextElementSibling;
        const reaches = !Object.isNull(next) && (next.classList.contains("reports") || next.classList.contains("kids"));
        AppearanceFixture.expectPixels(box(adds).top, box(owner).bottom);
        AppearanceFixture.expectPixels(member.getBoundingClientRect().top - box(owner).bottom, AppearanceFixture.measureLook("space-3"));
        AppearanceFixture.expectPixels((box(member).right + box(other).left) / 2, centre(owner));
        AppearanceFixture.expectPixels(box(other).left - box(member).right, AppearanceFixture.measureLook("space-2"));
        AppearanceFixture.expectPixels(box(adds).left + Number.parseFloat(line.left), centre(owner));
        expect(line.borderLeftStyle).toBe("solid");
        AppearanceFixture.expectPixels(box(adds).top + Number.parseFloat(line.height), reaches && !Object.isNull(next) ? box(next).top : box(member).top);
        if (reaches && !Object.isNull(next))
          expect(box(next).top).toBeGreaterThanOrEqual(box(adds).bottom);
      };

      it("puts each person's add row right under that person's card in a chain, the line from the card running through the row's middle to its reports", async () => {
        await editAsync(chain);

        await Wait.until(() => {
          expect([all(".chart .adds").length, all(".chart .tree > .kids").length]).toEqual([4, 0]);
          expectAddsUnder(one(".chart .tree > .owner"), one(".chart .tree > .adds"));
          for (const name of ["Alice", "Bob", "Offline"])
            expectAddsUnder(one(":scope > .self", nodeOf(name)), one(":scope > .adds", nodeOf(name)));
          expect(box(one(":scope > .adds", nodeOf("Alice"))).bottom).toBeLessThanOrEqual(box(card("Bob")).top);
          expect(box(one(":scope > .adds", nodeOf("Bob"))).bottom).toBeLessThanOrEqual(box(card("Offline")).top);
        });
      });

      it("draws a single report's connector straight down from the line above, with no bar", async () => {
        await editAsync(chain);
        await Wait.until(() => {
          const reports = all(".chart .reports");

          expect(all(".chart .report").map(t => getComputedStyle(t, "::after").display)).toEqual(["none", "none", "none"]);
          for (const view of reports)
            AppearanceFixture.expectPixels(box(view).left + Number.parseFloat(getComputedStyle(view, "::before").left), centre(one(":scope > .report > .self", view)));
        });
      });

      const bar = (view: Element): CSSStyleDeclaration => getComputedStyle(view, "::after");
      const barStart = (view: Element): number => box(view).left + Number.parseFloat(bar(view).left);
      const barEnd = (view: Element): number => box(view).right - Number.parseFloat(bar(view).right);
      const barTop = (view: Element): number => box(view).top + Number.parseFloat(bar(view).top);

      it("draws a wide tree's bar from its first report's middle to its last's, each report drawing its own part without a break", async () => {
        await editAsync(wide);
        await Wait.until(() => {
          const reports = one(":scope > .reports", nodeOf("Alice"));
          const first = one(":scope > .report:first-child", reports);
          const last = one(":scope > .report:last-child", reports);

          expect([first.classList.contains("row-start"), last.classList.contains("row-end"), bar(first).borderTopStyle]).toEqual([true, true, "solid"]);
          AppearanceFixture.expectPixels(barStart(first), centre(card("Bob")));
          AppearanceFixture.expectPixels(barStart(last), barEnd(first));
          AppearanceFixture.expectPixels(barEnd(last), centre(card("Code Reviewer")));
          AppearanceFixture.expectPixels(barTop(first), box(reports).top + AppearanceFixture.measureLook("space-3"));
          AppearanceFixture.expectPixels(barTop(last), barTop(first));
          expectAddsUnder(card("Alice"), one(":scope > .adds", nodeOf("Alice")));
        });
      });

      it("joins every row of a grid to its own bar, each row's first report but the last row's drawing a rail on the left to the next row's bar", async () => {
        const named = (id: string, name: string): Teammate => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t");
        const team = [named("ada", "Ada"), named("bea", "Bea"), named("cy", "Cy"), named("dee", "Dee"), named("eve", "Eve"), named("fay", "Fay")];
        await editAsync(SampleData.organizationOf([], team.map((t, i) => new TeammatePlacement(t.id, OrganizationParent.person, i))), team);
        await Wait.until(() => {
          const reports = one(".chart .tree > .reports");
          const shown = all(":scope > .report", reports);
          const parts = shown.slice(0, 4);
          const ada = Required.of(shown.at(0));
          const eve = Required.of(shown.at(4));
          const drawn = (line: CSSStyleDeclaration): boolean => line.display !== "none" && line.content !== "none";

          expect(shown.map(t => `${drawn(getComputedStyle(t, "::before"))} ${drawn(bar(t))}`))
            .toEqual(["true true", "true true", "true true", "true true", "true true", "true true"]);
          expect([bar(ada).borderLeftStyle, bar(eve).borderLeftStyle]).toEqual(["solid", "none"]);
          expect(box(card("Eve")).top).toBeGreaterThan(box(card("Ada")).bottom);
          AppearanceFixture.expectPixels(barStart(ada), box(ada).left - AppearanceFixture.measureLook("space-4") / 2);
          AppearanceFixture.expectPixels(barStart(eve), barStart(ada));
          AppearanceFixture.expectPixels(box(ada).bottom - Number.parseFloat(bar(ada).bottom), barTop(eve));
          AppearanceFixture.expectPixels(barEnd(Required.of(parts.at(-1))), centre(card("Dee")));
          AppearanceFixture.expectPixels(barEnd(Required.of(shown.at(-1))), centre(card("Fay")));
          parts.slice(1).forEach((view, i) => AppearanceFixture.expectPixels(barStart(view), barEnd(Required.of(parts.at(i)))));
        });
      });

      it("puts a department's add row under its leader and yours above the departments, each joined to the line below", async () => {
        await editAsync(sample);

        await Wait.until(() => {
          expectAddsUnder(one(".chart .tree > .owner"), one(".chart .tree > .adds"));
          expectAddsUnder(one(":scope > .leader", department("Design")), one(":scope > .adds", department("Design")));
          expectAddsUnder(one(":scope > .department", department("Build")), one(":scope > .adds", department("Build")));
          expect(box(one(":scope > .adds", department("Design"))).bottom).toBeLessThanOrEqual(box(card("Bob")).top);
        });
      });

      it("keeps Reports to on one line on every card", async () => {
        await editAsync(wide);
        await Wait.until(() => {
          const lines = all(".chart nol-teamrun-organization-card .move-label").map(t => {
            const range = document.createRange();
            range.selectNodeContents(t);
            return new Set([...range.getClientRects()].map(u => Math.round(u.top))).size;
          });

          expect(lines).toEqual([1, 1, 1]);
        });
      });
    });

    describe.each([new ViewSizeCase("the narrowest a document gets", 13.75, true), new ViewSizeCase("a wide window", 72, false)])("at $size", ({ width, wraps }) => {
      it("heads the view with its title for screen readers only, the status key on the left, then the headcount, Cards show and Edit structure half a step apart, wrapping under it when narrow, and fits the tree on the canvas clear of its tools", async () => {
        await create();
        element().style.width = `${width}rem`;
        element().style.height = "40rem";
        await measuredAsync();
        one(".chart .nol-canvas-fit").click();
        await fixture.whenStable();
        const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
        const box = (selector: string): DOMRect => one(selector).getBoundingClientRect();
        await Wait.until(() => {
          const top = box(".top");
          const title = box(".top .title");
          const headcount = box(".top .headcount");
          const tools = box(".top .tools");
          const key = box(".top .status-key");
          const cards = box(".top .cards-show");
          const chat = box(".top .chat-shown");
          const edit = box(".top .edit");
          const canvas = box(".chart > nol-canvas");
          const bar = box(".chart .nol-canvas-bar");
          const owner = box(".owner");
          const heading = getComputedStyle(one(".top .title"));

          expect([texts(".top .title"), one(".top .title").tagName, title.width, title.height, heading.position, heading.clipPath, heading.overflow])
            .toEqual([["My organization"], "H1", 1, 1, "absolute", "inset(50%)", "hidden"]);
          AppearanceFixture.expectPixels(key.left, top.left + space(4));
          expect(tools.right).toBeLessThanOrEqual(top.right - space(4) + 0.5);
          AppearanceFixture.expectPixels(canvas.top, top.bottom);
          AppearanceFixture.expectPixels(canvas.left, top.left);
          expect([owner.bottom <= bar.top || owner.right <= bar.left, owner.top >= canvas.top, owner.left >= canvas.left, all(".top .status-key nol-teamrun-teammate-status").length, texts(".top .tools .headcount")])
            .toEqual([true, true, true, 6, ["4 teammates · 3 units"]]);
          if (wraps) {
            AppearanceFixture.expectPixels(tools.left, key.left);
            AppearanceFixture.expectPixels(key.top - top.top, space(2));
            expect(tools.top).toBeGreaterThanOrEqual(key.bottom);
            return;
          }
          AppearanceFixture.expectPixels(edit.right, tools.right);
          AppearanceFixture.expectPixels(cards.left - headcount.right, space(2));
          AppearanceFixture.expectPixels(chat.left - cards.right, space(2));
          AppearanceFixture.expectPixels(edit.left - chat.right, space(2));
          AppearanceFixture.expectPixels(tools.right, top.right - space(4));
          AppearanceFixture.expectPixels(Math.min(...[key, headcount, cards, chat, edit].map(t => t.top)) - top.top, space(2));
          for (const view of [key, headcount, cards, chat, edit])
            expect(Math.abs(view.top + view.height / 2 - (top.top + (top.height - 1) / 2))).toBeLessThanOrEqual(0.5);
          expect(tools.left).toBeGreaterThan(key.right);
        });
      });
    });
  });

  describe.each([new SurfaceLookCase("the fixture theme", ThemeMode.Light, "panel"), new SurfaceLookCase("dark", ThemeMode.Dark, "raised")])("in $look's colours", ({ mode, surface }) => {
    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it("paints nothing behind itself, its borderless canvas and its frame, over the card the window draws, the canvas's half-pixel dots a rem apart, the messages behind a 1px line in the border colour, in light and dark", async () => {
      await create();
      await Wait.until(() => {
        const messages = one("aside.messages");
        const probe = document.createElement("span");
        element().append(probe);
        const colour = (name: string): string => {
          probe.style.color = `var(--nol-${name})`;
          return getComputedStyle(probe).color;
        };
        const border = colour("border");
        const dot = colour("menu-border");
        probe.remove();
        const style = getComputedStyle(messages);
        const canvas = getComputedStyle(one(".chart > nol-canvas"));
        const rem = getComputedStyle(document.documentElement).fontSize;

        const between: string[] = [];
        for (let part: Element | null = one(".chart > nol-canvas"); !Object.isNull(part) && part !== element().parentElement; part = part.parentElement)
          between.push(getComputedStyle(part).backgroundColor);
        expect(new Set(between)).toEqual(new Set(["rgba(0, 0, 0, 0)"]));
        expect([style.borderLeftColor, style.borderLeftStyle,
          style.borderLeftWidth, style.borderTopWidth, style.borderRightWidth, style.borderTopLeftRadius]).toEqual([border, "solid", "1px", "0px", "0px", "0px"]);
        expect([canvas.backgroundImage, canvas.backgroundSize, canvas.borderTopWidth, canvas.borderLeftWidth, canvas.borderTopLeftRadius])
          .toEqual([`radial-gradient(${dot} 0.5px, rgba(0, 0, 0, 0) 0.5px)`, `${rem} ${rem}`, "0px", "0px", "0px"]);
      });
    });

    it("draws the cards, departments and you on the panel's colour in light and the raised colour in dark, off the canvas's, a department's count on a filled badge, and a status's word in its colour", async () => {
      await create();
      await Wait.until(() => {
        const colour = (name: string): string => {
          const probe = document.createElement("span");
          probe.style.color = `var(--nol-${name})`;
          element().append(probe);
          const value = getComputedStyle(probe).color;
          probe.remove();
          return value;
        };
        const count = one(":scope > .department .department-count", department("Design"));
        const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

        expect([one(".owner"), one(":scope > .department", department("Design")), card("Alice")].map(t => getComputedStyle(t).backgroundColor))
          .toEqual(Array.from({ length: 3 }, () => colour(surface)));
        expect([getComputedStyle(count).backgroundColor, getComputedStyle(count).color]).toEqual([colour("badge"), colour("badge-text")]);
        AppearanceFixture.expectPixels(count.getBoundingClientRect().height, 1.25 * rem);
        expect(all(".top .status-key nol-teamrun-teammate-status").map(t => [t.textContent?.trim(), getComputedStyle(t).color])).toEqual([
          ["Working", colour("text")], ["Waiting for you", colour("warning")], ["For you, no rush", colour("accent")], ["Idle", colour("text")],
          ["Can't work", colour("status-failed")], ["Usage limit", colour("status-failed")]]);
      });
    });

    it("draws a department's type icon a step after its toggle and before its name, centred on the name's line in the type's swatch colour, and none for a type without one", async () => {
      await create(() => {
        organization = new Organization("my-organization", "My organization", null, 0, SampleData.timestamp, SampleData.timestamp,
          [SampleData.departmentType, new NodeType("team", "Team", "groups", "teal", SampleData.timestamp, SampleData.timestamp)],
          sample.departments.map(t => t.id === "build" ? new Department("build", "Build", "team", OrganizationParent.person, null, 1, "c", "u") : t), sample.placements);
      });
      await Wait.until(() => {
        const colour = (name: string): string => {
          const probe = document.createElement("span");
          probe.style.color = `var(--nol-${name})`;
          element().append(probe);
          const value = getComputedStyle(probe).color;
          probe.remove();
          return value;
        };
        const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        const head = (name: string): HTMLElement => one(":scope > .department .department-row", department(name));
        const box = (view: Element): DOMRect => view.getBoundingClientRect();
        const [toggle, icon, name] = [one(".department-toggle", head("Build")), one("nol-teamrun-organization-type-icon .material-symbols-rounded", head("Build")),
          one(".department-name", head("Build"))];

        AppearanceFixture.expectPixels(box(icon).left - box(toggle).right, AppearanceFixture.measureLook("space-1"));
        AppearanceFixture.expectPixels(box(name).left - box(icon).right, AppearanceFixture.measureLook("space-1"));
        AppearanceFixture.expectPixels(box(icon).width, 1.25 * rem);
        AppearanceFixture.expectPixels(box(icon).height, 1.25 * rem);
        expect(Math.abs((box(icon).top + box(icon).bottom) / 2 - (box(name).top + box(name).bottom) / 2)).toBeLessThanOrEqual(1);
        expect([icon.textContent?.trim(), getComputedStyle(icon).color, all("nol-teamrun-organization-type-icon .material-symbols-rounded", head("Design"))])
          .toEqual(["groups", colour("swatch-teal"), []]);
        expect(colour("swatch-teal")).not.toBe(getComputedStyle(name).color);
      });
    });

    it.each([new UsageFillCase(79, "text-muted"), new UsageFillCase(80, "warning")])("draws a card's usage at $used% used as a bar across the card a step high, filled in $fill, half a step before its figure", async ({ used, fill }) => {
      await create(context => context
        .answer(MethodName.OrganizationLayoutRead, () => ({ cardsShow: { Usage: true } }))
        .answer(MethodName.PlanUsageList, () => [new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, used, null)], "2026-10-22T09:00:00.000Z").toJson()]));
      await Wait.until(() => {
        const probe = document.createElement("span");
        probe.style.color = `var(--nol-${fill})`;
        element().append(probe);
        const expected = getComputedStyle(probe).color;
        probe.remove();
        const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
        const meter = one(".usage", card("Alice"));
        const box = card("Alice").getBoundingClientRect();
        const track = one(".nol-meter-track", meter).getBoundingClientRect();
        const text = one(".nol-meter-text", meter).getBoundingClientRect();
        const inset = Number.parseFloat(getComputedStyle(card("Alice")).borderLeftWidth) + space(3);

        expect([meter.textContent?.trim(), getComputedStyle(one(".nol-meter-fill", meter)).backgroundColor]).toEqual([`${used}%`, expected]);
        AppearanceFixture.expectPixels(track.left, box.left + inset);
        AppearanceFixture.expectPixels(track.height, space(1));
        AppearanceFixture.expectPixels(text.left - track.right, space(2));
        expect(text.right).toBeLessThanOrEqual(box.right - inset + 0.5);
        expect(track.width).toBeGreaterThan(box.width - 2 * inset - 2 * space(6));
      });
    });

    it.each([PlanWindowName.FiveHour, PlanWindowName.Weekly])("says in whole words on a card that the %s limit is used up and when it's back", async name => {
      const back = new Date(Date.now() + 2 * Resources.dayMilliseconds).toISOString();
      await create(context => context
        .answer(MethodName.OrganizationLayoutRead, () => ({ cardsShow: { Usage: true } }))
        .answer(MethodName.PlanUsageList, () =>
          [new PlanUsage("codex", "a1", [new PlanWindow(name, 99, back)], "2026-10-22T09:00:00.000Z", null, true, back).toJson()]));
      await Wait.until(() => {
        const text = one(".usage-stop", card("Alice"));
        const box = card("Alice").getBoundingClientRect();
        const inset = Number.parseFloat(getComputedStyle(card("Alice")).borderLeftWidth) + AppearanceFixture.measureLook("space-3");
        const words = document.createRange();
        words.selectNodeContents(text);
        const drawn = words.getBoundingClientRect();

        expect(text.textContent).toMatch(name === PlanWindowName.FiveHour ? /^5-hour limit used up, back \S+ \S+/u : /^Used up, back \S+ \S+/u);
        expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
        AppearanceFixture.expectPixels(drawn.left, box.left + inset);
        expect(drawn.right).toBeLessThanOrEqual(box.right - inset + 0.5);
        expect(drawn.bottom).toBeLessThanOrEqual(box.bottom - inset + 0.5);
      });
    });

    it.each([
      ["in its status, and not twice, while it shows both", { Status: true, Usage: true }, ".status .label", ".usage-stop",
        /^Claude and GPT 5-hour limit until \S+ \S+/u],
      ["in its usage while it shows no status", { Usage: true }, ".usage-stop", ".status", /^Claude and GPT 5-hour limit used up, back \S+ \S+/u]
    ] as const)("names on a card in whole words the limit and the pool that are used up: %s", async (_name, cardsShow, shown, absent, words) => {
      const back = new Date(Date.now() + 2 * Resources.dayMilliseconds).toISOString();
      const pools = [new LimitPool("gemini", "Gemini", "gemini-"), new LimitPool("3p", "Claude and GPT", String.empty)].map(t => t.toJson());
      const window = new PlanWindow(PlanWindowName.FiveHour, 97, back, null, null, false, null, "3p");
      await create(context => context.answer(MethodName.OrganizationLayoutRead, () => ({ cardsShow }))
        .answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }])
        .answer(MethodName.PlanUsageList, () => [new PlanUsage("codex", "a1", [window], "2026-10-22T09:00:00.000Z", null, true, back).toJson()]));
      await Wait.until(() => {
        const text = one(shown, card("Alice"));
        const box = card("Alice").getBoundingClientRect();
        const inset = Number.parseFloat(getComputedStyle(card("Alice")).borderLeftWidth) + AppearanceFixture.measureLook("space-3");
        const range = document.createRange();
        range.selectNodeContents(text);
        const [drawn, lines] = [range.getBoundingClientRect(), range.getClientRects()];

        expect(text.textContent).toMatch(words);
        expect(all(absent, card("Alice"))).toEqual([]);
        expect([text.scrollWidth <= text.clientWidth, lines.length > 1]).toEqual([true, true]);
        expect(drawn.right).toBeLessThanOrEqual(box.right - inset + 0.5);
        expect(drawn.bottom).toBeLessThanOrEqual(box.bottom - inset + 0.5);
        for (const dot of all(".status .dot", card("Alice")).map(t => t.getBoundingClientRect())) {
          const first = Required.of(lines[0]);
          expect(Math.abs((dot.top + dot.bottom) / 2 - (first.top + first.bottom) / 2)).toBeLessThanOrEqual(1);
        }
      });
    });
  });
});
