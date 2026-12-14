/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type Type } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { AuthStatus, Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, Chat, ChatListParams, Department, DetailKind, EventName, Harness,
  Message, MessageAuthor, MessageStatus, MethodName, OrganizationChat, OrganizationParent, PlanUsage, Provider, Teammate, TeammatePlacement } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { commands, page, userEvent } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { OrganizationViewComponent } from "../../src/app/components/organization-view/organization-view.component";
import { ProjectsViewComponent } from "../../src/app/components/projects-view/projects-view.component";
import { TeammateStatusComponent } from "../../src/app/components/teammate-status/teammate-status.component";
import { PersonFlag } from "../../src/app/models/person-flag";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { PersonFlagStoreService } from "../../src/app/services/person-flag-store.service";

describe("the blue dot's draft pictures", () => {
  const at = SampleData.timestamp;
  const clock = new FakeClock(Date.parse(at) + 12_000);
  const teammateOf = (id: string, name: string, provider: string = "a1"): Teammate => new Teammate(id, name, null, provider, Harness.Provider, null, null, at, at);
  const team = [teammateOf("working", "Mia"), teammateOf("waiting", "Noah"), teammateOf("blue", "Ada"), teammateOf("fading", "Leo"), teammateOf("idle", "Zoe"),
    teammateOf("out", "Ivy", "a2"), teammateOf("used", "Max", "a3")];
  const organization = SampleData.organizationOf([
    new Department("design", "Design", "department", OrganizationParent.person, "blue", 0, at, at),
    new Department("build", "Build", "department", OrganizationParent.person, "working", 1, at, at)
  ], [new TeammatePlacement("blue", OrganizationParent.department("design"), 0), new TeammatePlacement("fading", OrganizationParent.department("design"), 1),
    new TeammatePlacement("waiting", OrganizationParent.department("design"), 2), new TeammatePlacement("working", OrganizationParent.department("build"), 0),
    new TeammatePlacement("idle", OrganizationParent.department("build"), 1), new TeammatePlacement("out", OrganizationParent.department("build"), 2),
    new TeammatePlacement("used", OrganizationParent.department("build"), 3)]);
  const chats = [new Chat("c1", "p1", "Pick the logo", at, at), new Chat("c2", "p1", "Docs search", at, at), new Chat("c3", "p1", "Release notes", at, at),
    new Chat("c4", "p1", "Icon set", at, at)];
  const organizationChats = team.map(t => new Chat(`org-${t.id}`, null, t.name, at, at, false, null, null, false, null, false, [], false, false, null,
    new OrganizationChat(organization.id, t.id)));
  const providers = [new Provider("a1", "codex", "Codex", "/p/1", AuthStatus.LoggedIn, null, "1.0", at, null, at),
    new Provider("a2", "claude", "Claude", "/p/2", AuthStatus.LoggedOut, null, "1.0", at, null, at),
    new Provider("a3", "codex", "Codex Team", "/p/3", AuthStatus.LoggedIn, null, "1.0", at, null, at)];
  const flags = [new PersonFlag("f1", "c1", "blue", "m2", "Two logo drafts are ready. Which one do you want?"),
    new PersonFlag("f2", "c4", "fading", "m4", "The icon set needs your look before the release.")];
  const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Please draft a logo for the docs site.")], null, at, null, at);
  const done = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Two drafts are ready: a round one and a square one. The round one reads better at 16 pixels. "
      + "Which one do you want? There is no rush: I go on with the colours meanwhile.")], SampleData.provenance, at, at, at, [], "blue", "Ada");
  const ask = new Approval("ap1", "w2", ApprovalKind.Command, "exec", "npm publish", null,
    [new ApprovalOption("yes", "Approve", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, at, null);
  const running = (id: string, chatId: string, teammateId: string, status: MessageStatus): Message =>
    new Message(id, chatId, 1, MessageAuthor.Provider, null, status, [], SampleData.provenance, at, at, null, [], teammateId, teammateId);
  let context: FakeWindowPartContext;

  const showAsync = async <T>(component: Type<T>, width: string, height: string, zoom: number, inputs: Record<string, unknown> = {}): Promise<ComponentFixture<T>> => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderList, () => providers.map(t => t.toJson()))
      .answer(MethodName.TeammateList, () => team.map(t => t.toJson()))
      .answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.ChatList, t => (ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats : organizationChats).map(u => u.toJson()))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, done], false, false).toJson());
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, { provide: WindowPartTokens.activeDocument, useValue: signal(true).asReadonly() },
      CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }] });
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs))
      fixture.componentRef.setInput(name, value);
    const element = fixture.nativeElement as HTMLElement;
    element.style.width = width;
    element.style.height = height;
    element.style.zoom = String(zoom);
    element.style.background = "var(--nol-panel)";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a3", [], at, null, true, new Date(Date.parse(at) + 5 * 3_600_000).toISOString()).toJson());
    for (const message of [running("w1", "c2", "working", MessageStatus.Running), running("w2", "c3", "waiting", MessageStatus.AwaitingApproval),
      running("w3", "c4", "fading", MessageStatus.Running)])
      context.emit(EventName.MessageCreated, message.toJson());
    context.emit(EventName.ApprovalCreated, ask.toJson());
    PersonFlagStoreService.of(context).show(flags);
    await fixture.whenStable();
    return fixture;
  };
  const freeze = (time: number): void => document.getAnimations().forEach(t => {
    if (t.effect?.getComputedTiming().endTime === Number.POSITIVE_INFINITY) {
      t.pause();
      t.currentTime = time;
    }
  });
  const takeAsync = async (name: string, element: HTMLElement, time: number = 0): Promise<void> => {
    const folder = await commands.teamrunDocsShots();
    for (const [mode, look] of [[ThemeMode.Light, "light"], [ThemeMode.Dark, "dark"]] as const) {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await Wait.until(() => expect(getComputedStyle(document.documentElement).colorScheme).toBe(look));
      await document.fonts.ready;
      await new Promise(resolve => setTimeout(resolve, 400));
      freeze(time);
      await page.screenshot({ element, path: `${folder}/draft-1396/${name}-${look}.png` });
    }
  };
  const ringsStyle = (): HTMLStyleElement => {
    const style = document.createElement("style");
    style.textContent = ".dot.stopped { box-sizing: border-box; width: 0.5rem; height: 0.5rem; border-width: 0.125rem !important; background: none; }";
    document.head.append(style);
    return style;
  };

  beforeEach(() => page.viewport(1700, 1300));

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("draws the projects list, its fade, the line when pointed at and the rings", async () => {
    const fixture = await showAsync(ProjectsViewComponent, "300px", "560px", 2);
    const element = fixture.nativeElement as HTMLElement;
    await Wait.until(() => expect(element.querySelector(".nol-teamrun-teammate-row")).not.toBeNull());
    await Wait.until(() => expect(element.textContent).toContain("Pick the logo"));
    await takeAsync("projects", element);
    await takeAsync("projects-dim", element, 800);
    const rings = ringsStyle();
    await takeAsync("projects-rings", element);
    rings.remove();
    await page.viewport(980, 1120);
    for (const [name, title] of [["blue", "Ada"], ["out", "Ivy"], ["used", "Max"]]) {
      const row = Required.of([...element.querySelectorAll<HTMLElement>(".nol-teamrun-teammate-row")].find(t => t.textContent.includes(String(title))));
      await userEvent.hover(Required.of(row.querySelector(".dot")));
      await Wait.until(() => expect(document.querySelector(".nol-tooltip-title, .nol-tooltip-pane")).not.toBeNull());
      await takeAsync(`projects-point-${String(name)}`, document.body);
      await commands.teamrunPointerAway();
      await Wait.until(() => expect(document.querySelector(".nol-tooltip-pane *")).toBeNull());
    }
  });

  it("draws the organization view with its key, and the rings", async () => {
    const fixture = await showAsync(OrganizationViewComponent, "1600px", "900px", 1);
    const element = fixture.nativeElement as HTMLElement;
    await Wait.until(() => expect(element.querySelectorAll("nol-teamrun-organization-card").length).toBeGreaterThan(6));
    await Wait.until(() => expect(new DOMMatrixReadOnly(getComputedStyle(Required.of(element.querySelector(".chart .nol-canvas-plane"))).transform).e).toBeGreaterThan(0));
    await Wait.until(() => expect(element.textContent).toContain("Usage limit until"));
    Required.of(element.querySelector<HTMLElement>("button.chat-shown")).click();
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve, 500));
    Required.of([...element.querySelectorAll<HTMLElement>("button")].find(t => t.textContent.trim().endsWith("Fit"))).click();
    await new Promise(resolve => setTimeout(resolve, 800));
    await takeAsync("organization", element);
    await takeAsync("organization-key", Required.of(element.querySelector<HTMLElement>("header.top")));
    const rings = ringsStyle();
    await takeAsync("organization-key-rings", Required.of(element.querySelector<HTMLElement>("header.top")));
    rings.remove();
  });

  it("draws each state side by side, its fade at its faintest, and the rings", async () => {
    const list = await showAsync(ProjectsViewComponent, "300px", "300px", 1);
    (list.nativeElement as HTMLElement).style.display = "none";
    const host = document.createElement("div");
    host.style.cssText = "display: inline-flex; gap: 1.25rem; padding: 1rem; zoom: 2; background: var(--nol-panel); font: var(--nol-text-label) var(--nol-font-sans)";
    for (const teammate of ["working", "waiting", "blue", "fading", "idle", "out", "used"]) {
      const status = TestBed.createComponent(TeammateStatusComponent);
      status.componentRef.setInput("teammateId", teammate);
      status.autoDetectChanges();
      host.append(status.nativeElement as HTMLElement);
    }
    document.body.append(host);
    await Wait.until(() => expect(host.textContent).toContain("Usage limit until"));
    await takeAsync("states", host);
    await takeAsync("states-dim", host, 800);
    const rings = ringsStyle();
    await takeAsync("states-rings", host);
    rings.remove();
    host.remove();
  });

  it("draws the chat with the line above its message box", async () => {
    DocsShot.showColumn();
    const fixture = await showAsync(ConversationComponent, "560px", "600px", 1.5, { instance: "c1", title: "Pick the logo" });
    const element = fixture.nativeElement as HTMLElement;
    await Wait.until(() => expect(element.querySelector("nol-teamrun-person-flags .line")).not.toBeNull());
    await Wait.until(() => expect(element.textContent).toContain("Two drafts are ready: a round one"));
    await takeAsync("chat", element);
    PersonFlagStoreService.of(context).show([new PersonFlag("f8", "c1", "blue", "m2", "Is the docs site's new title all right?"),
      new PersonFlag("f9", "c1", "blue", "m2", "Should the old logo stay in the archive?"), ...flags]);
    await Wait.until(() => expect(element.querySelector("nol-teamrun-person-flags .more")?.textContent).toContain("2 more"));
    await takeAsync("chat-several", element);
    element.querySelector<HTMLElement>("nol-teamrun-person-flags .more")?.click();
    await Wait.until(() => expect(element.querySelectorAll("nol-teamrun-person-flags .line")).toHaveLength(3));
    await takeAsync("chat-several-open", element);
  });
});
