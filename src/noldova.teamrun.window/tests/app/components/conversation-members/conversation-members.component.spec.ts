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
import {
  AbilityCell, AbilitySource, AuthStatus, ChatFolderAttachParams, ChatMissingFolders, ConversationListParams, ConversationMember, DefaultTeammate, EventName, Harness, Message, MessageAuthor, MessageStatus, MethodName,
  ObservedSettings, PlanUsage, PlanWindow, PlanWindowName, Provenance, Provider, ProviderAbilities, ProviderAbility, ProviderKind, ProviderModel, ProviderProfile, RequestedSettings, Teammate
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { ConversationMembersComponent } from "../../../../src/app/components/conversation-members/conversation-members.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ComposerDefaultService } from "../../../../src/app/services/composer-default.service";
import { EngineResync } from "../../../../src/app/services/engine-resync";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FolderMenuEntry } from "../../../fixtures/folder-menu-entry.fixture";
import { FoldersButton } from "../../../fixtures/folders-button.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MenuItemColors } from "../../../fixtures/menu-item-colors.fixture";
import { PointerEventsFixture } from "../../../fixtures/pointer-events.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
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
  const foldersButton = (): HTMLButtonElement => {
    const found = element().querySelector<HTMLButtonElement>(".nol-teamrun-folders");
    if (Object.isNull(found))
      throw new Error("No folder button is shown.");
    return found;
  };
  const addButton = (): HTMLButtonElement => element().querySelector<HTMLButtonElement>(".nol-teamrun-add-member") as HTMLButtonElement;
  const menuItems = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
  const labelOf = (row: Element): string | undefined => row.querySelector(".nol-menu-item-label")?.textContent?.trim();
  const leadOf = (row: Element): HTMLElement => row.querySelector<HTMLElement>(".nol-menu-item-lead nol-avatar") as HTMLElement;
  const menuItem = (label: string): HTMLButtonElement => {
    const found = menuItems().find(t => labelOf(t) === label);
    if (Object.isUndefined(found))
      throw new Error(`No menu item reads ${label}.`);
    return found;
  };
  const openFoldersMenu = async (): Promise<HTMLElement> => {
    foldersButton().click();
    await settle();

    return await Wait.until(() => {
      const menu = document.querySelector<HTMLElement>("nol-menu");
      if (Object.isNull(menu))
        throw new Error("The folder menu isn't open.");

      return menu;
    });
  };
  const closeMenu = async (): Promise<void> => {
    foldersButton().click();
    await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
    await settle();
  };
  const folderRow = (name: string): HTMLElement => {
    const found = [...document.querySelectorAll<HTMLElement>(".nol-teamrun-folder")]
      .find(t => t.querySelector(".nol-teamrun-folder-name")?.textContent?.trim() === name);
    if (Object.isUndefined(found))
      throw new Error(`No folder row reads ${name}.`);

    return found;
  };
  const partOf = (row: Element, part: string): HTMLElement => {
    const found = row.querySelector<HTMLElement>(part);
    if (Object.isNull(found))
      throw new Error(`The row has no ${part}.`);

    return found;
  };
  const removeUnder = (name: string): HTMLButtonElement => {
    const row = folderRow(name);
    const next = row.nextElementSibling;
    if (!(next instanceof HTMLButtonElement) || next.getAttribute("aria-describedby") !== row.id || labelOf(next) !== Resources.removeFolderLabel)
      throw new Error(`No Remove from chat follows ${name}.`);

    return next;
  };
  const off = new Provider("a2", "codex", "Off", "D:\\profiles\\off", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp, false);
  const onDisabledProvider = (context: FakeWindowPartContext): void => {
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), off.toJson()]);
    data.teammates.push(new Teammate("carol", "Carol", null, "a2", Harness.Provider, null, null, "t", "t"),
      new Teammate("dave", "Dave", null, "a2", Harness.Provider, null, null, "t", "t"));
    data.members.push(new ConversationMember(SampleData.conversation.id, "carol", "t", null, false));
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
    park?.remove();
    park = null;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await fixture?.whenStable();
    ChatStoreService.release(context);
    ComposerDefaultService.release(context);
  });

  it("shows the default teammate's avatar, then each member's, named with its provider, model and effort, then Add and the folders button", async () => {
    await create(() => data.members.push(new ConversationMember(SampleData.conversation.id, "offline", "t", null, false)));

    expect(element().getAttribute("role")).toBe("group");
    expect(element().getAttribute("aria-label")).toBe(Resources.conversationMembersLabel);
    expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "A", "O"]);
    expect(avatars()[0]?.getAttribute("aria-label")).toBe(`${Resources.defaultTeammateLabel} · Codex · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort}`);
    expect(member("Alice").contains(avatars()[1]!)).toBe(true);
    expect(member("Offline").contains(avatars()[2]!)).toBe(true);
    expect(addButton().getAttribute("aria-label")).toBe(Resources.addMemberLabel);
    expect(addButton().nextElementSibling).toBe(foldersButton());
    expect(element().lastElementChild).toBe(foldersButton());
  });

  it("sorts the members and Add's menu by name, ignoring case with an accented name beside its letter", async () => {
    await create(() => {
      data.teammates = ["zoe", "edgar", "Émile", "bob", "Élise", "Alice", "dora"].map(t => new Teammate(t, t, null, "a1", Harness.Provider, null, null, "t", "t"));
      data.members = ["zoe", "Émile", "bob", "Alice"].map(t => new ConversationMember(SampleData.conversation.id, t, "t", null, false));
    });

    expect([...element().querySelectorAll(".nol-teamrun-member")].map(t => t.getAttribute("aria-label"))).toEqual(["Alice", "bob", "Émile", "zoe"]);
    addButton().click();
    await settle();
    expect(menuItems().map(labelOf)).toEqual(["dora", "edgar", "Élise"]);
  });

  it("shows the initials of a spaced name's first two words on its member's avatar", async () => {
    await create(() => {
      data.teammates.push(data.reviewer);
      data.members.push(new ConversationMember(SampleData.conversation.id, "reviewer", "t", null, false));
    });

    expect(avatars().map(t => t.textContent?.trim())).toEqual(["D", "A", "CR"]);
    expect(member("Code Reviewer").contains(avatars()[2]!)).toBe(true);
  });

  it("shows each avatar's name, provider, model and effort in its tooltip, and says when a member is unavailable", async () => {
    await parkPointerAsync();
    await create(() => data.members.push(new ConversationMember(SampleData.conversation.id, "offline", "t", null, false)));
    const tooltipOf = async (target: Element): Promise<string | null> => {
      PointerEventsFixture.enter(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      const shown = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
      PointerEventsFixture.leave(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
      return shown;
    };

    expect(await tooltipOf(avatars()[0]!)).toBe(`${Resources.defaultTeammateLabel} · Codex · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort}`);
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
      data.members.push(new ConversationMember(SampleData.conversation.id, "erin", "t", null, false));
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
      data.members.push(new ConversationMember(SampleData.conversation.id, "bob", "t", null, false), new ConversationMember(SampleData.conversation.id, "carol", "t", null, false));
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

  it("names the default teammate after TeamRun when no provider is known", async () => {
    await create(t => t.answer(MethodName.ProviderKindList, () => []));

    expect(avatars()[0]?.getAttribute("aria-label"))
      .toBe(`${Resources.defaultTeammateLabel} · ${Resources.teamRunLabel} · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort}`);
  });

  it("names the default model as the provider does, for the default teammate and each member", async () => {
    await parkPointerAsync();
    await create(t => {
      t.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, false, "Auto").toJson()]);
      data.members.push(new ConversationMember(SampleData.conversation.id, "bob", "t", null, false));
      data.members.push(new ConversationMember(SampleData.conversation.id, "offline", "t", null, false));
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
      data.members.push(new ConversationMember(SampleData.conversation.id, "pam", "t", null, false));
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
    expect(menuItems().map(labelOf)).toEqual(["Bob", "Dave (provider disabled)", Resources.formatUnavailable("Offline")]);
    expect(["Bob", "Dave (provider disabled)"].map(t => menuItem(t)).map(t => [getComputedStyle(t).opacity, leadOf(t).classList.contains("nol-avatar-unavailable")]))
      .toEqual([["1", false], ["1", true]]);
  });

  it("starts each of Add's rows with its teammate's avatar, with the initials and colours its member avatar shows once added", async () => {
    await create(() => data.teammates.push(data.reviewer));

    addButton().click();
    await settle();
    const rows = menuItems();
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

    expect(offered).toEqual(["Bob", Resources.formatUnavailable("Offline")]);
    expect(memberActions).toEqual([Resources.removeMemberLabel]);
    expect(data.members.map(t => t.teammateId)).toEqual(["bob"]);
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

  it("adds an extra folder chosen in the folder picker from the folder menu, marks a missing one, and removes one from the same menu", async () => {
    let folders: readonly string[] = [];
    const answer = () => SampleData.conversation.withExtraFolders(folders, SampleData.timestamp).toJson();
    await create(t => t.answer(MethodName.ChatFolderAdd, u => {
      folders = [...folders, ChatFolderAttachParams.fromJson(u).folder];
      return answer();
    }).answer(MethodName.ChatFolderRemove, u => {
      folders = folders.filter(v => v !== ChatFolderAttachParams.fromJson(u).folder);
      return answer();
    }).answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, folders.filter(u => u.endsWith("gone"))).toJson()));
    const count = (): string | null => foldersButton().querySelector(".nol-teamrun-folders-count")?.textContent?.trim() ?? null;
    const empty = [foldersButton().getAttribute("aria-label"), count()];

    for (const folder of ["/work/api", "/work/gone"]) {
      context.chosenFolder = folder;
      foldersButton().click();
      await settle();
      menuItem(Resources.addFolderLabel).click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toContain(folder));
    }
    await Wait.until(() => expect(foldersButton().classList.contains("nol-teamrun-folders-missing")).toBe(true));
    const tooltip = fixture.debugElement.query(By.css(".nol-teamrun-folders")).injector.get(TooltipDirective).text();
    const offered = FolderMenuEntry.listIn(await openFoldersMenu());
    removeUnder("gone (missing)").click();
    await Wait.until(() => expect(count()).toBe("+1"));

    expect(empty).toEqual([Resources.addFolderLabel, null]);
    expect(tooltip).toBe(`${Resources.formatExtraFoldersLabel(2, 1)}: api, gone (missing)`);
    expect(offered).toEqual([FolderMenuEntry.caption(Resources.extraFoldersLabel), FolderMenuEntry.folder("api", "/work/api"), FolderMenuEntry.item(Resources.removeFolderLabel),
      FolderMenuEntry.folder("gone (missing)", "/work/gone"), FolderMenuEntry.item(Resources.removeFolderLabel), FolderMenuEntry.separator,
      FolderMenuEntry.item(Resources.addFolderLabel)]);
    expect([folders.join(","), foldersButton().getAttribute("aria-label"), foldersButton().classList.contains("nol-teamrun-folders-missing")])
      .toEqual(["/work/api", Resources.formatExtraFoldersLabel(1, 0), false]);
  });

  it("marks no folder missing when the folders can't be checked, and still counts them", async () => {
    await create(t => t.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api"], SampleData.timestamp).toJson())
      .fail(MethodName.ChatFolderCheck, "The engine stopped."));

    await store.addFolder(SampleData.conversation.id, "/work/api");
    await Wait.until(() => expect(context.count(MethodName.ChatFolderCheck)).toBe(1));
    await settle();

    expect([foldersButton().getAttribute("aria-label"), foldersButton().classList.contains("nol-teamrun-folders-missing")])
      .toEqual([Resources.formatExtraFoldersLabel(1, 0), false]);
  });

  it("adds no folder when the folder picker is cancelled", async () => {
    await create(t => t.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api"], SampleData.timestamp).toJson()));
    context.chosenFolder = null;

    foldersButton().click();
    await settle();
    menuItem(Resources.addFolderLabel).click();
    await settle();

    expect([context.count(MethodName.ChatFolderAdd), foldersButton().getAttribute("aria-label"), context.shownNotices(Resources.chatActionFailedNotice)])
      .toEqual([0, Resources.addFolderLabel, []]);
  });

  it("drops a check's answer that arrives after the folders changed, keeping the newer check's missing folders", async () => {
    let folders: readonly string[] = [];
    const held = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatFolderAdd, u => {
      folders = [...folders, ChatFolderAttachParams.fromJson(u).folder];
      return SampleData.conversation.withExtraFolders(folders, SampleData.timestamp).toJson();
    }).answer(MethodName.ChatFolderCheck, () => context.count(MethodName.ChatFolderCheck) === 1 ? held.promise
      : new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson()));

    await store.addFolder(SampleData.conversation.id, "/work/api");
    await Wait.until(() => expect(context.count(MethodName.ChatFolderCheck)).toBe(1));
    await store.addFolder(SampleData.conversation.id, "/work/gone");
    await Wait.until(() => expect(foldersButton().classList.contains("nol-teamrun-folders-missing")).toBe(true));
    held.resolve(new ChatMissingFolders(SampleData.conversation.id, ["/work/api"]).toJson());
    await held.promise;
    await settle();

    expect([context.count(MethodName.ChatFolderCheck), foldersButton().getAttribute("aria-label")]).toEqual([2, Resources.formatExtraFoldersLabel(2, 1)]);
    const tooltip = fixture.debugElement.query(By.css(".nol-teamrun-folders")).injector.get(TooltipDirective).text();
    expect(tooltip).toBe(`${Resources.formatExtraFoldersLabel(2, 1)}: api, gone (missing)`);
  });

  it("keeps a missing folder shown, and asks for no new check, when the chat's record changes but its folders don't", async () => {
    const folders = ["/work/api", "/work/gone"];
    const chat = SampleData.conversation.withExtraFolders(folders, SampleData.timestamp);
    const later = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatFolderAdd, () => chat.toJson())
      .answer(MethodName.ConversationRename, () => chat.withTitle("Renamed", SampleData.touchedAt).toJson())
      .answer(MethodName.ChatFolderCheck, () => context.count(MethodName.ChatFolderCheck) === 1
        ? new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson() : later.promise));

    await store.addFolder(SampleData.conversation.id, "/work/gone");
    await Wait.until(() => expect(foldersButton().classList.contains("nol-teamrun-folders-missing")).toBe(true));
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
      .answer(MethodName.ConversationList, u => ConversationListParams.fromJson(u).projectId === SampleData.project.id ? [chat.toJson()] : [])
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
    foldersButton().click();
    await settle();
    const refusal = menuItem(Resources.formatExtraFoldersRefused("Codex", "no flag for a chat"));

    expect(refusal.getAttribute("aria-disabled")).toBe("true");
    expect(menuItems().map(labelOf)).toEqual([Resources.addFolderLabel, Resources.formatExtraFoldersRefused("Codex", "no flag for a chat")]);
  });

  describe("with a main folder and extra folders", () => {
    let main: string | null = null;
    let extras: readonly string[] = [];
    const chat = () => SampleData.conversation.withExtraFolders(extras, SampleData.timestamp).withAttachedFolder(main, SampleData.timestamp).toJson();
    const requested = (method: MethodName): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(method))
      .map(t => ChatFolderAttachParams.fromJson(t.parameters).folder);
    const createWithFolders = async (attached: string | null, added: readonly string[]): Promise<void> => {
      main = null;
      extras = [];
      await create(t => t.answer(MethodName.ChatFolderAttach, u => {
        main = ChatFolderAttachParams.fromJson(u).folder;

        return chat();
      }).answer(MethodName.ChatFolderDetach, () => {
        main = null;

        return chat();
      }).answer(MethodName.ChatFolderAdd, u => {
        extras = [...extras, ChatFolderAttachParams.fromJson(u).folder];

        return chat();
      }).answer(MethodName.ChatFolderRemove, u => {
        const removed = ChatFolderAttachParams.fromJson(u).folder;
        extras = extras.filter(v => v !== removed);

        return chat();
      }).answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, []).toJson()));
      for (const folder of added)
        await store.addFolder(SampleData.conversation.id, folder);
      if (!Object.isNull(attached))
        await store.attachFolder(SampleData.conversation.id, attached);
      await settle();
    };
    const focusedLabel = (): string | undefined => {
      const focused = document.activeElement;

      return Object.isNull(focused) ? undefined : labelOf(focused);
    };

    it("lists the main folder, then the extra folders, then Add a folder…, each folder with its path under its name, and starts with the extra folders, or only Add, without a main folder", async () => {
      await createWithFolders(null, []);
      const none = FolderMenuEntry.listIn(await openFoldersMenu());
      await closeMenu();
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await settle();
      const extrasOnly = FolderMenuEntry.listIn(await openFoldersMenu());
      await closeMenu();
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      const both = FolderMenuEntry.listIn(await openFoldersMenu());

      const extraSection = [FolderMenuEntry.caption(Resources.extraFoldersLabel), FolderMenuEntry.folder("api", "/work/api"), FolderMenuEntry.item(Resources.removeFolderLabel),
        FolderMenuEntry.separator];
      expect(none).toEqual([FolderMenuEntry.item(Resources.addFolderLabel)]);
      expect(extrasOnly).toEqual([...extraSection, FolderMenuEntry.item(Resources.addFolderLabel)]);
      expect(both).toEqual([FolderMenuEntry.caption(Resources.mainFolderLabel), FolderMenuEntry.folder("CONTEXT", "/work/CONTEXT"),
        FolderMenuEntry.item(Resources.replaceFolderLabel), FolderMenuEntry.item(Resources.detachFolderLabel), FolderMenuEntry.separator, ...extraSection,
        FolderMenuEntry.item(Resources.addFolderLabel)]);
    });

    it("removes the extra folder named above its Remove from chat, and leaves a main folder of the same name", async () => {
      await createWithFolders("/work/CONTEXT", ["/home/ada/context"]);
      await openFoldersMenu();
      const mainRow = folderRow("CONTEXT");
      const described = [menuItem(Resources.replaceFolderLabel), menuItem(Resources.detachFolderLabel)].map(t => t.getAttribute("aria-describedby"));
      const removeDescribed = document.getElementById(removeUnder("context").getAttribute("aria-describedby") ?? String.empty)?.textContent;

      removeUnder("context").click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual([]));

      expect(described).toEqual([mainRow.id, mainRow.id]);
      expect(removeDescribed).toContain("/home/ada/context");
      expect([requested(MethodName.ChatFolderRemove), store.conversation(SampleData.conversation.id)?.attachedFolder, context.count(MethodName.ChatFolderDetach)])
        .toEqual([["/home/ada/context"], "/work/CONTEXT", 0]);
    });

    it("replaces the main folder after asking, and detaches it, from the menu by the pointer", async () => {
      await createWithFolders("/work/site", []);
      context.chosenFolder = "/work/other";

      await openFoldersMenu();
      menuItem(Resources.replaceFolderLabel).click();
      await settle();
      const asked = document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim();
      document.querySelector<HTMLButtonElement>("nol-teamrun-confirm-dialog .nol-teamrun-confirm")?.click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe("/work/other"));
      await openFoldersMenu();
      menuItem(Resources.detachFolderLabel).click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBeNull());

      expect(asked).toBe(Resources.formatReplaceFolderText("/work/site", "/work/other"));
      expect(requested(MethodName.ChatFolderAttach)).toEqual(["/work/site", "/work/other"]);
    });

    it("runs Replace the folder…, Detach the folder, Add a folder… and Remove from chat from the menu by the keys", async () => {
      await createWithFolders("/work/site", ["/work/api"]);
      const openByKeysAsync = async (): Promise<void> => {
        foldersButton().focus();
        await userEvent.keyboard("{Enter}");
        await Wait.until(() => expect(document.activeElement?.matches("button[nol-menu-item]")).toBe(true));
      };

      context.chosenFolder = "/work/other";
      await openByKeysAsync();
      const first = focusedLabel();
      await userEvent.keyboard("{Enter}");
      await settle();
      document.querySelector<HTMLButtonElement>("nol-teamrun-confirm-dialog .nol-teamrun-confirm")?.click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe("/work/other"));
      await openByKeysAsync();
      await userEvent.keyboard("{ArrowDown}");
      const second = focusedLabel();
      await userEvent.keyboard("{Enter}");
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBeNull());
      context.chosenFolder = "/work/new";
      await openByKeysAsync();
      const removeFirst = focusedLabel();
      await userEvent.keyboard("{ArrowDown}");
      const add = focusedLabel();
      await userEvent.keyboard("{Enter}");
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual(["/work/api", "/work/new"]));
      await openByKeysAsync();
      await userEvent.keyboard("{Enter}");
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual(["/work/new"]));

      expect([first, second, removeFirst, add]).toEqual([Resources.replaceFolderLabel, Resources.detachFolderLabel, Resources.removeFolderLabel, Resources.addFolderLabel]);
      expect(requested(MethodName.ChatFolderRemove)).toEqual(["/work/api"]);
    });
  });

  it("offers no teammate to add when every teammate is a member already", async () => {
    await create(() => data.members.push(...["bob", "offline"].map(t => new ConversationMember(SampleData.conversation.id, t, "t", null, false))));

    addButton().click();
    await settle();

    expect(menuItems().map(t => [labelOf(t), t.getAttribute("aria-disabled"), t.querySelector("nol-avatar")])).toEqual([[Resources.noTeammatesToAdd, "true", null]]);
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light },
    { look: "dark", mode: ThemeMode.Dark }
  ])("with $look", ({ mode }) => {
    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it("dims a missing folder's row and its Remove from chat in the muted colour and keeps Remove enabled, while a present folder's rows keep the menu's colour", async () => {
      await create(t => t.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson()));
      await store.addFolder(SampleData.conversation.id, "/work/gone");
      await Wait.until(() => expect(foldersButton().classList.contains("nol-teamrun-folders-missing")).toBe(true));
      await openFoldersMenu();
      const missing = removeUnder("gone (missing)");
      const nameColour = (name: string): string => getComputedStyle(partOf(folderRow(name), ".nol-teamrun-folder-name")).color;

      const muted = TokenColor.read("--nol-text-muted", foldersButton());
      const menuText = TokenColor.read("--nol-menu-text", foldersButton());

      expect(muted).not.toBe(menuText);
      expect(MenuItemColors.of(missing)).toEqual(new MenuItemColors(muted, null));
      expect(MenuItemColors.of(removeUnder("api"))).toEqual(new MenuItemColors(menuText, null));
      expect([nameColour("gone (missing)"), nameColour("api")]).toEqual([muted, menuText]);
      expect([missing.disabled, missing.getAttribute("aria-disabled") === "true"]).toEqual([false, false]);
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
      const name = (): HTMLElement | null => foldersButton().querySelector<HTMLElement>(".nol-teamrun-folders-name");
      const shownName = (): HTMLElement => partOf(foldersButton(), ".nol-teamrun-folders-name");
      const glyph = (): HTMLElement => partOf(foldersButton(), ".nol-teamrun-folders-glyph");
      const centre = (target: DOMRect): number => target.top + target.height / 2;
      const before = [name(), glyph().textContent?.trim()];
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();
      const row = box(element());
      const button = box(foldersButton());

      expect(before).toEqual([null, Resources.extraFoldersIcon]);
      expect([shownName().textContent?.trim(), glyph().textContent?.trim(), FoldersButton.of(fixture.debugElement)])
        .toEqual(["site", Resources.attachFolderIcon, new FoldersButton(Resources.formatAttachedFolderNote("/work/site"), false, "/work/site")]);
      AppearanceFixture.expectPixels(row.right - button.right, AppearanceFixture.measureLook("space-4"));
      AppearanceFixture.expectPixels(box(shownName()).left - box(glyph()).right, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(centre(button), centre(row));
      AppearanceFixture.expectPixels(centre(box(glyph())), centre(row));
      AppearanceFixture.expectPixels(centre(box(shownName())), centre(row));
      expect(button.left - box(addButton()).right).toBeGreaterThanOrEqual(AppearanceFixture.measureLook("space-2") - 0.5);
      await store.attachFolder(SampleData.conversation.id, long);
      await settle();
      expect(box(foldersButton()).right).toBeLessThanOrEqual(box(element()).right - AppearanceFixture.measureLook("space-4") + 0.5);
      expect([shownName().scrollWidth > shownName().clientWidth, element().scrollWidth <= element().clientWidth]).toEqual([true, true]);
      await store.detachFolder(SampleData.conversation.id);
      await settle();
      expect([name(), glyph().textContent?.trim()]).toEqual([null, Resources.extraFoldersIcon]);
    });

    it("sets the folder button's glyph, main folder's name and extra folders' count in that order, a quarter rem apart and centred, a rem inside its end, and colours it as a warning while an extra folder is missing", async () => {
      let missing: readonly string[] = [];
      await create(t => t.answer(MethodName.ChatFolderAttach, u => SampleData.conversation.withAttachedFolder(ChatFolderAttachParams.fromJson(u).folder, SampleData.timestamp)
        .withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, missing).toJson()));
      const row = (): DOMRect => box(element());
      const centre = (target: DOMRect): number => target.top + target.height / 2;
      const alone = box(foldersButton());
      const plainColour = getComputedStyle(foldersButton()).color;

      AppearanceFixture.expectPixels(row().right - alone.right, AppearanceFixture.measureLook("space-4"));
      AppearanceFixture.expectPixels(centre(alone), centre(row()));
      missing = ["/work/gone"];
      await store.addFolder(SampleData.conversation.id, "/work/gone");
      await Wait.until(() => expect(foldersButton().classList.contains("nol-teamrun-folders-missing")).toBe(true));
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();
      const glyph = box(partOf(foldersButton(), ".nol-teamrun-folders-glyph"));
      const name = box(partOf(foldersButton(), ".nol-teamrun-folders-name"));
      const count = box(partOf(foldersButton(), ".nol-teamrun-folders-count"));

      expect(partOf(foldersButton(), ".nol-teamrun-folders-count").textContent?.trim()).toBe("+2");
      AppearanceFixture.expectPixels(name.left - glyph.right, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(count.left - name.right, AppearanceFixture.measureLook("space-1"));
      for (const part of [glyph, name, count])
        AppearanceFixture.expectPixels(centre(part), centre(row()));
      AppearanceFixture.expectPixels(row().right - box(foldersButton()).right, AppearanceFixture.measureLook("space-4"));
      expect(element().scrollWidth).toBeLessThanOrEqual(element().clientWidth);
      if (forcedColors === "none")
        expect(getComputedStyle(foldersButton()).color).not.toBe(plainColour);
    });

    it("sets each folder's path on one muted mono line under its name, each action's label under the folder's name, the folders' glyphs over Add's icon, and cuts a long path with an ellipsis", async () => {
      const long = `/home/ada/${"a-very-long-folder-name-".repeat(12)}end`;
      await create(t => t.answer(MethodName.ChatFolderAttach, u => SampleData.conversation.withAttachedFolder(ChatFolderAttachParams.fromJson(u).folder, SampleData.timestamp)
        .withExtraFolders([long], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders([long], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, []).toJson()));
      await store.addFolder(SampleData.conversation.id, long);
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      const menu = await openFoldersMenu();
      const mainRow = folderRow("CONTEXT");
      const longName = `${"a-very-long-folder-name-".repeat(12)}end`;
      const extraRow = folderRow(longName);
      const glyph = partOf(mainRow, ".nol-teamrun-folder-glyph");
      const name = partOf(mainRow, ".nol-teamrun-folder-name");
      const path = partOf(mainRow, ".nol-teamrun-folder-path");
      const longPath = partOf(extraRow, ".nol-teamrun-folder-path");
      const caption = partOf(menu, ".nol-menu-label");
      const actionLabels = [menuItem(Resources.replaceFolderLabel), menuItem(Resources.detachFolderLabel), removeUnder(longName)]
        .map(t => partOf(t, ".nol-menu-item-label"));
      const addIcon = partOf(menuItem(Resources.addFolderLabel), ".nol-menu-item-icon");
      const mono = document.body.appendChild(document.createElement("span"));
      mono.style.fontFamily = "var(--nol-font-mono)";
      const monoFamily = getComputedStyle(mono).fontFamily;
      mono.remove();
      const lineHeight = (target: HTMLElement): number => box(target).height;

      expect(box(caption).bottom).toBeLessThanOrEqual(box(mainRow).top + 0.5);
      expect(box(path).top).toBeGreaterThanOrEqual(box(name).bottom - 0.5);
      AppearanceFixture.expectPixels(box(path).left, box(name).left);
      AppearanceFixture.expectPixels(box(name).left - box(glyph).right, AppearanceFixture.measureLook("menu-item-padding"));
      for (const label of actionLabels)
        AppearanceFixture.expectPixels(box(label).left, box(name).left);
      AppearanceFixture.expectPixels(box(glyph).left, box(addIcon).left);
      expect([getComputedStyle(path).fontFamily, getComputedStyle(path).fontSize, getComputedStyle(longPath).textOverflow, getComputedStyle(longPath).whiteSpace])
        .toEqual([monoFamily, `${AppearanceFixture.measureLook("text-small")}px`, "ellipsis", "nowrap"]);
      if (forcedColors === "none")
        expect(getComputedStyle(path).color).toBe(TokenColor.read("--nol-text-muted", menu));
      expect([longPath.scrollWidth > longPath.clientWidth, lineHeight(longPath)]).toEqual([true, lineHeight(path)]);
      expect(box(menu).right).toBeLessThanOrEqual(window.innerWidth);
    });

    it("sets its avatars and Add half a rem apart, a rem inside its start, Add half a rem inside its top and bottom, all centred, with no rule under them", async () => {
      await create(() => data.members.push(new ConversationMember(SampleData.conversation.id, "bob", "t", null, false)));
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
      await create(() => data.members.push(new ConversationMember(SampleData.conversation.id, "bob", "t", null, false)));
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
      const rows = menuItems();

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
        const rows = menuItems();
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

    const withFolders = async (): Promise<void> => {
      await create(t => t.answer(MethodName.ChatFolderAttach, u => SampleData.conversation.withAttachedFolder(ChatFolderAttachParams.fromJson(u).folder, SampleData.timestamp)
        .withExtraFolders(["/work/api", "/work/gone"], SampleData.timestamp).toJson())
        .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, ["/work/gone"]).toJson()));
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await Wait.until(() => expect(foldersButton().classList.contains("nol-teamrun-folders-missing")).toBe(true));
    };

    it("keeps the folder button and its menu, with each folder's name, path and actions, visible under forced colours", async () => {
      await withFolders();
      expect(await AccessibilityFixture.expectVisibleForcedAsync(element())).toBeGreaterThan(0);
      await AccessibilityFixture.expectVisibleForcedAsync(await openFoldersMenu());
    });

    it("neither cuts, crosses nor loses the folder button or its menu at 200% zoom", async () => {
      await withFolders();
      await AccessibilityFixture.expectFitsZoomedAsync(element(), settle);
      await AccessibilityFixture.zoomedAsync(async () => AccessibilityFixture.expectFitsZoomedAsync(await openFoldersMenu(), settle));
    });
  });
});
