/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { getDebugNode } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AbilityCell, AbilitySource, AttachedFolderState, AuthStatus, Chat, ChatFolderAttachParams, ChatMemberSettings, ChatMissingFolders, ChatListParams, ChatMember, ChatPlace, ChatResponder, DefaultTeammate, EventName, Harness, Message, MessageAuthor, MessageStatus, MethodName,
  ObservedSettings, Organization, OrganizationChat, OrganizationParent, PlanUsage, PlanWindow, PlanWindowName, Provenance, Provider, ProviderAbilities, ProviderAbility, ProviderKind, ProviderModel, ProviderProfile, RequestedSettings, Teammate
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { ConversationMembersComponent } from "../../../../src/app/components/conversation-members/conversation-members.component";
import { CatalogReads } from "../../../../src/app/models/catalog-reads";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { ComposerSettings } from "../../../../src/app/models/composer-settings";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ComposerDefaultService } from "../../../../src/app/services/composer-default.service";
import { EngineResync } from "../../../../src/app/services/engine-resync";
import { OrganizationCatalog } from "../../../../src/app/services/organization-catalog";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { ChatSettingsMenu } from "../../../fixtures/chat-settings-menu.fixture";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FocusRing } from "../../../fixtures/focus-ring.fixture";
import { FolderChat } from "../../../fixtures/folder-chat.fixture";
import { FolderMenuEntry } from "../../../fixtures/folder-menu-entry.fixture";
import { FoldersButton } from "../../../fixtures/folders-button.fixture";
import { FoldersMenu } from "../../../fixtures/folders-menu.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HeldCall } from "../../../fixtures/held-call.fixture";
import { MenuItemColors } from "../../../fixtures/menu-item-colors.fixture";
import { MenuRow } from "../../../fixtures/menu-row.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointerEventsFixture } from "../../../fixtures/pointer-events.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { ScratchChat } from "../../../fixtures/scratch-chat.fixture";
import { ScratchDialogPart } from "../../../fixtures/scratch-dialog-part.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ConversationMembersComponent", () => {
  let context: FakeWindowPartContext;
  let data: TeammateFixture;
  let fixture: ComponentFixture<ConversationMembersComponent>;
  let store: ChatStoreService;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const avatars = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-avatar")];
  const member = (name: string): HTMLButtonElement => {
    const found = element().querySelector<HTMLButtonElement>(`.nol-teamrun-member[aria-label="${name}"]`);
    if (Object.isNull(found))
      throw new Error(`No member shows ${name}.`);
    return found;
  };
  const addButton = (): HTMLButtonElement => element().querySelector<HTMLButtonElement>(".nol-teamrun-add-member") as HTMLButtonElement;
  const menuItems = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
  const labelOf = (row: Element): string | undefined => row.querySelector(".nol-menu-item-label")?.textContent?.trim();
  const leadOf = (row: Element): HTMLElement => row.querySelector<HTMLElement>(".nol-menu-item-lead nol-avatar") as HTMLElement;
  const teammateRows = (): HTMLButtonElement[] => menuItems().filter(t => !Object.isNull(t.querySelector("nol-avatar")));
  const menuItem = (label: string): HTMLButtonElement => {
    const found = menuItems().find(t => labelOf(t) === label);
    if (Object.isUndefined(found))
      throw new Error(`No menu item reads ${label}.`);
    return found;
  };
  const folders = new FoldersMenu(() => fixture, () => context);
  const folderChat = new FolderChat();
  const off = new Provider("a2", "codex", "Off", "D:\\profiles\\off", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp, false);
  const onDisabledProvider = (context: FakeWindowPartContext): void => {
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), off.toJson()]);
    data.teammates.push(new Teammate("carol", "Carol", null, "a2", Harness.Provider, null, null, "t", "t"),
      new Teammate("dave", "Dave", null, "a2", Harness.Provider, null, null, "t", "t"));
    data.members.push(new ChatMember(SampleData.conversation.id, "carol", "t", null, false));
  };
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const create = async (configure: (context: FakeWindowPartContext) => void = () => undefined): Promise<void> => {
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    context = SampleData.createContext();
    data = new TeammateFixture(context);
    configure(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    fixture = TestBed.createComponent(ConversationMembersComponent);
    fixture.componentRef.setInput("conversationId", SampleData.conversation.id);
    store = ChatStoreService.of(context);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation(SampleData.conversation.id);
    await settle();
  };

  let park: HTMLElement | null = null;
  const parkPointerAsync = async (): Promise<void> => {
    park = await AppearanceFixture.parkPointerAsync();
  };

  afterEach(async () => {
    vi.restoreAllMocks();
    park?.remove();
    park = null;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await fixture?.whenStable();
    ChatStoreService.release(context);
    ComposerDefaultService.release(context);
  });

  it("shows the default teammate's avatar, then each member's, named with its provider, model and effort, then Add and the folders button", async () => {
    await create(() => data.members.push(new ChatMember(SampleData.conversation.id, "offline", "t", null, false)));

    expect(element().getAttribute("role")).toBe("group");
    expect(element().getAttribute("aria-label")).toBe(Resources.conversationMembersLabel);
    expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "A", "O"]);
    expect(avatars()[0]?.getAttribute("aria-label"))
      .toBe(`${Resources.defaultTeammateLabel} · Codex · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort}`);
    expect(member("Alice").contains(avatars()[1]!)).toBe(true);
    expect(member("Offline").contains(avatars()[2]!)).toBe(true);
    expect(addButton().getAttribute("aria-label")).toBe(Resources.addMemberLabel);
    expect(addButton().nextElementSibling).toBe(folders.button());
    expect(element().lastElementChild).toBe(folders.button());
  });

  it("lets go of its members' model lists when it closes before they come", async () => {
    const followed = vi.spyOn(CatalogReads.prototype, "follow");
    const released = vi.spyOn(CatalogReads.prototype, "release");
    await create(t => t.answer(MethodName.ProviderModelCatalog, () => new DeferredResponse().promise));
    await Wait.until(() => expect(new Set(followed.mock.contexts).size).toBe(1));
    released.mockClear();

    fixture.destroy();

    expect(followed.mock.contexts.filter(t => !released.mock.contexts.includes(t))).toEqual([]);
  });

  it("sorts the members and Add's menu by name, ignoring case with an accented name beside its letter", async () => {
    await create(() => {
      data.teammates = ["zoe", "edgar", "Émile", "bob", "Élise", "Alice", "dora"].map(t => new Teammate(t, t, null, "a1", Harness.Provider, null, null, "t", "t"));
      data.members = ["zoe", "Émile", "bob", "Alice"].map(t => new ChatMember(SampleData.conversation.id, t, "t", null, false));
    });

    expect([...element().querySelectorAll(".nol-teamrun-member")].map(t => t.getAttribute("aria-label"))).toEqual(["Alice", "bob", "Émile", "zoe"]);
    addButton().click();
    await settle();
    expect(menuItems().map(labelOf)).toEqual(["dora", "edgar", "Élise", Resources.showTeammatesTitle]);
  });

  it("shows the initials of a spaced name's first two words on its member's avatar", async () => {
    await create(() => {
      data.teammates.push(data.reviewer);
      data.members.push(new ChatMember(SampleData.conversation.id, "reviewer", "t", null, false));
    });

    expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "A", "CR"]);
    expect(member("Code Reviewer").contains(avatars()[2]!)).toBe(true);
  });

  it("shows each avatar's name, provider, model and effort in its tooltip, and says when a member is unavailable", async () => {
    await parkPointerAsync();
    await create(() => data.members.push(new ChatMember(SampleData.conversation.id, "offline", "t", null, false)));
    const tooltipOf = async (target: Element): Promise<string | null> => {
      PointerEventsFixture.enter(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      const shown = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
      PointerEventsFixture.leave(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
      return shown;
    };

    expect(await tooltipOf(avatars()[0]!))
      .toBe(`${Resources.defaultTeammateLabel} · Codex · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort}`);
    expect(await tooltipOf(member("Alice"))).toBe("Alice · Codex · Work · gpt-5 · High");
    expect(await tooltipOf(member("Offline"))).toBe(
      `Offline · ${Resources.unavailableTeammateLabel} · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort} · ${Resources.unavailableTeammateLabel}`);
    expect(await tooltipOf(addButton())).toBe(Resources.addMemberLabel);
  });

  it("says in a member's tooltip that its provider is used up, and stops once Core lets it go", async () => {
    await parkPointerAsync();
    const windows = [new PlanWindow(PlanWindowName.FiveHour, 100, null)];
    await create(t => t.answer(MethodName.PlanUsageList, () => [new PlanUsage("codex", "a1", windows, "2026-10-22T09:00:00.000Z", null, true).toJson()]));

    await Wait.until(() => expect(member("Alice").getAttribute("aria-label")).toBe("Alice"));
    PointerEventsFixture.enter(member("Alice"));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim())
      .toBe(`Alice · Codex · Work · gpt-5 · High · ${Resources.usedUpLabel}`));
    PointerEventsFixture.leave(member("Alice"));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
    context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a1", windows, "2026-10-22T09:00:00.000Z").toJson());
    await fixture.whenStable();
    PointerEventsFixture.enter(member("Alice"));

    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Alice · Codex · Work · gpt-5 · High"));
    PointerEventsFixture.leave(member("Alice"));
  });

  it("names the default teammate with the chosen default's settings while the chat has no choice of its own", async () => {
    await create(t => t.answer(MethodName.DefaultTeammateRead, () => new DefaultTeammate(new RequestedSettings("codex", "gpt-5", "high"), "a1").toJson()));

    expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · Work · gpt-5 · High`);
  });

  it("names the default teammate with the last sent choice the runtime keeps while no default teammate is set", async () => {
    await create(t => t.answer(MethodName.ComposerDefaultRead, () => ({ kind: "codex", model: "gpt-5-mini", effort: "low", providerId: "a1" })));

    await Wait.until(() => expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · Work · gpt-5-mini · Low`));
  });

  it("names the default teammate's effort and each member's as the provider's model list does", async () => {
    await parkPointerAsync();
    await create(t => {
      t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
        new ProviderModel("gpt-5", "gpt-5", "Fixture", ["high", "xhigh"], true, null, true, "high", { xhigh: "Extra high" })]));
      t.answer(MethodName.DefaultTeammateRead, () => new DefaultTeammate(new RequestedSettings("codex", "gpt-5", "xhigh"), "a1").toJson());
      data.teammates.push(new Teammate("erin", "Erin", null, "a1", Harness.Provider, "gpt-5", "xhigh", "t", "t"));
      data.members.push(new ChatMember(SampleData.conversation.id, "erin", "t", null, false));
    });
    PointerEventsFixture.enter(member("Erin"));

    await Wait.until(() => expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · Work · gpt-5 · Extra high`));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Erin · Codex · Work · gpt-5 · Extra high"));
    PointerEventsFixture.leave(member("Erin"));
  });

  it.each([
    { cause: "the runtime asks for a resync", resync: (): void => context.emit(EventName.StateResyncRequested, null) },
    { cause: "the window reconnects", resync: (): void => {
      EngineResync.request(context);
      void ChatStoreService.resync(context);
    } }
  ])("asks the provider for its models again after $cause, while the providers and the default are still being read, and names the default teammate's effort as the new list does", async ({ resync }) => {
    let label = "Extra high";
    await create(t => {
      t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
        new ProviderModel("gpt-5", "gpt-5", "Fixture", ["high", "xhigh"], true, null, true, "high", { xhigh: label })]));
      t.answer(MethodName.DefaultTeammateRead, () => new DefaultTeammate(new RequestedSettings("codex", "gpt-5", "xhigh"), "a1").toJson());
    });
    await Wait.until(() => expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · Work · gpt-5 · Extra high`));
    const asked = context.count(MethodName.ProviderModelCatalog);
    label = "Deepest";
    const providers = new DeferredResponse();
    const defaults = new DeferredResponse();
    context.answer(MethodName.ProviderList, () => providers.promise).answer(MethodName.ComposerDefaultRead, () => defaults.promise);

    resync();

    await Wait.until(() => expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · Work · gpt-5 · Deepest`));
    expect(context.count(MethodName.ProviderModelCatalog)).toBeGreaterThan(asked);
    providers.resolve([SampleData.provider.toJson()]);
    defaults.resolve(null);
    await settle();
  });

  it("names a thread's model and effort only in its own responder's avatar, as the composer's rows do, and the configuration's in the others, for a kind that follows its own configuration", async () => {
    await parkPointerAsync();
    const reply = (id: string, sequence: number, effort: string, teammateId: string | null): Message => new Message(id, SampleData.conversation.id, sequence,
      MessageAuthor.Provider, "m1", MessageStatus.Completed, [], new Provenance("a1", new RequestedSettings("codex", null, null),
        new ObservedSettings("codex", "gpt-other", effort, null), "s1", false), SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammateId,
      Object.isNull(teammateId) ? null : "Bob");
    await create(t => {
      t.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, true, null, null, false, null, false, null, true, null,
        SampleData.abilities()).toJson()]);
      t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-config", "Config", "", ["high", "low"], true, null, true, "low"),
        new ProviderModel("gpt-other", "Other", "", ["high", "low"], false, null, true, "high")]));
      t.answer(MethodName.MessagePage, () => SampleData.page([reply("r1", 1, "high", "bob")], false, false).toJson());
      t.answer(MethodName.DefaultTeammateRead, () => new DefaultTeammate(new RequestedSettings("codex", null, null), "a1").toJson());
      data.teammates.push(new Teammate("carol", "Carol", null, "a1", Harness.Provider, null, null, "t", "t"));
      data.members
        .push(new ChatMember(SampleData.conversation.id, "bob", "t", null, false), new ChatMember(SampleData.conversation.id, "carol", "t", null, false));
    });
    const line = (name: string, model: string, effort: string): string => [name, "Codex", "Work", model, effort].join(Resources.titleSeparator);
    const tooltipOf = async (target: Element): Promise<string | null> => {
      PointerEventsFixture.enter(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      const shown = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
      PointerEventsFixture.leave(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
      return shown;
    };

    await Wait.until(() => expect(avatars()[0]?.getAttribute("aria-label")).toBe(line(Resources.defaultTeammateLabel, Resources.providerDefaultModel, "Low")));
    expect(await tooltipOf(member("Bob"))).toBe(line("Bob", "Other", "High"));
    expect(await tooltipOf(member("Carol"))).toBe(line("Carol", Resources.providerDefaultModel, "Low"));

    context.emit(EventName.MessageCreated, reply("r2", 2, "low", null).toJson());
    await Wait.until(() => expect(avatars()[0]?.getAttribute("aria-label")).toBe(line(Resources.defaultTeammateLabel, "Other", "Low")));
    expect(await tooltipOf(member("Bob"))).toBe(line("Bob", "Other", "High"));
    expect(await tooltipOf(member("Carol"))).toBe(line("Carol", Resources.providerDefaultModel, "Low"));
  });

  it("names the thread of its kind's usual provider in the default teammate's avatar while the default names no provider, as the composer's Default row does", async () => {
    await create(t => {
      t.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, true, null, new ProviderProfile("CODEX_HOME", null, SampleData.provider.profileDir),
        false, null, false, null, true, null,
        SampleData.abilities()).toJson()]);
      t.answer(MethodName.MessagePage, () => SampleData.page([new Message("r1", SampleData.conversation.id, 1, MessageAuthor.Provider, "m1", MessageStatus.Completed, [],
        new Provenance("a1", new RequestedSettings("codex", null, null), new ObservedSettings("codex", "gpt-other", "low", null), "s1", false), SampleData.timestamp,
        SampleData.timestamp, SampleData.timestamp)], false, false).toJson());
      t.answer(MethodName.DefaultTeammateRead, () => new DefaultTeammate(new RequestedSettings("codex", null, null)).toJson());
    });

    await Wait.until(() => expect(avatars()[0]?.getAttribute("aria-label")).toBe([Resources.defaultTeammateLabel, "Codex", "gpt-other", "Low"].join(Resources.titleSeparator)));
  });

  it.each([
    { title: "after TeamRun, not after a provider the person hasn't chosen, while none is added", providers: [], name: Resources.teamRunLabel },
    { title: "after the kind of the only provider added", providers: ["claude"], name: "Claude Code" }
  ])("names the default teammate $title", async ({ providers, name }) => {
    await create(t => t.answer(MethodName.ProviderList, () => providers.map(u =>
      new Provider(`${u}-1`, u, "Work", `/profiles/${u}`, AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson())));

    expect(avatars()[0]?.getAttribute("aria-label")).toContain(`${Resources.defaultTeammateLabel} · ${name}`);
    expect(avatars()[0]?.getAttribute("aria-label")).not.toContain("Codex");
  });

  it("names the default teammate after TeamRun, not after the last-used provider, once that one is deleted and none is left", async () => {
    await create(t => t.answer(MethodName.ProviderList, () => []).answer(MethodName.DefaultTeammateRead, () => null)
      .answer(MethodName.ComposerDefaultRead, () => new ComposerSettings("codex", "gpt-5", null, "gone").toJson()));
    await Wait.until(() => expect(ComposerDefaultService.of(context).defaultChoice()?.providerId).toBe("gone"));
    await fixture.whenStable();

    expect(avatars()[0]?.getAttribute("aria-label")).toContain(`${Resources.defaultTeammateLabel} · ${Resources.teamRunLabel}`);
    expect(avatars()[0]?.getAttribute("aria-label")).not.toContain("Codex");
  });

  it("names the default teammate after TeamRun when no provider is known", async () => {
    await create(t => t.answer(MethodName.ProviderKindList, () => []));

    expect(avatars()[0]?.getAttribute("aria-label"))
      .toBe(`${Resources.defaultTeammateLabel} · ${Resources.teamRunLabel} · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort}`);
  });

  it("names the default model as the provider does, for the default teammate and each member", async () => {
    await parkPointerAsync();
    await create(t => {
      t.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, false, "Auto").toJson()]);
      data.members.push(new ChatMember(SampleData.conversation.id, "bob", "t", null, false));
      data.members.push(new ChatMember(SampleData.conversation.id, "offline", "t", null, false));
    });
    const tooltipOf = async (target: Element): Promise<string | null> => {
      PointerEventsFixture.enter(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      const shown = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
      PointerEventsFixture.leave(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
      return shown;
    };

    expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · Auto · ${Resources.modelDefaultEffort}`);
    expect(await tooltipOf(member("Bob"))).toBe(`Bob · Codex · Work · Auto · ${Resources.modelDefaultEffort}`);
    expect(await tooltipOf(member("Alice"))).toBe("Alice · Codex · Work · gpt-5 · High");
    expect(await tooltipOf(member("Offline"))).toBe(
      `Offline · ${Resources.unavailableTeammateLabel} · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort} · ${Resources.unavailableTeammateLabel}`);
  });

  it("names each member's provider and the default teammate's, so two providers of one kind read apart", async () => {
    await parkPointerAsync();
    const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
    await create(t => {
      t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]);
      t.answer(MethodName.DefaultTeammateRead, () => new DefaultTeammate(new RequestedSettings("codex", "gpt-5", "high"), "a3").toJson());
      data.teammates.push(new Teammate("pam", "Pam", null, "a3", Harness.Provider, "gpt-5", "high", "t", "t"));
      data.members.push(new ChatMember(SampleData.conversation.id, "pam", "t", null, false));
    });
    const tooltipOf = async (target: Element): Promise<string | null> => {
      PointerEventsFixture.enter(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      const shown = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
      PointerEventsFixture.leave(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
      return shown;
    };

    expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · Personal · gpt-5 · High`);
    expect(await tooltipOf(member("Alice"))).toBe("Alice · Codex · Work · gpt-5 · High");
    expect(await tooltipOf(member("Pam"))).toBe("Pam · Codex · Personal · gpt-5 · High");
  });

  it("shows an unavailable teammate in Add's menu as the responder menu does, with its avatar dimmed and its name marked unavailable, and dims its member avatar", async () => {
    await create();

    addButton().click();
    await settle();
    const offered = ["Bob", Resources.formatUnavailable("Offline")].map(t => menuItem(t))
      .map(t => [getComputedStyle(t).opacity, leadOf(t).classList.contains("nol-avatar-unavailable")]);
    menuItem(Resources.formatUnavailable("Offline")).click();
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "A", "O"]));

    expect(offered).toEqual([["1", false], ["1", true]]);
    expect(avatars().map(t => t.classList.contains("nol-avatar-unavailable"))).toEqual([false, false, true]);
  });

  it("greys a teammate on a disabled provider and says so after its name, on its member avatar, in its tooltip and in Add's menu", async () => {
    await create(onDisabledProvider);
    const carol = member("Carol (provider disabled)");
    await userEvent.hover(carol);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
    const tooltip = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();
    await userEvent.unhover(carol);

    expect(tooltip).toBe(`Carol · Codex · Off · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort} · ${Resources.providerDisabledLabel}`);
    expect(avatars().map(t => [t.textContent?.trim(), t.classList.contains("nol-avatar-unavailable")])).toEqual([["D", false], ["A", false], ["C", true]]);
    expect(carol.contains(avatars()[2]!)).toBe(true);
    addButton().click();
    await settle();
    expect(menuItems().map(labelOf)).toEqual(["Bob", "Dave (provider disabled)", Resources.formatUnavailable("Offline"), Resources.showTeammatesTitle]);
    expect(["Bob", "Dave (provider disabled)"].map(t => menuItem(t)).map(t => [getComputedStyle(t).opacity, leadOf(t).classList.contains("nol-avatar-unavailable")]))
      .toEqual([["1", false], ["1", true]]);
  });

  it("starts each of Add's rows with its teammate's avatar, with the initials and colours its member avatar shows once added", async () => {
    await create(() => data.teammates.push(data.reviewer));

    addButton().click();
    await settle();
    const rows = teammateRows();
    const offered = rows.map(t => [labelOf(t), leadOf(t).textContent?.trim(), leadOf(t).getAttribute("aria-hidden"), getComputedStyle(leadOf(t)).opacity]);
    const colours = rows.map(t => getComputedStyle(leadOf(t))).map(t => [t.backgroundColor, t.color]);
    menuItem("Code Reviewer").click();
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "A", "CR"]));
    const added = getComputedStyle(avatars()[2]!);

    expect(offered).toEqual([["Bob", "B", "true", "1"], ["Code Reviewer", "CR", "true", "1"], [Resources.formatUnavailable("Offline"), "O", "true", "0.5"]]);
    expect(colours[1]).toEqual([added.backgroundColor, added.color]);
  });

  it("adds a teammate from Add's menu of the others, and removes a member from its own menu", async () => {
    await create();
    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());

    addButton().click();
    await settle();
    const offered = menuItems().map(labelOf);
    menuItem("Bob").click();
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "A", "B"]));
    member("Alice").click();
    await settle();
    const memberActions = menuItems().map(labelOf);
    menuItem(Resources.removeMemberLabel).click();
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "B"]));

    expect(offered).toEqual(["Bob", Resources.formatUnavailable("Offline"), Resources.showTeammatesTitle]);
    expect(memberActions).toEqual([Resources.chatSettingsLabel, Resources.resetSessionLabel, Resources.removeMemberLabel]);
    expect(data.members.map(t => t.teammateId)).toEqual(["bob"]);
  });

  it("resets a member's session from its own menu, and the default teammate's from the default avatar's", async () => {
    await create();
    context.answer(MethodName.ChatSessionReset, () => SampleData.userMessage.toJson());

    member("Alice").click();
    await settle();
    menuItem(Resources.resetSessionLabel).click();
    await Wait.until(() => expect(SessionResets.sentOf(context)).toEqual([`${SampleData.conversation.id}/alice`]));
    Required.of(element().querySelector<HTMLButtonElement>(".nol-teamrun-default")).click();
    await settle();
    const defaultActions = menuItems().map(labelOf);
    menuItem(Resources.resetSessionLabel).click();

    await Wait.until(() => expect(SessionResets.sentOf(context)).toEqual([`${SampleData.conversation.id}/alice`, `${SampleData.conversation.id}/default`]));
    expect(defaultActions).toEqual([Resources.resetSessionLabel]);
  });

  it("keeps a member's Remove disabled while a reply works in the conversation", async () => {
    await create();

    member("Alice").click();
    await settle();
    menuItem(Resources.removeMemberLabel).click();
    await settle();

    expect(store.isWorking(SampleData.conversation.id)).toBe(true);
    expect(menuItem(Resources.removeMemberLabel).getAttribute("aria-disabled")).toBe("true");
    expect(data.members.map(t => t.teammateId)).toEqual(["alice"]);
  });

  describe("a member's Model and effort", () => {
    it("lists the provider's models, the chosen model's efforts and its speeds, in their groups, checking the teammate's own while the chat sets none, and keeps Use own disabled", async () => {
      await create(t => ChatSettingsMenu.answerModelsOn(t));

      await ChatSettingsMenu.openAsync("Alice", member, settle);

      await Wait.until(() => expect(ChatSettingsMenu.shownRowsOf(labelOf))
        .toEqual([new MenuRow("GPT-5", "true"), new MenuRow("GPT-5 mini", "false"), new MenuRow("Low", "false"), new MenuRow("High", "true"),
          new MenuRow(Resources.formatEffort("standard"), "true"), new MenuRow("Fast", "false"), new MenuRow(Resources.formatUseOwnSettings("Alice"), null)]));
      expect(ChatSettingsMenu.groupLabels()).toEqual([Resources.chatModelGroupLabel, Resources.chatEffortGroupLabel, Resources.chatSpeedGroupLabel]);
      expect(ChatSettingsMenu.rows().slice(2, 4).map(t => t.querySelector(".nol-menu-item-description")?.textContent?.trim() ?? null))
        .toEqual([null, "Runs long."]);
      expect([ChatSettingsMenu.separator() !== null, ChatSettingsMenu.useOwn().getAttribute("aria-disabled")]).toEqual([true, "true"]);
    });

    it("checks the chat's own model, effort and speed, filling what it leaves out from the teammate's own, the model's selected effort and the provider's default model while neither sets one, and clears them by Use own", async () => {
      await create(t => {
        ChatSettingsMenu.answerModelsOn(t);
        data.members = [new ChatMember(SampleData.conversation.id, "alice", "t", null, false, null, new ChatMemberSettings("gpt-5-mini", "medium", null)),
          new ChatMember(SampleData.conversation.id, "bob", "t", null, false, null, new ChatMemberSettings(null, null, "fast"))];
      });

      await ChatSettingsMenu.openAsync("Bob", member, settle);
      await Wait.until(() => expect(ChatSettingsMenu.shownRowsOf(labelOf))
        .toEqual([new MenuRow("GPT-5", "true"), new MenuRow("GPT-5 mini", "false"), new MenuRow("Low", "false"), new MenuRow("High", "true"),
          new MenuRow(Resources.formatEffort("standard"), "false"), new MenuRow("Fast", "true"), new MenuRow(Resources.formatUseOwnSettings("Bob"), null)]));
      expect(ChatSettingsMenu.useOwn().getAttribute("aria-disabled")).not.toBe("true");
      ChatSettingsMenu.useOwn().click();
      await Wait.until(() => expect([ChatSettingsMenu.sentOf(context), ChatSettingsMenu.heldFor(store, "bob")])
        .toEqual([[`${SampleData.conversation.id}/bob own`], "own"]));
      await settle();
      await ChatSettingsMenu.openAsync("Alice", member, settle);
      await Wait.until(() => expect(ChatSettingsMenu.shownRowsOf(labelOf))
        .toEqual([new MenuRow("GPT-5", "false"), new MenuRow("GPT-5 mini", "true"), new MenuRow("Low", "false"), new MenuRow("Medium", "true"),
          new MenuRow(Resources.formatUseOwnSettings("Alice"), null)]));
      const groups = ChatSettingsMenu.groupLabels();
      ChatSettingsMenu.useOwn().click();

      await Wait.until(() => expect([ChatSettingsMenu.sentOf(context), ChatSettingsMenu.heldFor(store, "alice")])
        .toEqual([[`${SampleData.conversation.id}/bob own`, `${SampleData.conversation.id}/alice own`], "own"]));
      expect(groups).toEqual([Resources.chatModelGroupLabel, Resources.chatEffortGroupLabel]);
    });

    it("sets the chat's model, effort and speed one choice at a time, keeps on a model change only an effort and speed the new model offers, and sends none for the teammate's own choice, but its own model and effort at another speed", async () => {
      await create(t => ChatSettingsMenu.answerModelsOn(t));

      for (const [label, held] of new Map([["Low", "gpt-5 low -"], ["Fast", "gpt-5 low fast"], ["GPT-5 mini", "gpt-5-mini low -"],
        ["Medium", "gpt-5-mini medium -"], ["GPT-5", "gpt-5 - -"]])) {
        await ChatSettingsMenu.openAsync("Alice", member, settle);
        await Wait.until(() => expect(ChatSettingsMenu.rows().map(labelOf)).toContain(label));
        menuItem(label).click();
        await Wait.until(() => expect([ChatSettingsMenu.sentOf(context).at(-1), ChatSettingsMenu.heldFor(store, "alice")])
          .toEqual([`${SampleData.conversation.id}/alice ${held}`, held]));
        await settle();
      }
      await ChatSettingsMenu.openAsync("Alice", member, settle);
      menuItem("Low").click();
      await Wait.until(() => expect(ChatSettingsMenu.heldFor(store, "alice")).toBe("gpt-5 low -"));
      await settle();
      await ChatSettingsMenu.openAsync("Alice", member, settle);
      menuItem("High").click();
      await Wait.until(() => expect([ChatSettingsMenu.sentOf(context).at(-1), ChatSettingsMenu.heldFor(store, "alice")])
        .toEqual([`${SampleData.conversation.id}/alice own`, "own"]));
      await settle();
      await ChatSettingsMenu.openAsync("Alice", member, settle);

      await Wait.until(() => expect(ChatSettingsMenu.shownRowsOf(labelOf))
        .toEqual([new MenuRow("GPT-5", "true"), new MenuRow("GPT-5 mini", "false"), new MenuRow("Low", "false"), new MenuRow("High", "true"),
          new MenuRow(Resources.formatEffort("standard"), "true"), new MenuRow("Fast", "false"), new MenuRow(Resources.formatUseOwnSettings("Alice"), null)]));
      expect(ChatSettingsMenu.useOwn().getAttribute("aria-disabled")).toBe("true");
      menuItem("Fast").click();
      await Wait.until(() => expect([ChatSettingsMenu.sentOf(context).length, ChatSettingsMenu.heldFor(store, "alice")]).toEqual([8, "gpt-5 high fast"]));
    });

    it("sends nothing for a checked model, effort or speed chosen again, the teammate's own or the chat's, and then sends the next real change", async () => {
      await create(t => {
        ChatSettingsMenu.answerModelsOn(t);
        data.members = [new ChatMember(SampleData.conversation.id, "alice", "t", null, false, null, null),
          new ChatMember(SampleData.conversation.id, "bob", "t", null, false, null, new ChatMemberSettings(null, null, "fast"))];
      });

      for (const label of ["GPT-5", "High", Resources.formatEffort("standard")]) {
        await ChatSettingsMenu.openAsync("Alice", member, settle);
        await Wait.until(() => expect(ChatSettingsMenu.shownRowsOf(labelOf)).toContainEqual(new MenuRow(label, "true")));
        menuItem(label).click();
        await settle();
      }
      for (const label of ["GPT-5", "High", "Fast"]) {
        await ChatSettingsMenu.openAsync("Bob", member, settle);
        await Wait.until(() => expect(ChatSettingsMenu.shownRowsOf(labelOf)).toContainEqual(new MenuRow(label, "true")));
        menuItem(label).click();
        await settle();
      }
      await ChatSettingsMenu.openAsync("Alice", member, settle);
      menuItem("Fast").click();

      await Wait.until(() => expect(ChatSettingsMenu.sentOf(context)).toEqual([`${SampleData.conversation.id}/alice gpt-5 high fast`]));
      expect(ChatSettingsMenu.heldFor(store, "bob")).toBe("- - fast");
    });

    it("offers only Use own to a teammate whose provider is gone, or whose provider's models aren't read", async () => {
      await create(t => {
        onDisabledProvider(t);
        data.members.push(new ChatMember(SampleData.conversation.id, "offline", "t", null, false, null, new ChatMemberSettings("gpt-5", null, null)));
      });

      await ChatSettingsMenu.openAsync("Offline", member, settle);
      const offline = [ChatSettingsMenu.shownRowsOf(labelOf), ChatSettingsMenu.groupLabels(),
        ChatSettingsMenu.useOwn().getAttribute("aria-disabled") === "true"];
      ChatSettingsMenu.useOwn().click();
      await Wait.until(() => expect(ChatSettingsMenu.sentOf(context)).toEqual([`${SampleData.conversation.id}/offline own`]));
      await settle();
      await ChatSettingsMenu.openAsync("Carol (provider disabled)", member, settle);

      expect(offline).toEqual([[new MenuRow(Resources.formatUseOwnSettings("Offline"), null)], [], false]);
      expect([ChatSettingsMenu.shownRowsOf(labelOf), ChatSettingsMenu.groupLabels(), ChatSettingsMenu.separator(),
        ChatSettingsMenu.useOwn().getAttribute("aria-disabled")])
        .toEqual([[new MenuRow(Resources.formatUseOwnSettings("Carol"), null)], [], null, "true"]);
    });

    it("offers only Use own while the provider lists no models", async () => {
      await create(t => t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([])));
      await Wait.until(() => expect(context.count(MethodName.ProviderModelCatalog)).toBeGreaterThan(0));
      await settle();

      await ChatSettingsMenu.openAsync("Alice", member, settle);

      expect([ChatSettingsMenu.shownRowsOf(labelOf), ChatSettingsMenu.groupLabels(), ChatSettingsMenu.useOwn().getAttribute("aria-disabled")])
        .toEqual([[new MenuRow(Resources.formatUseOwnSettings("Alice"), null)], [], "true"]);
    });
  });

  it("adds an extra folder chosen in the folder picker from the folder menu, marks a missing one, and removes one by its close button in the same menu", async () => {
    await create(t => folderChat.answerOn(t, ["/work/gone"]));
    const empty = [folders.button().getAttribute("aria-label"), folders.count()];

    for (const folder of ["/work/api", "/work/gone"]) {
      context.chosenFolder = folder;
      folders.button().click();
      await settle();
      menuItem(Resources.addFolderLabel).click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toContain(folder));
    }
    await Wait.until(() => expect(folders.button().classList.contains("nol-teamrun-folders-missing")).toBe(true));
    const tooltip = fixture.debugElement.query(By.css(".nol-teamrun-folders")).injector.get(TooltipDirective).text();
    const offered = FolderMenuEntry.listIn(await folders.openAsync());
    FoldersMenu.removeOf("gone (missing)").click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(folders.count()).toBe("+1"));

    expect(empty).toEqual([Resources.addFolderLabel, null]);
    expect(tooltip).toBe(`${Resources.formatExtraFoldersLabel(2, 1)}: api, gone (missing)`);
    expect(offered).toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("repo", "D:\\repo"), FolderMenuEntry.separator,
      FolderMenuEntry.caption(Resources.extraFoldersLabel), FolderMenuEntry.folder("api", "/work/api"),
      FolderMenuEntry.remove(Resources.formatRemoveFolderLabel("api")), FolderMenuEntry.folder("gone (missing)", "/work/gone"),
      FolderMenuEntry.remove(Resources.formatRemoveFolderLabel("gone")), FolderMenuEntry.separator, FolderMenuEntry.item(Resources.addFolderLabel), FolderMenuEntry.separator,
      FolderMenuEntry.caption(Resources.scratchFolderTitle), FolderMenuEntry.folder("Empty", "/scratch/c1"), FolderMenuEntry.item(Resources.scratchShowContentsLabel),
      FolderMenuEntry.item(FolderShowLabel.of(navigator.platform))]);
    expect([folderChat.extraFolders.join(","), folders.button().getAttribute("aria-label"), folders.button().classList.contains("nol-teamrun-folders-missing")])
      .toEqual(["/work/api", Resources.formatExtraFoldersLabel(1, 0), false]);
  });

  it("marks no folder missing when the folders can't be checked, and still counts them", async () => {
    await create(t => t.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api"], SampleData.timestamp).toJson())
      .fail(MethodName.ChatFolderCheck, "The engine stopped."));

    await store.addFolder(SampleData.conversation.id, "/work/api");
    await Wait.until(() => expect(context.count(MethodName.ChatFolderCheck)).toBe(1));
    await settle();

    expect([folders.button().getAttribute("aria-label"), folders.button().classList.contains("nol-teamrun-folders-missing")])
      .toEqual([Resources.formatExtraFoldersLabel(1, 0), false]);
  });

  it("adds no folder when the folder picker is cancelled", async () => {
    await create(t => t.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api"], SampleData.timestamp).toJson()));
    context.chosenFolder = null;

    folders.button().click();
    await settle();
    menuItem(Resources.addFolderLabel).click();
    await settle();

    expect([context.count(MethodName.ChatFolderAdd), folders.button().getAttribute("aria-label"), context.shownNotices(Resources.chatActionFailedNotice)])
      .toEqual([0, Resources.addFolderLabel, []]);
  });

  it("drops a check's answer that arrives after the folders changed, keeping the newer check's missing folders", async () => {
    let chosen: readonly string[] = [];
    const held = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatFolderAdd, u => {
      chosen = [...chosen, ChatFolderAttachParams.fromJson(u).folder];

      return SampleData.conversation.withExtraFolders(chosen, SampleData.timestamp).toJson();
    }).answer(MethodName.ChatFolderCheck, () => context.count(MethodName.ChatFolderCheck) === 1 ? held.promise
      : new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson()));

    await store.addFolder(SampleData.conversation.id, "/work/api");
    await Wait.until(() => expect(context.count(MethodName.ChatFolderCheck)).toBe(1));
    await store.addFolder(SampleData.conversation.id, "/work/gone");
    await Wait.until(() => expect(folders.button().classList.contains("nol-teamrun-folders-missing")).toBe(true));
    held.resolve(new ChatMissingFolders(SampleData.conversation.id, ["/work/api"]).toJson());
    await held.promise;
    await settle();

    expect([context.count(MethodName.ChatFolderCheck), folders.button().getAttribute("aria-label")]).toEqual([2, Resources.formatExtraFoldersLabel(2, 1)]);
    const tooltip = fixture.debugElement.query(By.css(".nol-teamrun-folders")).injector.get(TooltipDirective).text();
    expect(tooltip).toBe(`${Resources.formatExtraFoldersLabel(2, 1)}: api, gone (missing)`);
  });

  it("keeps a missing folder shown, and asks for no new check, when the chat's record changes but its folders don't", async () => {
    const chosen = ["/work/api", "/work/gone"];
    const chat = SampleData.conversation.withExtraFolders(chosen, SampleData.timestamp);
    const later = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatFolderAdd, () => chat.toJson())
      .answer(MethodName.ChatRename, () => chat.withTitle("Renamed", SampleData.touchedAt).toJson())
      .answer(MethodName.ChatFolderCheck, () => context.count(MethodName.ChatFolderCheck) === 1
        ? new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson() : later.promise));

    await store.addFolder(SampleData.conversation.id, "/work/gone");
    await Wait.until(() => expect(folders.button().classList.contains("nol-teamrun-folders-missing")).toBe(true));
    const before = FoldersButton.of(fixture.debugElement);
    await store.renameConversation(SampleData.conversation.id, "Renamed");
    await settle();

    const label = Resources.formatExtraFoldersLabel(2, 1);
    expect(before).toEqual(new FoldersButton(label, true, `${label}: api, gone (missing)`));
    expect([store.conversation(SampleData.conversation.id)?.title, context.count(MethodName.ChatFolderCheck)]).toEqual(["Renamed", 1]);
    expect(FoldersButton.of(fixture.debugElement)).toEqual(before);
  });

  it("applies only the newest check's answer when a resync asks again for the same folders before the first check answers", async () => {
    const chat = SampleData.conversation.withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp);
    const first = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatFolderAdd, () => chat.toJson())
      .answer(MethodName.ChatList, u => ChatListParams.fromJson(u).projectId === SampleData.project.id ? [chat.toJson()] : [])
      .answer(MethodName.ChatFolderCheck, () => context.count(MethodName.ChatFolderCheck) === 1 ? first.promise
        : new ChatMissingFolders(SampleData.conversation.id, []).toJson()));

    await store.addFolder(SampleData.conversation.id, "/work/gone");
    await Wait.until(() => expect(context.count(MethodName.ChatFolderCheck)).toBe(1));
    context.emit(EventName.StateResyncRequested, null);
    await Wait.until(() => expect(context.count(MethodName.ChatFolderCheck)).toBe(2));
    await settle();
    first.resolve(new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson());
    await first.promise;
    await settle();

    const label = Resources.formatExtraFoldersLabel(2, 0);
    expect(FoldersButton.of(fixture.debugElement)).toEqual(new FoldersButton(label, false, `${label}: api, gone`));
  });

  it("drops the missing warning when the chat's only extra folder, a missing one, is removed", async () => {
    await create(t => t.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/gone"], SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderRemove, () => SampleData.conversation.withExtraFolders([], SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson()));
    await store.addFolder(SampleData.conversation.id, "/work/gone");
    await Wait.until(() => expect(FoldersButton.of(fixture.debugElement).isMissing).toBe(true));

    await store.removeFolder(SampleData.conversation.id, "/work/gone");
    await settle();

    expect([FoldersButton.of(fixture.debugElement), context.count(MethodName.ChatFolderCheck)])
      .toEqual([new FoldersButton(Resources.addFolderLabel, false, Resources.addFolderLabel), 1]);
  });

  it("says in the folder menu when the chat's provider doesn't get extra folders, with its reason", async () => {
    const cells = Object.fromEntries(Object.values(ProviderAbility).map(t => [t, (t === ProviderAbility.ExtraFolders ? AbilityCell.cannot("no flag for a chat")
      : AbilityCell.works(AbilitySource.Outside)).toJson()]));
    const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, ProviderAbilities.fromJson({ cells }));
    await create(t => t.answer(MethodName.ProviderKindList, () => [codex.toJson(), SampleData.claude.toJson()]));
    await Wait.until(() => expect(store.kinds().some(t => !Object.isNull(t.reasonAgainst(ProviderAbility.ExtraFolders)))).toBe(true));
    const menu = await folders.openAsync();
    const refusal = PartReads.one(menu, ".nol-teamrun-folder-refusal");

    expect([refusal.textContent?.trim(), refusal.getAttribute("role"), refusal.getAttribute("aria-disabled")])
      .toEqual([Resources.formatExtraFoldersRefused("Codex", "no flag for a chat"), "menuitem", "true"]);
    expect(menuItems().map(labelOf)).toEqual([Resources.addFolderLabel, Resources.scratchShowContentsLabel, FolderShowLabel.of(navigator.platform)]);
  });

  describe("with a main folder and extra folders", () => {
    it("lists the main folder, then the extra folders, each with its close button, then Add a folder…, each folder with its path under its name, and shows the project's folder first, with no action of its own, without an attached one", async () => {
      await create(t => folderChat.answerOn(t));
      const none = FolderMenuEntry.listIn(await folders.openAsync());
      await folders.closeAsync();
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await settle();
      const extrasOnly = FolderMenuEntry.listIn(await folders.openAsync());
      await folders.closeAsync();
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      const both = FolderMenuEntry.listIn(await folders.openAsync());

      const extraSection = [FolderMenuEntry.caption(Resources.extraFoldersLabel), FolderMenuEntry.folder("api", "/work/api"),
        FolderMenuEntry.remove(Resources.formatRemoveFolderLabel("api")), FolderMenuEntry.separator];
      const projectSection = [FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("repo", "D:\\repo"), FolderMenuEntry.separator];
      const scratchSection = [FolderMenuEntry.separator, FolderMenuEntry.caption(Resources.scratchFolderTitle),
        FolderMenuEntry.folder(Resources.scratchEmptyShort, "/scratch/c1"), FolderMenuEntry.item(Resources.scratchShowContentsLabel),
        FolderMenuEntry.item(FolderShowLabel.of(navigator.platform))];
      expect(none).toEqual([...projectSection, FolderMenuEntry.item(Resources.addFolderLabel), ...scratchSection]);
      expect(extrasOnly).toEqual([...projectSection, ...extraSection, FolderMenuEntry.item(Resources.addFolderLabel), ...scratchSection]);
      expect(both).toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("CONTEXT", "/work/CONTEXT"),
        FolderMenuEntry.item(Resources.replaceFolderLabel), FolderMenuEntry.item(Resources.detachFolderLabel), FolderMenuEntry.separator, ...extraSection,
        FolderMenuEntry.item(Resources.addFolderLabel), ...scratchSection]);
    });

    it("removes the extra folder whose close button is pressed, closing the menu, names it in the button's label and tooltip and its path in its description, describes Replace and Detach by the main folder's name and path, and leaves a main folder of the same name", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/home/ada/context");
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      await folders.openAsync();
      const remove = FoldersMenu.removeOf("context");
      const named = [remove.getAttribute("aria-label"), Required.of(getDebugNode(remove)).injector.get(TooltipDirective).text()];
      const described = [menuItem(Resources.replaceFolderLabel), menuItem(Resources.detachFolderLabel), remove].map(t => FoldersMenu.describedTexts(t));

      remove.click();
      const asked = await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(false);
      const cancelled = context.count(MethodName.ChatFolderRemove);
      await folders.openAsync();
      FoldersMenu.removeOf("context").click();
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual([]));
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());

      expect(named).toEqual([Resources.formatRemoveFolderLabel("context"), Resources.formatRemoveFolderLabel("context")]);
      expect([asked.text.includes(Resources.formatRemoveFolderText("/home/ada/context")), cancelled]).toEqual([true, 0]);
      expect(described).toEqual([["CONTEXT", "/work/CONTEXT"], ["CONTEXT", "/work/CONTEXT"], ["/home/ada/context"]]);
      expect([folders.requested(MethodName.ChatFolderRemove), store.conversation(SampleData.conversation.id)?.attachedFolder, context.count(MethodName.ChatFolderDetach)])
        .toEqual([["/home/ada/context"], "/work/CONTEXT", 0]);
    });

    it("replaces the main folder after asking, and detaches it, from the menu by the pointer", async () => {
      await create(t => folderChat.answerOn(t));
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();
      context.chosenFolder = "/work/other";

      await folders.openAsync();
      menuItem(Resources.replaceFolderLabel).click();
      await settle();
      const asked = document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim();
      document.querySelector<HTMLButtonElement>("nol-teamrun-confirm-dialog .nol-teamrun-confirm")?.click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe("/work/other"));
      await folders.openAsync();
      menuItem(Resources.detachFolderLabel).click();
      const detaching = await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(false);
      const cancelled = context.count(MethodName.ChatFolderDetach);
      await folders.openAsync();
      menuItem(Resources.detachFolderLabel).click();
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBeNull());

      expect(asked).toBe(Resources.formatReplaceFolderText("/work/site", "/work/other"));
      expect([detaching.text.includes(Resources.formatDetachFolderText("/work/other")), cancelled]).toEqual([true, 0]);
      expect(folders.requested(MethodName.ChatFolderAttach)).toEqual(["/work/site", "/work/other"]);
    });

    it("moves through Replace the folder…, Detach the folder, each close button and Add a folder… by the arrow keys, and runs each by the keys", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await store.addFolder(SampleData.conversation.id, "/work/web");
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();

      await folders.openByKeysAsync();
      const order = [FoldersMenu.focusedLabel()];
      for (let step = 0; step < 4; step++) {
        await userEvent.keyboard("{ArrowDown}");
        order.push(FoldersMenu.focusedLabel());
      }
      await folders.closeAsync();
      context.chosenFolder = "/work/other";
      await folders.openByKeysAsync();
      await userEvent.keyboard("{Enter}");
      await settle();
      document.querySelector<HTMLButtonElement>("nol-teamrun-confirm-dialog .nol-teamrun-confirm")?.click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe("/work/other"));
      await folders.openByKeysAsync();
      await userEvent.keyboard("{ArrowDown}");
      await userEvent.keyboard("{Enter}");
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBeNull());
      context.chosenFolder = "/work/new";
      await folders.openByKeysAsync();
      const opened = FoldersMenu.focusedLabel();
      await userEvent.keyboard("{Enter}");
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual(["/work/api", "/work/web", "/work/new"]));
      await folders.openByKeysAsync();
      for (let step = 0; step < 7 && FoldersMenu.focusedLabel() !== Resources.formatRemoveFolderLabel("api"); step++)
        await userEvent.keyboard("{ArrowUp}");
      const removing = FoldersMenu.focusedLabel();
      await userEvent.keyboard("{Enter}");
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual(["/work/web", "/work/new"]));
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());

      expect(order)
        .toEqual([Resources.replaceFolderLabel, Resources.detachFolderLabel, Resources.formatRemoveFolderLabel("api"), Resources.formatRemoveFolderLabel("web"),
        Resources.addFolderLabel]);
      expect([opened, removing]).toEqual([Resources.addFolderLabel, Resources.formatRemoveFolderLabel("api")]);
      expect(folders.requested(MethodName.ChatFolderRemove)).toEqual(["/work/api"]);
    });
  });

  describe("for each main folder a chat can have", () => {
    const own = "/data/chats/c1";
    const attached = "/work/site";
    const shared = "/work/company";
    const extras = ["/work/api", "/work/web"];
    const chatOf = (projectId: string | null, folder: string | null): Chat =>
      new Chat(SampleData.conversation.id, projectId, "First", SampleData.timestamp, SampleData.timestamp, false, null, null, false, folder,
        false, [], false, false, null, null, null, [], [], [], null, Object.isNull(projectId) ? own : null);
    const listed = (context: FakeWindowPartContext, chat: Chat): FakeWindowPartContext => context.answer(MethodName.ChatList,
      t => ChatListParams.fromJson(t).projectId === chat.projectId ? [chat.toJson()] : []).answer(MethodName.ChatFolderCheck,
      () => new ChatMissingFolders(chat.id, []).toJson());
    const attach = [FolderMenuEntry.item(Resources.attachFolderLabel)];
    const replace = [FolderMenuEntry.item(Resources.replaceFolderLabel), FolderMenuEntry.item(Resources.detachFolderLabel)];

    it.each([
      { chat: "with an attached folder", record: chatOf(null, attached).withAttachedFolder(attached, SampleData.timestamp), name: "site", path: attached, actions: replace },
      { chat: "in a project", record: chatOf(SampleData.project.id, null), name: "repo", path: "D:\\repo", actions: [] },
      { chat: "in TeamRun's own folder", record: chatOf(null, own), name: Resources.ownFolderLabel, path: own, actions: attach }
    ].flatMap(t => [0, 1, 2].map(count => ({ ...t, count }))))("shows the main folder of a chat $chat first, and counts only its $count extra folders", async ({ record, name, path, actions, count }) => {
      await create(t => listed(t, record.withExtraFolders(extras.slice(0, count), SampleData.timestamp)));
      const entries = FolderMenuEntry.listIn(await folders.openAsync());

      expect(entries.slice(0, entries.findIndex(t => t === FolderMenuEntry.separator)))
        .toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder(name, path), ...actions]);
      expect([entries.filter(t => t.text === Resources.extraFoldersLabel).length, folders.count()]).toEqual(count === 0 ? [0, null] : [1, `+${count}`]);
    });

    it("attaches a folder from under TeamRun's own folder, and describes Attach by that folder's line and path", async () => {
      await create(t => listed(t, chatOf(null, own)).answer(MethodName.ChatFolderAttach,
        () => chatOf(null, attached).withAttachedFolder(attached, SampleData.timestamp).toJson()));
      context.chosenFolder = attached;
      await folders.openAsync();
      const described = FoldersMenu.describedTexts(menuItem(Resources.attachFolderLabel));
      menuItem(Resources.attachFolderLabel).click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe(attached));

      expect([described, folders.requested(MethodName.ChatFolderAttach)]).toEqual([[Resources.ownFolderLabel, own], [attached]]);
    });

    const organizationChats = [
      { chat: "a teammate's organization chat", record: new Chat("c1", null, "First", "t", "t", false, null, null, false, own, false, [], false, false, null, new OrganizationChat("my-organization", "bob"))
        .withOwnFolder(own) },
      { chat: "a chat placed in the organization", record: chatOf(null, own).withPlace(new ChatPlace("my-organization", OrganizationParent.department("d1")), SampleData.timestamp) }
    ];
    const organization = SampleData.organizationOf([], []);
    const withFolder = (folder: string | null): Organization => new Organization(organization.id, organization.name, folder, 0, "t", "t", [], [], []);
    const mainSection = (): FolderMenuEntry[] => {
      const entries = FolderMenuEntry.listIn(PartReads.one(document.body, "nol-menu"));
      return entries.slice(0, entries.findIndex(t => t === FolderMenuEntry.separator));
    };

    it.each(organizationChats)("shows the organization's folder for $chat, and TeamRun's own once the organization has none", async ({ record }) => {
      await create(t => listed(t, record).answer(MethodName.OrganizationList, () => [withFolder(shared).toJson()]));
      const catalog = OrganizationCatalog.of(context);
      await Wait.until(() => expect(catalog.organizations().map(t => t.folder)).toEqual([shared]));
      const first = FolderMenuEntry.listIn(await folders.openAsync());
      await folders.closeAsync();
      context.emit(EventName.OrganizationChanged, withFolder(null).toJson());
      await Wait.until(() => expect(catalog.organizations().map(t => t.folder)).toEqual([null]));
      await settle();

      expect(first.slice(0, 3)).toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("company", shared), ...attach]);
      expect(FolderMenuEntry.listIn(await folders.openAsync())[1]).toEqual(FolderMenuEntry.folder(Resources.ownFolderLabel, own));
    });

    const responder = new ChatResponder("bob");
    const changes = [
      { change: "nothing else", run: () => Promise.resolve() },
      { change: "a change of the responder", run: (chat: Chat) => {
        context.answer(MethodName.ChatResponderSet, () => chat.withResponder(responder).toJson());
        return store.setResponder(chat.id, responder);
      } },
      { change: "a change of the responder that is rolled back", run: async (chat: Chat) => {
        context.fail(MethodName.ChatResponderSet, "The responder can't be saved.");
        await store.setResponder(chat.id, responder);
        expect(store.conversation(chat.id)?.responder).toBeNull();
      } },
      { change: "a read of the chats that fails", run: async () => {
        context.fail(MethodName.ChatList, "The chats can't be read.");
        context.emit(EventName.StateInvalidated, null);
        await Wait.until(() => expect(store.hasFailedLoads()).toBe(true));
      } },
      { change: "a read of the chats that carries the chat's row forward", run: async (chat: Chat) => {
        const checks = context.count(MethodName.ChatListMembers);
        context.answer(MethodName.ChatList, () => []);
        context.emit(EventName.StateInvalidated, null);
        await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBeGreaterThan(checks));
        expect(store.conversation(chat.id)?.folder).toBe(shared);
      } }
    ];

    it.each(organizationChats.flatMap(t => changes.map(u => ({ ...t, ...u }))))(
      "shows the organization's folder for $chat after a detach and $change, and TeamRun's own as soon as the organization has none", async ({ record, run }) => {
        await create(t => listed(t, record.withAttachedFolder(attached, SampleData.timestamp).withFolder(attached))
          .answer(MethodName.OrganizationList, () => [withFolder(shared).toJson()])
          .answer(MethodName.ChatFolderDetach, () => record.withFolder(shared).toJson()));
        await Wait.until(() => expect(OrganizationCatalog.of(context).listed()).toBe(true));
        await folders.openAsync();
        const before = mainSection();
        const reads = context.count(MethodName.ChatList);
        menuItem(Resources.detachFolderLabel).click();
        await ConfirmDialogPart.openedAsync();
        await ConfirmDialogPart.answerAsync(true);
        await Wait.until(() => expect(store.conversation(record.id)?.attachedFolder).toBeNull());
        const extraReads = context.count(MethodName.ChatList) - reads;
        await run(record.withFolder(shared));
        await settle();
        await folders.openAsync();
        const after = mainSection();
        context.emit(EventName.OrganizationChanged, withFolder(null).toJson());
        await Wait.until(() => expect(mainSection()).not.toEqual(after));

        expect([before, after, mainSection()]).toEqual([
          [FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("site", attached), ...replace],
          [FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("company", shared), ...attach],
          [FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder(Resources.ownFolderLabel, own), ...attach]]);
        expect(extraReads).toBe(0);
      });

    it.each(organizationChats)("keeps the attached folder for $chat after an attach, also once the organization has none", async ({ record }) => {
      await create(t => listed(t, record).answer(MethodName.OrganizationList, () => [withFolder(shared).toJson()])
        .answer(MethodName.ChatFolderAttach, () => record.withAttachedFolder(attached, SampleData.timestamp).withFolder(attached).toJson()));
      const catalog = OrganizationCatalog.of(context);
      await Wait.until(() => expect(catalog.listed()).toBe(true));
      await store.attachFolder(record.id, attached);
      context.emit(EventName.OrganizationChanged, withFolder(null).toJson());
      await Wait.until(() => expect(catalog.organizations().map(t => t.folder)).toEqual([null]));
      await folders.openAsync();

      expect(mainSection()).toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("site", attached), ...replace]);
    });

    it.each(organizationChats)("names no folder for $chat until the organizations are read, then the organization's in the open menu", async ({ record }) => {
      const read = new DeferredResponse();
      await create(t => listed(t, record).answer(MethodName.OrganizationList, () => read.promise));
      const menu = await folders.openAsync();
      const pending = mainSection();
      const described = [menu.getAttribute("aria-describedby"), menuItem(Resources.attachFolderLabel).getAttribute("aria-describedby")];
      read.resolve([withFolder(shared).toJson()]);
      await Wait.until(() => expect(mainSection().length).toBe(3));

      expect([pending, described]).toEqual([[FolderMenuEntry.caption(Resources.mainFolderLabel), ...attach], [null, null]]);
      expect(mainSection()).toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("company", shared), ...attach]);
    });

    it.each(organizationChats)("shows why the organizations can't be read for $chat, and the folder once they are, in the open menu", async ({ record }) => {
      await create(t => listed(t, record).fail(MethodName.OrganizationList, "The organizations can't be read."));
      const catalog = OrganizationCatalog.of(context);
      await Wait.until(() => expect(catalog.loadError()).not.toBeNull());
      const menu = await folders.openAsync();
      const failed = [menu.querySelector(".nol-teamrun-folder-refusal")?.textContent?.trim(), document.querySelector(".nol-teamrun-folder:not(.nol-teamrun-scratch-folder)"),
        labelOf(menuItem(Resources.attachFolderLabel))];
      context.answer(MethodName.OrganizationList, () => [withFolder(shared).toJson()]);
      await catalog.reload();
      await Wait.until(() => expect(menu.querySelector(".nol-teamrun-folder-refusal")).toBeNull());

      expect(failed).toEqual(["The organizations can't be read.", null, Resources.attachFolderLabel]);
      expect(mainSection()).toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("company", shared), ...attach]);
    });

    it.each([0, 1].flatMap(count => [false, true].map(isMissing => ({ count, isMissing }))))(
      "describes the menu by a project's folder and path, missing ($isMissing), with $count extra folders", async ({ count, isMissing }) => {
        await create(t => listed(t, chatOf(SampleData.project.id, null).withExtraFolders(extras.slice(0, count), SampleData.timestamp))
          .answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project, isMissing)]));
        await Wait.until(() => expect(store.isFolderMissing(SampleData.project.id)).toBe(isMissing));

        expect(FoldersMenu.describedTexts(await folders.openAsync())).toEqual([isMissing ? "repo (missing)" : "repo", "D:\\repo"]);
      });

    it("lists no main folder for a chat whose folder has no known owner", async () => {
      const chat = SampleData.conversation;
      await create(t => listed(t, new Chat(chat.id, null, "First", SampleData.timestamp, SampleData.timestamp, false, null, null, false, shared)));

      await folders.openAsync();
      expect(mainSection()).toEqual([FolderMenuEntry.item(Resources.addFolderLabel)]);
    });

    it("lists no main folder for a chat in a project the window hasn't listed", async () => {
      await create(t => listed(t, chatOf(null, own)).answer(MethodName.ChatRename, () => chatOf("unlisted", null).toJson()));
      await store.renameConversation(SampleData.conversation.id, "First");
      await folders.openAsync();

      expect([store.conversation(SampleData.conversation.id)?.projectId, mainSection()]).toEqual(["unlisted", [FolderMenuEntry.item(Resources.addFolderLabel)]]);
    });

    it("lists no main folder, and describes the menu by none, for a chat the window doesn't have", async () => {
      await create();
      fixture.componentRef.setInput("conversationId", "gone");
      await settle();
      const menu = await folders.openAsync();

      expect([mainSection(), menu.getAttribute("aria-describedby")]).toEqual([[FolderMenuEntry.item(Resources.addFolderLabel)], null]);
    });

    it("marks a project's missing folder", async () => {
      await create(t => listed(t, chatOf(SampleData.project.id, null)).answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project, true)]));
      await Wait.until(() => expect(store.isFolderMissing(SampleData.project.id)).toBe(true));

      expect(FolderMenuEntry.listIn(await folders.openAsync())[1]).toEqual(FolderMenuEntry.folder("repo (missing)", "D:\\repo"));
    });
  });

  describe("with the chat's scratch folder", () => {
    const chat = (): ScratchChat => {
      const scratch = new ScratchChat();
      scratch.items = [ScratchChat.folder("builds"), ScratchChat.file("notes.md", 1024)];
      scratch.folderSizes = new Map([["builds", 1023 * 1024]]);
      return scratch;
    };
    const line = (): string | undefined => PartReads.text(document, ".nol-teamrun-scratch-folder .nol-teamrun-folder-name");

    it("counts the folder while its menu is open, then says its size and path, and stops the count when the menu closes", async () => {
      const scratch = chat();
      const counting = new HeldCall();
      scratch.holdAsync = () => counting.promise;
      await create(t => scratch.answerOn(t));

      folders.button().click();
      await Wait.until(() => expect(line()).toBe("Counting 2 items…"));
      counting.release();
      await Wait.until(() => expect(line()).toBe("1 MB in 2 items"));
      const path = PartReads.text(document, ".nol-teamrun-scratch-folder .nol-teamrun-folder-path");
      await folders.closeAsync();
      scratch.holdAsync = () => new Promise(() => undefined);
      folders.button().click();
      await Wait.until(() => expect(line()).toBe("Counting 2 items…"));
      await folders.closeAsync();

      expect(path).toBe(ScratchChat.path);
      expect(context.cancelled.map(t => t.method)).toEqual(["teamrun.chatScratchMeasure"]);
    });

    it("opens the folder's contents, and shows it in its place, saying when that fails", async () => {
      await create(t => chat().answerOn(t));
      await folders.openAsync();
      menuItem(FolderShowLabel.of(navigator.platform)).click();
      await Wait.until(() => expect(context.shownInFolder).toEqual([ScratchChat.path]));
      context.showInFolderFailure = "Not shown";
      const failed = vi.spyOn(store, "reportFailure");
      await folders.openAsync();
      menuItem(FolderShowLabel.of(navigator.platform)).click();
      await Wait.until(() => expect(failed).toHaveBeenCalledWith(ChatAction.ShowInFolder, ScratchChat.path,
        Resources.formatShowInFolderFailed(Resources.scratchFolderTitle), SampleData.conversation.id));

      await folders.openAsync();
      menuItem(Resources.scratchShowContentsLabel).click();
      await ScratchDialogPart.countedAsync();
      const rows = ScratchDialogPart.rows().length;
      ScratchDialogPart.button("cancel").click();

      await Wait.until(() => expect(ScratchDialogPart.isOpen).toBe(false));
      expect(rows).toBe(2);
    });

    it("says why the folder can't be read and doesn't offer to show it", async () => {
      await create(t => t.fail(MethodName.ChatScratchRead, "The chat is gone."));
      await folders.openAsync();

      expect(line()).toBe("The chat is gone.");
      expect(menuItem(FolderShowLabel.of(navigator.platform)).getAttribute("aria-disabled") ?? String(menuItem(FolderShowLabel.of(navigator.platform)).disabled))
        .toBe("true");
    });
  });

  it("offers only Manage teammates when every teammate is a member already", async () => {
    await create(() => data.members.push(...["bob", "offline"].map(t => new ChatMember(SampleData.conversation.id, t, "t", null, false))));

    addButton().click();
    await settle();

    expect(menuItems().map(labelOf)).toEqual([Resources.showTeammatesTitle]);
    expect(document.querySelector("nol-menu nol-menu-separator")).toBeNull();
  });

  it("leads from Add's menu to Manage teammates by keyboard when there are no teammates yet", async () => {
    await create(() => {
      data.teammates = [];
      data.members = [];
    });

    addButton().focus();
    await userEvent.keyboard("{Enter}");
    await settle();
    const rows = menuItems().map(t => [labelOf(t), t.getAttribute("aria-disabled") === "true", t.getAttribute("role")]);
    const separators = document.querySelectorAll("nol-menu nol-menu-separator").length;
    await userEvent.keyboard("{End}");
    const focused = document.activeElement;
    const manage = page.getByRole("menuitem", { name: "Manage teammates", exact: true }).query();
    await userEvent.keyboard("{Enter}");
    await settle();

    expect(rows).toEqual([[Resources.noTeammatesToAdd, true, "menuitem"], ["Manage teammates", false, "menuitem"]]);
    expect(separators).toBe(1);
    expect(manage).not.toBeNull();
    expect(focused).toBe(manage);
    expect(context.openedDocuments.map(t => [t.name, t.instance, t.title])).toEqual([["teamrun.teammates", "teammates", "Teammates"]]);
    expect(menuItems()).toEqual([]);
  });

  it("ends Add's menu of teammates with Manage teammates, below a separator, which adds no one", async () => {
    await create();

    addButton().click();
    await settle();
    const manage = menuItem(Resources.showTeammatesTitle);
    const last = menuItems().at(-1);
    const above = manage.previousElementSibling?.localName;
    manage.click();
    await settle();

    expect(last).toBe(manage);
    expect(above).toBe("nol-menu-separator");
    expect(context.openedDocuments.map(t => t.name)).toEqual([Resources.teammatesDocumentName]);
    expect(data.members.map(t => t.teammateId)).toEqual(["alice"]);
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light },
    { look: "dark", mode: ThemeMode.Dark }
  ])("with $look", ({ mode }) => {
    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it("dims a missing extra folder's row in the muted colour, shows each close button muted and brighter under the pointer, and keeps a missing folder's close button enabled, while a present folder's name keeps the menu's colour", async () => {
      await create(t => t.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson()));
      await store.addFolder(SampleData.conversation.id, "/work/gone");
      await Wait.until(() => expect(folders.button().classList.contains("nol-teamrun-folders-missing")).toBe(true));
      await folders.openAsync();
      const missing = FoldersMenu.removeOf("gone (missing)");
      const present = FoldersMenu.removeOf("api");
      const muted = TokenColor.read("--nol-text-muted", folders.button());
      const menuText = TokenColor.read("--nol-menu-text", folders.button());
      const bright = TokenColor.read("--nol-icon-color", folders.button());
      const resting = [getComputedStyle(missing).color, getComputedStyle(present).color];

      await userEvent.hover(present);
      try {
        await Wait.until(() => expect(getComputedStyle(present).color).toBe(bright));

        expect(muted).not.toBe(menuText);
        expect(muted).not.toBe(bright);
        expect(resting).toEqual([muted, muted]);
        expect([FoldersMenu.nameColour("gone (missing)"), FoldersMenu.nameColour("api")]).toEqual([muted, menuText]);
        expect([missing.disabled, missing.getAttribute("aria-disabled") === "true"]).toEqual([false, false]);
      }
      finally {
        await userEvent.unhover(present);
      }
    });

    it("marks a missing main folder's row missing and dims it in the muted colour, and keeps Replace and Detach enabled in the menu's colour", async () => {
      await create(t => folderChat.answerOn(t));
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      context.emit(EventName.AttachedFolderChanged, new AttachedFolderState("/work/site", true).toJson());
      await Wait.until(() => expect(store.isAttachedFolderMissing(Required.of(store.conversation(SampleData.conversation.id)))).toBe(true));
      const menu = await folders.openAsync();
      const muted = TokenColor.read("--nol-text-muted", folders.button());
      const menuText = TokenColor.read("--nol-menu-text", folders.button());
      const actions = [menuItem(Resources.replaceFolderLabel), menuItem(Resources.detachFolderLabel)];

      expect(FolderMenuEntry.listIn(menu).slice(0, 4))
        .toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("site (missing)", "/work/site"),
        FolderMenuEntry.item(Resources.replaceFolderLabel), FolderMenuEntry.item(Resources.detachFolderLabel)]);
      expect(FoldersMenu.nameColour("site (missing)")).toBe(muted);
      expect(actions.map(t => [MenuItemColors.of(t), t.disabled, t.getAttribute("aria-disabled") === "true"]))
        .toEqual([[new MenuItemColors(menuText, null), false, false], [new MenuItemColors(menuText, null), false, false]]);
      expect(actions.map(t => FoldersMenu.describedTexts(t))).toEqual([["site (missing)", "/work/site"], ["site (missing)", "/work/site"]]);
    });
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    const box = (target: Element): DOMRect => target.getBoundingClientRect();

    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("rings the default avatar two borders wide inside its edge in the accent, Highlight under forced colours, when it takes focus from the keyboard, and fills it with the hover colour under the pointer", async () => {
      await create();
      const avatar = Required.of(element().querySelector<HTMLButtonElement>(".nol-teamrun-default"));
      const resting = getComputedStyle(avatar).backgroundColor;
      document.body.tabIndex = -1;
      document.body.focus();
      try {
        await userEvent.tab();

        const unit = FocusRing.borderWidthOf(element());
        const ring = new FocusRing(avatar);
        expect([document.activeElement === avatar, ring.style, ring.width, ring.color, ring.offset])
          .toEqual([true, "solid", 2 * unit, FocusRing.colorOf(element(), forcedColors === "active" ? "Highlight" : "var(--nol-accent)"), -2 * unit]);
      }
      finally {
        document.body.removeAttribute("tabindex");
      }
      await userEvent.hover(avatar);
      try {
        if (forcedColors === "none")
          await Wait.until(() => expect(getComputedStyle(avatar).backgroundColor).toBe(TokenColor.read("--nol-hover", avatar)));
        expect(resting).not.toBe(TokenColor.read("--nol-hover", avatar));
      }
      finally {
        await userEvent.unhover(avatar);
      }
    });

    it("wraps a long refusal under Add's label inside the menu's end, keeping the menu within 32 rem", async () => {
      const reason = "its command line has no flag that adds a folder to a chat, and its settings file names the working folder only, so a second folder never reaches it";
      const cells = Object.fromEntries(Object.values(ProviderAbility).map(t => [t, (t === ProviderAbility.ExtraFolders ? AbilityCell.cannot(reason)
        : AbilityCell.works(AbilitySource.Outside)).toJson()]));
      const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, ProviderAbilities.fromJson({ cells }));
      await create(t => t.answer(MethodName.ProviderKindList, () => [codex.toJson(), SampleData.claude.toJson()]));
      await Wait.until(() => expect(store.kinds().some(t => !Object.isNull(t.reasonAgainst(ProviderAbility.ExtraFolders)))).toBe(true));
      const menu = await folders.openAsync();
      const refusal = PartReads.one(menu, ".nol-teamrun-folder-refusal");
      const addLabel = PartReads.one(menuItem(Resources.addFolderLabel), ".nol-menu-item-label");
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const end = AppearanceFixture.measureLook("menu-item-inset") + AppearanceFixture.measureLook("menu-item-padding");
      const lineHeight = Number.parseFloat(getComputedStyle(refusal).lineHeight);
      const text = document.createRange();
      text.selectNodeContents(refusal);
      const line = refusal.getBoundingClientRect();
      const frame = menu.getBoundingClientRect();

      expect(window.innerWidth).toBeGreaterThan(32 * rem);
      expect(Resources.formatExtraFoldersRefused("Codex", reason).length).toBeGreaterThan(140);
      expect(frame.width).toBeLessThanOrEqual(32 * rem + 0.5);
      AppearanceFixture.expectPixels(line.left, addLabel.getBoundingClientRect().left);
      AppearanceFixture.expectPixels(line.right, frame.right - AppearanceFixture.measureLook("border-width"));
      expect(text.getClientRects().length).toBeGreaterThanOrEqual(2);
      expect(line.height).toBeGreaterThanOrEqual(2 * lineHeight);
      expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(line.right - end + 0.5);
      expect(refusal.scrollWidth).toBeLessThanOrEqual(refusal.clientWidth);
      expect(getComputedStyle(refusal).color).toBe(FocusRing.colorOf(menu, forcedColors === "active" ? "GrayText" : "var(--nol-text-muted)"));
      expect(getComputedStyle(refusal).color).not.toBe(getComputedStyle(addLabel).color);
    });

    it("keeps the menu inside a window narrower than 32 rem at the kit's inset, with a long refusal still wrapping inside it", async () => {
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      await page.viewport(360, 640);
      try {
        const reason = "its command line has no flag that adds a folder to a chat, and its settings file names the working folder only, so a second folder never reaches it";
        const cells = Object.fromEntries(Object.values(ProviderAbility).map(t => [t, (t === ProviderAbility.ExtraFolders ? AbilityCell.cannot(reason)
          : AbilityCell.works(AbilitySource.Outside)).toJson()]));
        const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, ProviderAbilities.fromJson({ cells }));
        await create(t => t.answer(MethodName.ProviderKindList, () => [codex.toJson(), SampleData.claude.toJson()]));
        await Wait.until(() => expect(store.kinds().some(t => !Object.isNull(t.reasonAgainst(ProviderAbility.ExtraFolders)))).toBe(true));
        const menu = await folders.openAsync();
        const refusal = PartReads.one(menu, ".nol-teamrun-folder-refusal");
        const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        const end = AppearanceFixture.measureLook("menu-item-inset") + AppearanceFixture.measureLook("menu-item-padding");
        const text = document.createRange();
        text.selectNodeContents(refusal);
        const line = refusal.getBoundingClientRect();
        const frame = menu.getBoundingClientRect();

        expect(window.innerWidth).toBeLessThan(32 * rem);
        AppearanceFixture.expectPixels(frame.width, window.innerWidth - AppearanceFixture.measureLook("space-4"));
        expect([frame.left >= -0.5, frame.right <= window.innerWidth + 0.5]).toEqual([true, true]);
        AppearanceFixture.expectPixels(line.right, frame.right - AppearanceFixture.measureLook("border-width"));
        expect(text.getClientRects().length).toBeGreaterThanOrEqual(2);
        expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(line.right - end + 0.5);
        expect(refusal.scrollWidth).toBeLessThanOrEqual(refusal.clientWidth);
      }
      finally {
        await page.viewport(viewport.width, viewport.height);
      }
    });

    it("sizes and places a disabled provider's member avatar as the others, and fits its Add row's name and suffix on one line inside the row", async () => {
      await create(onDisabledProvider);
      const [, alice, carol] = avatars().map(box);

      AppearanceFixture.expectPixels(carol!.width, AppearanceFixture.measureLook("avatar-small"));
      AppearanceFixture.expectPixels(carol!.top, alice!.top);
      AppearanceFixture.expectPixels(carol!.left - alice!.right, AppearanceFixture.measureLook("space-2"));
      addButton().click();
      await settle();
      const row = menuItem("Dave (provider disabled)");
      const label = row.querySelector<HTMLElement>(".nol-menu-item-label")!;
      const bob = menuItem("Bob").querySelector<HTMLElement>(".nol-menu-item-label")!;

      AppearanceFixture.expectPixels(box(label).left, box(bob).left);
      AppearanceFixture.expectPixels(box(label).height, box(bob).height);
      expect(box(label).right).toBeLessThanOrEqual(box(row).right);
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
      expect([getComputedStyle(row).opacity, getComputedStyle(leadOf(row)).opacity]).toEqual(["1", "0.5"]);
      const offline = menuItem(Resources.formatUnavailable("Offline")).querySelector<HTMLElement>(".nol-menu-item-label")!;
      AppearanceFixture.expectPixels(box(offline).height, box(bob).height);
      expect(offline.scrollWidth).toBeLessThanOrEqual(offline.clientWidth);
    });

    it("names the main folder in the folder button at its end, a rem inside it, after the folder glyph and centred, with its path in the tooltip, cuts a long name inside the row, and drops it on a detach", async () => {
      const long = `/home/ada/${"a-very-long-folder-name-".repeat(8)}end`;
      await create(t => t.answer(MethodName.ChatFolderAttach, u => SampleData.conversation.withAttachedFolder(ChatFolderAttachParams.fromJson(u).folder, SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderDetach, () => SampleData.conversation.toJson()));
      const before = [folders.buttonName(), folders.buttonPart(".nol-teamrun-folders-glyph").textContent?.trim()];
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();
      const row = box(element());
      const button = box(folders.button());

      expect(before).toEqual([null, Resources.extraFoldersIcon]);
      const name = folders.buttonPart(".nol-teamrun-folders-name");
      const glyph = folders.buttonPart(".nol-teamrun-folders-glyph");
      expect([name.textContent?.trim(), glyph.textContent?.trim(), FoldersButton.of(fixture.debugElement)])
        .toEqual(["site", Resources.attachFolderIcon, new FoldersButton(Resources.formatAttachedFolderNote("/work/site"), false, "/work/site")]);
      AppearanceFixture.expectPixels(row.right - button.right, AppearanceFixture.measureLook("space-4"));
      AppearanceFixture.expectPixels(box(name).left - box(glyph).right, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(FoldersMenu.centreOf(button), FoldersMenu.centreOf(row));
      AppearanceFixture.expectPixels(FoldersMenu.centreOf(box(glyph)), FoldersMenu.centreOf(row));
      AppearanceFixture.expectPixels(FoldersMenu.centreOf(box(name)), FoldersMenu.centreOf(row));
      expect(button.left - box(addButton()).right).toBeGreaterThanOrEqual(AppearanceFixture.measureLook("space-2") - 0.5);
      await store.attachFolder(SampleData.conversation.id, long);
      await settle();
      expect(box(folders.button()).right).toBeLessThanOrEqual(box(element()).right - AppearanceFixture.measureLook("space-4") + 0.5);
      const longName = folders.buttonPart(".nol-teamrun-folders-name");
      expect([longName.scrollWidth > longName.clientWidth, element().scrollWidth <= element().clientWidth]).toEqual([true, true]);
      await store.detachFolder(SampleData.conversation.id);
      await settle();
      expect([folders.buttonName(), folders.buttonPart(".nol-teamrun-folders-glyph").textContent?.trim()]).toEqual([null, Resources.extraFoldersIcon]);
    });

    it("sets the folder button's glyph, main folder's name and extra folders' count in that order, a quarter rem apart and centred, a rem inside its end, and colours it as a warning while an extra folder is missing", async () => {
      let missing: readonly string[] = [];
      await create(t => t.answer(MethodName.ChatFolderAttach, u => SampleData.conversation.withAttachedFolder(ChatFolderAttachParams.fromJson(u).folder, SampleData.timestamp)
        .withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, missing).toJson()));
      const row = (): DOMRect => box(element());
      const alone = box(folders.button());
      const plainColour = getComputedStyle(folders.button()).color;

      AppearanceFixture.expectPixels(row().right - alone.right, AppearanceFixture.measureLook("space-4"));
      AppearanceFixture.expectPixels(FoldersMenu.centreOf(alone), FoldersMenu.centreOf(row()));
      missing = ["/work/gone"];
      await store.addFolder(SampleData.conversation.id, "/work/gone");
      await Wait.until(() => expect(folders.button().classList.contains("nol-teamrun-folders-missing")).toBe(true));
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();
      const glyph = box(folders.buttonPart(".nol-teamrun-folders-glyph"));
      const name = box(folders.buttonPart(".nol-teamrun-folders-name"));
      const count = box(folders.buttonPart(".nol-teamrun-folders-count"));

      expect(folders.buttonPart(".nol-teamrun-folders-count").textContent?.trim()).toBe("+2");
      AppearanceFixture.expectPixels(name.left - glyph.right, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(count.left - name.right, AppearanceFixture.measureLook("space-1"));
      for (const part of [glyph, name, count])
        AppearanceFixture.expectPixels(FoldersMenu.centreOf(part), FoldersMenu.centreOf(row()));
      AppearanceFixture.expectPixels(row().right - box(folders.button()).right, AppearanceFixture.measureLook("space-4"));
      expect(element().scrollWidth).toBeLessThanOrEqual(element().clientWidth);
      if (forcedColors === "none")
        expect(getComputedStyle(folders.button()).color).not.toBe(plainColour);
    });

    it("sets each folder's path on one muted line in the menu's own font under its name, Replace's and Detach's labels under the folder's name, the folders' glyphs over Add's icon, each extra folder's close button on its name line at the menu's end, and cuts a long name and path with an ellipsis", async () => {
      const long = `/home/ada/${"a-very-long-folder-name-".repeat(12)}end`;
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, long);
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      const menu = await folders.openAsync();
      const mainRow = FoldersMenu.row("CONTEXT");
      const longName = `${"a-very-long-folder-name-".repeat(12)}end`;
      const extraRow = FoldersMenu.row(longName);
      const glyph = PartReads.one(mainRow, ".nol-teamrun-folder-glyph");
      const name = PartReads.one(mainRow, ".nol-teamrun-folder-name");
      const path = PartReads.one(mainRow, ".nol-teamrun-folder-path");
      const extraName = PartReads.one(extraRow, ".nol-teamrun-folder-name");
      const longPath = PartReads.one(extraRow, ".nol-teamrun-folder-path");
      const remove = box(FoldersMenu.removeOf(longName));
      const caption = PartReads.one(menu, ".nol-menu-label");
      const actionLabels = [menuItem(Resources.replaceFolderLabel), menuItem(Resources.detachFolderLabel)].map(t => PartReads.one(t, ".nol-menu-item-label"));
      const addIcon = PartReads.one(menuItem(Resources.addFolderLabel), ".nol-menu-item-icon");
      const paths = [...menu.querySelectorAll(".nol-teamrun-folder-path")];
      const family = getComputedStyle(name).fontFamily;
      const face = AppearanceFixture.measureLook("icon-button");
      const end = AppearanceFixture.measureLook("menu-item-inset") + AppearanceFixture.measureLook("menu-item-padding");
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

      expect(box(caption).bottom).toBeLessThanOrEqual(box(mainRow).top + 0.5);
      expect(box(path).top).toBeGreaterThanOrEqual(box(name).bottom - 0.5);
      AppearanceFixture.expectPixels(box(path).left, box(name).left);
      AppearanceFixture.expectPixels(box(name).left - box(glyph).right, AppearanceFixture.measureLook("menu-item-padding"));
      for (const label of actionLabels)
        AppearanceFixture.expectPixels(box(label).left, box(name).left);
      AppearanceFixture.expectPixels(box(glyph).left, box(addIcon).left);
      AppearanceFixture.expectPixels(FoldersMenu.centreOf(remove), FoldersMenu.centreOf(box(extraName)));
      AppearanceFixture.expectPixels(remove.right - (remove.width - face) / 2, box(extraRow).right - end);
      expect(box(extraName).right).toBeLessThanOrEqual(remove.left + (remove.width - face) / 2 + 0.5);
      AppearanceFixture.expectPixels(box(extraRow).height, box(mainRow).height);
      expect(paths.map(t => getComputedStyle(t).fontFamily)).toEqual([family, family, family]);
      expect([getComputedStyle(path).fontSize, getComputedStyle(longPath).textOverflow, getComputedStyle(longPath).whiteSpace])
        .toEqual([`${AppearanceFixture.measureLook("text-small")}px`, "ellipsis", "nowrap"]);
      if (forcedColors === "none")
        expect(getComputedStyle(path).color).toBe(TokenColor.read("--nol-text-muted", menu));
      expect([longPath.scrollWidth > longPath.clientWidth, extraName.scrollWidth > extraName.clientWidth, box(longPath).height])
        .toEqual([true, true, box(path).height]);
      expect(box(menu).right).toBeLessThanOrEqual(window.innerWidth);
      expect(box(longPath).right).toBeLessThanOrEqual(remove.left - AppearanceFixture.measureLook("space-2") + 0.5);
      AppearanceFixture.expectPixels(box(longPath).right, box(extraName).right);
      expect(window.innerWidth).toBeGreaterThan(32 * rem);
      expect(box(menu).width).toBeLessThanOrEqual(32 * rem + 0.5);
      await userEvent.hover(longPath);
      try {
        await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(long));
      }
      finally {
        await userEvent.unhover(longPath);
      }
    });

    it("sets its avatars and Add half a rem apart, a rem inside its start, Add half a rem inside its top and bottom, all centred, with no rule under them", async () => {
      await create(() => data.members.push(new ChatMember(SampleData.conversation.id, "bob", "t", null, false)));
      const [first, second, third] = avatars().map(box);
      const add = box(addButton());
      const row = box(element());
      const style = getComputedStyle(element());

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      AppearanceFixture.expectPixels(first!.left - row.left, AppearanceFixture.measureLook("space-4"));
      AppearanceFixture.expectPixels(add.top - row.top, AppearanceFixture.measureLook("space-2"));
      for (const avatar of [first!, second!, third!]) {
        AppearanceFixture.expectPixels(avatar.width, AppearanceFixture.measureLook("avatar-small"));
        AppearanceFixture.expectPixels(avatar.height, AppearanceFixture.measureLook("avatar-small"));
        AppearanceFixture.expectPixels(avatar.top + avatar.height / 2, row.top + row.height / 2);
      }
      AppearanceFixture.expectPixels(second!.left - first!.right, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(third!.left - second!.right, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(add.left - third!.right, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(add.width, AppearanceFixture.measureLook("icon-button"));
      AppearanceFixture.expectPixels(add.top + add.height / 2, row.top + row.height / 2);
      AppearanceFixture.expectPixels(row.bottom - add.bottom, AppearanceFixture.measureLook("space-2"));
      expect(style.borderBottomWidth).toBe("0px");
      expect(style.borderBottomStyle).toBe("none");
    });

    it("scrolls its members from its top to its bottom edge, so their scrollbar sits on the row's bottom, with the avatars still centred", async () => {
      await create(() => data.members.push(new ChatMember(SampleData.conversation.id, "bob", "t", null, false)));
      const scroller = element().querySelector<HTMLElement>(".nol-teamrun-members")!;
      const row = box(element());
      const members = box(scroller);

      expect(getComputedStyle(scroller).overflowX).toBe("auto");
      AppearanceFixture.expectPixels(members.top, row.top);
      AppearanceFixture.expectPixels(members.bottom, row.bottom);
      for (const avatar of avatars().map(box))
        AppearanceFixture.expectPixels(avatar.top + avatar.height / 2, row.top + row.height / 2);
    });
  });

  describe.each([
    { geometry: "the default theme's", theme: DefaultTheme.theme },
    { geometry: "the fixture theme's", theme: FixtureTheme.theme }
  ])("with $geometry geometry", ({ theme }) => {
    beforeEach(() => AppearanceFixture.apply(theme, ThemeMode.Light));

    afterEach(() => AppearanceFixture.reset());

    it("sizes each avatar in Add's menu as the members' avatars, centres it on its row, and starts its name a menu padding after it", async () => {
      await create();

      addButton().click();
      await settle();
      const rows = teammateRows();

      expect(rows.map(labelOf)).toEqual(["Bob", Resources.formatUnavailable("Offline")]);
      for (const row of rows) {
        const avatar = leadOf(row).getBoundingClientRect();
        const box = row.getBoundingClientRect();
        const label = (row.querySelector(".nol-menu-item-label") as HTMLElement).getBoundingClientRect();
        AppearanceFixture.expectPixels(avatar.width, AppearanceFixture.measureLook("avatar-small"));
        AppearanceFixture.expectPixels(avatar.height, AppearanceFixture.measureLook("avatar-small"));
        AppearanceFixture.expectPixels(avatar.top + avatar.height / 2, box.top + box.height / 2);
        AppearanceFixture.expectPixels(avatar.left - box.left, AppearanceFixture.measureLook("menu-item-inset") + AppearanceFixture.measureLook("menu-item-padding"));
        AppearanceFixture.expectPixels(label.left - avatar.right, AppearanceFixture.measureLook("menu-item-padding"));
        AppearanceFixture.expectPixels(label.top + label.height / 2, box.top + box.height / 2);
      }
    });

    for (const mode of [ThemeMode.Light, ThemeMode.Dark])
      it(`keeps a quarter rem of its row above and below each avatar in Add's menu, so neighbouring avatars stand apart, in ${mode} mode`, async () => {
        AppearanceFixture.apply(theme, mode);
        await create(() => data.teammates.push(data.reviewer));
        const space = AppearanceFixture.measureLook("space-1");

        addButton().click();
        await settle();
        const rows = teammateRows();
        const avatars = rows.map(t => leadOf(t).getBoundingClientRect());

        expect(rows.map(labelOf)).toEqual(["Bob", "Code Reviewer", Resources.formatUnavailable("Offline")]);
        for (const [index, row] of rows.entries()) {
          const box = row.getBoundingClientRect();
          expect(avatars[index]!.top - box.top).toBeGreaterThanOrEqual(space - 0.5);
          expect(box.bottom - avatars[index]!.bottom).toBeGreaterThanOrEqual(space - 0.5);
        }
        for (const [index, avatar] of avatars.slice(1).entries())
          expect(avatar.top - avatars[index]!.bottom).toBeGreaterThanOrEqual(space * 2 - 0.5);
      });
  });

  describe("under forced colours and at 200% zoom", () => {
    const withMembers = async (): Promise<void> => {
      await create(onDisabledProvider);
      await Wait.until(() => expect(avatars().length).toBeGreaterThan(2));
    };
    const openMenu = async (): Promise<HTMLElement> => {
      addButton().click();
      await settle();
      return await Wait.until(() => {
        const menu = document.querySelector<HTMLElement>("nol-menu");
        if (Object.isNull(menu))
          throw new Error("Add's menu isn't open.");
        return menu;
      });
    };

    it("keeps every member, Add and Add's menu visible under forced colours, with their states and focus rings", async () => {
      await withMembers();
      expect(await AccessibilityFixture.expectVisibleForcedAsync(element())).toBeGreaterThan(0);
      await AccessibilityFixture.expectVisibleForcedAsync(await openMenu());
    });

    it("neither cuts, crosses nor loses a member, Add or Add's menu at 200% zoom", async () => {
      await withMembers();
      await AccessibilityFixture.expectFitsZoomedAsync(element(), settle);
      await AccessibilityFixture.zoomedAsync(async () => AccessibilityFixture.expectFitsZoomedAsync(await openMenu(), settle));
    });

    it("keeps the folder button and its menu, with each folder's name, path and close button, visible under forced colours", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      expect(await AccessibilityFixture.expectVisibleForcedAsync(element())).toBeGreaterThan(0);
      await AccessibilityFixture.expectVisibleForcedAsync(await folders.openAsync());
    });

    it("neither cuts, crosses nor loses the folder button or its menu at 200% zoom", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      await AccessibilityFixture.expectFitsZoomedAsync(element(), settle);
      await AccessibilityFixture.zoomedAsync(async () => AccessibilityFixture.expectFitsZoomedAsync(await folders.openAsync(), settle));
    });
  });
});
