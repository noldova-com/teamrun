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
import { HostAccount, HostSignIn } from "@noldova/git.hosting.protocol";
import {
  AbilityCell, AbilitySource, AttachedFolderState, AuthStatus, Chat, ChatFolderAttachParams, ChatMemberSettings, ChatMissingFolders, ChatListParams, ChatMember, ChatPlace, ChatResponder, ChatResponderParams, DataFolder, EventName, Harness, LimitPool, Message, MessageAuthor, MessageStatus, MethodName,
  ObservedSettings, Organization, OrganizationChat, OrganizationParent, PlanUsage, PlanWindow, PlanWindowName,
  Provenance, Provider, ProviderAbilities, ProviderAbility, ProviderKind, ProviderListModelsParams,
  ProviderModel, ProviderSpeed, PullRequestsMatch, RequestedSettings, Teammate,
  TeammateFallback, TeammateIssueList, TeammatePullRequestList
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { ConversationMembersComponent } from "../../../../src/app/components/conversation-members/conversation-members.component";
import { CatalogReads } from "../../../../src/app/models/catalog-reads";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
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
import { MenuRow } from "../../../fixtures/menu-row.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointerEventsFixture } from "../../../fixtures/pointer-events.fixture";
import { PullRequestBatches } from "../../../fixtures/pull-request-batches.fixture";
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
  const showLabel = FolderShowLabel.of(navigator.platform);
  const show = FolderMenuEntry.action(showLabel);
  const changing = [FolderMenuEntry.action(Resources.replaceFolderLabel), FolderMenuEntry.action(Resources.detachFolderLabel), show];
  const scratchRow = (line: string): FolderMenuEntry[] =>
    [FolderMenuEntry.folder(Resources.scratchFolderTitle, line), FolderMenuEntry.action(Resources.scratchShowContentsLabel), show];
  const extraRow = (name: string, path: string): FolderMenuEntry[] => [FolderMenuEntry.folder(name, path), FolderMenuEntry.action(Resources.formatRemoveFolderLabel(name)), show];
  const off = new Provider("a2", "codex", "Off", "D:\\profiles\\off", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp, false);
  const onDisabledProvider = (context: FakeWindowPartContext): void => {
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), off.toJson()]);
    data.teammates.push(new Teammate("carol", "Carol", null, "a2", Harness.Provider, null, null, "t", "t"),
      new Teammate("dave", "Dave", null, "a2", Harness.Provider, null, null, "t", "t"));
    data.members.push(new ChatMember(SampleData.conversation.id, "carol", "t", null, false));
  };
  const aliceTooltip = async (): Promise<string | undefined> => {
    await fixture.whenStable();
    PointerEventsFixture.enter(member("Alice"));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
    const shown = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();
    PointerEventsFixture.leave(member("Alice"));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
    return shown;
  };
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const create = async (configure: (context: FakeWindowPartContext) => void = () => undefined): Promise<void> => {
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
  });

  it("shows each member's avatar, then Add and the folders button", async () => {
    await create(() => data.members.push(new ChatMember(SampleData.conversation.id, "offline", "t", null, false)));

    expect(element().getAttribute("role")).toBe("group");
    expect(element().getAttribute("aria-label")).toBe(Resources.conversationMembersLabel);
    expect(avatars().map(t => t.textContent?.trim())).toEqual(["A", "O"]);
    expect(member("Alice").contains(avatars()[0]!)).toBe(true);
    expect(member("Offline").contains(avatars()[1]!)).toBe(true);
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

    expect(avatars().map(t => t.textContent?.trim())).toEqual(["A", "CR"]);
    expect(member("Code Reviewer").contains(avatars()[1]!)).toBe(true);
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

  it("names in a member's tooltip the account it goes on with, also while a reply runs there, and its own once that has room", async () => {
    await parkPointerAsync();
    const spare = new Provider("a2", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
    const plan = (providerId: string, percent: number, readAt: string): PlanUsage =>
      new PlanUsage("codex", providerId, [new PlanWindow(PlanWindowName.FiveHour, percent, null)], readAt, null, percent === 100);
    const running = new Message("r9", SampleData.conversation.id, 9, MessageAuthor.Provider, "m1", MessageStatus.Running, [],
      new Provenance("a2", new RequestedSettings("codex", "gpt-spare", "low"), new ObservedSettings(null, null, null, null), "s1", false),
      SampleData.timestamp, SampleData.timestamp, null, [], "alice", "Alice");
    await create(t => {
      data.teammates = data.teammates.map(u => u.id !== "alice" ? u : new Teammate(u.id, u.name, u.role, u.providerId, u.harness, u.model, u.effort, "t", "t",
        null, null, null, [], true, [new TeammateFallback("a2", "gpt-spare", "low")]));
      t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), spare.toJson()]);
      t.answer(MethodName.PlanUsageList, () => [plan("a1", 100, "2026-10-22T09:00:00.000Z").toJson()]);
    });
    const personal = "Alice · Codex · Personal · gpt-spare · Low";

    expect(await aliceTooltip()).toBe(personal);
    context.emit(EventName.MessageCreated, running.toJson());
    context.emit(EventName.PlanUsageUpdated, plan("a1", 10, "2026-10-22T10:00:00.000Z").toJson());
    context.emit(EventName.PlanUsageUpdated, plan("a2", 100, "2026-10-22T10:00:00.000Z").toJson());
    expect(await aliceTooltip()).toBe(personal);
    context.emit(EventName.MessageUpdated, SampleData.withStatus(running, MessageStatus.Completed).toJson());
    expect(await aliceTooltip()).toBe("Alice · Codex · Work · gpt-5 · High");
  });

  it("names and offers in a member's tooltip and menu what its next reply uses on another account", async () => {
    await parkPointerAsync();
    const others = [new Provider("a2", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t"),
      new Provider("a4", "claude", "Tuesday", "D:/tuesday", AuthStatus.LoggedIn, null, null, null, null, "t")];
    const show = async (entry: TeammateFallback): Promise<string | undefined> => {
      await create(t => {
        data.teammates = data.teammates.map(u => u.id !== "alice" ? u : new Teammate(u.id, u.name, u.role, u.providerId, u.harness, "gpt-5", "high", "t", "t",
          null, null, null, [], true, [entry]));
        data.members = data.members.map(u => u.teammateId !== "alice" ? u : u.withSettings(new ChatMemberSettings("gpt-5-mini", "low")));
        ChatSettingsMenu.answerModelsOn(t);
        t.answer(MethodName.ProviderKindList, () => [SampleData.codex, SampleData.claude].map(u => ({ ...u.toJson(), reportsLimits: true })));
        t.answer(MethodName.ProviderList, () => [SampleData.provider, ...others].map(u => u.toJson()));
        t.answer(MethodName.PlanUsageList, () => [new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, 100, null)],
          "2026-10-22T09:00:00.000Z", null, true).toJson()]);
      });
      const tooltip = await aliceTooltip();
      member("Alice").click();
      await settle();
      menuItem(Resources.chatSettingsLabel).click();
      await settle();
      return tooltip;
    };

    expect(await show(new TeammateFallback("a2", "gpt-spare", "low"))).toBe("Alice · Codex · Personal · GPT-5 mini · Low");
    expect(ChatSettingsMenu.shownRowsOf(labelOf).filter(t => t.checked === "true").map(t => t.label)).toEqual(["GPT-5 mini", "Low"]);
    menuItem("GPT-5").click();
    await settle();
    expect(store.membersOf(SampleData.conversation.id).find(t => t.teammateId === "alice")?.settings?.model).toBe("gpt-5");
    fixture.destroy();
    ChatStoreService.release(context);
    TestBed.resetTestingModule();

    expect(await show(new TeammateFallback("a4", "opus", "max"))).toBe("Alice · Claude Code · Tuesday · opus · Max");
    expect(document.querySelector(".nol-teamrun-member-away")?.textContent?.trim()).toBe(Resources.formatSettingsFromSustain("Claude Code"));
    expect(ChatSettingsMenu.groupLabels()).toEqual([]);
    menuItem(Resources.changeInTeammateLabel).click();
    await Wait.until(() => expect(document.activeElement?.matches(".nol-teamrun-fallback-model button")).toBe(true));
    [...document.querySelectorAll<HTMLButtonElement>("nol-teamrun-teammate-dialog button")].find(t => t.textContent?.trim() === Resources.cancelLabel)?.click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-teammate-dialog")).toBeNull());
  });

  it("offers in a member's menu the next account's own models, and keeps the entry's effort when the speed changes", async () => {
    await parkPointerAsync();
    const spare = new Provider("a2", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
    await create(t => {
      data.teammates = data.teammates.map(u => u.id !== "alice" ? u : new Teammate(u.id, u.name, u.role, u.providerId, u.harness, "gpt-5", "high", "t", "t",
        null, null, null, [], true, [new TeammateFallback("a2", "gpt-spare", "low")]));
      data.members = data.members.map(u => u.teammateId !== "alice" ? u : u.withSettings(new ChatMemberSettings("gpt-5", null, null, null, true)));
      t.answer(MethodName.ProviderModelCatalog, u => SampleData.catalog([ProviderListModelsParams.fromJson(u).providerId === "a2"
        ? new ProviderModel("gpt-spare", "GPT Spare", "", ["low", "medium"], true, null, true, "medium", {}, [new ProviderSpeed("fast", "Fast")])
        : new ProviderModel("gpt-5", "GPT-5", "", ["low", "high"], true, null, true, "high")]));
      t.answer(MethodName.ProviderList, () => [SampleData.provider, spare].map(u => u.toJson()));
      t.answer(MethodName.PlanUsageList, () => [new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, 100, null)],
        "2026-10-22T09:00:00.000Z", null, true).toJson()]);
    });
    await Wait.until(async () => expect(await aliceTooltip()).toBe("Alice · Codex · Personal · GPT Spare · Low"));

    await ChatSettingsMenu.openAsync("Alice", member, settle);
    const labels = ChatSettingsMenu.shownRowsOf(labelOf).map(t => t.label);
    menuItem("Fast").click();
    await settle();

    expect(["GPT Spare", "Low", "Medium", "GPT-5", "High"].map(t => labels.includes(t))).toEqual([true, true, true, false, false]);
    expect(ChatSettingsMenu.sentOf(context)).toEqual([`${SampleData.conversation.id}/alice gpt-spare low fast`]);
  });

  it("keeps a running reply's model and effort in the member's tooltip when they change for the next one, until it ends", async () => {
    await parkPointerAsync();
    await create();
    const running = new Message("r9", SampleData.conversation.id, 9, MessageAuthor.Provider, "m1", MessageStatus.Running, [],
      new Provenance("a1", new RequestedSettings("codex", "gpt-5", "high"), new ObservedSettings(null, null, null, null), "s1", false),
      SampleData.timestamp, SampleData.timestamp, null, [], "alice", "Alice");
    const chooseAsync = (settings: ChatMemberSettings): Promise<boolean> => store.setMemberSettings(SampleData.conversation.id, "alice", settings);

    context.emit(EventName.MessageCreated, running.toJson());
    await chooseAsync(new ChatMemberSettings("gpt-5", "medium"));
    const afterEffort = await aliceTooltip();
    await chooseAsync(new ChatMemberSettings("gpt-5-mini", "medium"));
    const afterModel = await aliceTooltip();
    context.emit(EventName.MessageUpdated, SampleData.withStatus(running, MessageStatus.Completed).toJson());

    expect([afterEffort, afterModel, await aliceTooltip()])
      .toEqual(["Alice · Codex · Work · gpt-5 · High", "Alice · Codex · Work · gpt-5 · High", "Alice · Codex · Work · gpt-5-mini · Medium"]);
  });

  it("names in a member's tooltip the model and effort chosen in this chat, and says when that model's plan is used up", async () => {
    await parkPointerAsync();
    await create(u => {
      const limitPools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
      u.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools }]);
      u.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
        new ProviderModel("gpt-5", "gpt-5", "Fixture", ["low", "high"], true, null, true, "high"),
        new ProviderModel("gpt-other", "Other", "Fixture", ["low", "high"], false, null, true, "high")]));
      u.answer(MethodName.PlanUsageList, () => [new PlanUsage("codex", "a1",
        [new PlanWindow(PlanWindowName.FiveHour, 100, null, null, null, false, null, "other")], "2026-10-22T09:00:00.000Z", null, true).toJson()]);
      data.members = [new ChatMember(SampleData.conversation.id, "alice", "t", null, false, null, new ChatMemberSettings("gpt-other", "low"))];
    });

    PointerEventsFixture.enter(member("Alice"));

    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim())
      .toBe(`Alice · Codex · Work · Other · Low · ${Resources.usedUpLabel}`));
    PointerEventsFixture.leave(member("Alice"));
  });

  it("names each member's effort as the provider's model list does", async () => {
    await parkPointerAsync();
    await create(t => {
      t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
        new ProviderModel("gpt-5", "gpt-5", "Fixture", ["high", "xhigh"], true, null, true, "high", { xhigh: "Extra high" })]));
      data.teammates.push(new Teammate("erin", "Erin", null, "a1", Harness.Provider, "gpt-5", "xhigh", "t", "t"));
      data.members.push(new ChatMember(SampleData.conversation.id, "erin", "t", null, false));
    });
    PointerEventsFixture.enter(member("Erin"));

    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Erin · Codex · Work · gpt-5 · Extra high"));
    PointerEventsFixture.leave(member("Erin"));
  });

  it.each([
    { cause: "the runtime asks for a resync", resync: (): void => context.emit(EventName.StateResyncRequested, null) },
    { cause: "the window reconnects", resync: (): void => {
      EngineResync.request(context);
      void ChatStoreService.resync(context);
    } }
  ])("asks the provider for its models again after $cause, while the providers are still being read, and names a member's effort as the new list does", async ({ resync }) => {
    let label = "Extra high";
    await parkPointerAsync();
    await create(t => {
      t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
        new ProviderModel("gpt-5", "gpt-5", "Fixture", ["high", "xhigh"], true, null, true, "high", { xhigh: label })]));
      data.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, "gpt-5", "xhigh", "t", "t")];
    });
    const tooltip = (): string | undefined => document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();
    PointerEventsFixture.enter(member("Alice"));
    await Wait.until(() => expect(tooltip()).toBe("Alice · Codex · Work · gpt-5 · Extra high"));
    const asked = context.count(MethodName.ProviderModelCatalog);
    label = "Deepest";
    const providers = new DeferredResponse();
    context.answer(MethodName.ProviderList, () => providers.promise);

    resync();

    await Wait.until(() => expect(tooltip()).toBe("Alice · Codex · Work · gpt-5 · Deepest"));
    expect(context.count(MethodName.ProviderModelCatalog)).toBeGreaterThan(asked);
    providers.resolve([SampleData.provider.toJson()]);
    await settle();
    PointerEventsFixture.leave(member("Alice"));
  });

  it("names a thread's model and effort only in its own teammate's avatar, as the composer's rows do, and the configuration's in the others, for a kind that follows its own configuration", async () => {
    await parkPointerAsync();
    const reply = (id: string, sequence: number, effort: string, teammateId: string, teammateName: string): Message => new Message(id, SampleData.conversation.id, sequence,
      MessageAuthor.Provider, "m1", MessageStatus.Completed, [], new Provenance("a1", new RequestedSettings("codex", null, null),
        new ObservedSettings("codex", "gpt-other", effort, null), "s1", false), SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammateId,
      teammateName);
    await create(t => {
      t.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, true, null, null, false, null, false, null, true, null,
        SampleData.abilities()).toJson()]);
      t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-config", "Config", "", ["high", "low"], true, null, true, "low"),
        new ProviderModel("gpt-other", "Other", "", ["high", "low"], false, null, true, "high")]));
      t.answer(MethodName.MessagePage, () => SampleData.page([reply("r1", 1, "high", "bob", "Bob")], false, false).toJson());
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

    expect(await tooltipOf(member("Bob"))).toBe(line("Bob", "Other", "High"));
    expect(await tooltipOf(member("Carol"))).toBe(line("Carol", Resources.providerDefaultModel, "Low"));

    context.emit(EventName.MessageCreated, reply("r2", 2, "low", "carol", "Carol").toJson());
    await fixture.whenStable();
    expect(await tooltipOf(member("Bob"))).toBe(line("Bob", "Other", "High"));
    expect(await tooltipOf(member("Carol"))).toBe(line("Carol", "Other", "Low"));
  });

  it("names the default model as the provider does", async () => {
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

    expect(await tooltipOf(member("Bob"))).toBe(`Bob · Codex · Work · Auto · ${Resources.modelDefaultEffort}`);
    expect(await tooltipOf(member("Alice"))).toBe("Alice · Codex · Work · gpt-5 · High");
    expect(await tooltipOf(member("Offline"))).toBe(
      `Offline · ${Resources.unavailableTeammateLabel} · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort} · ${Resources.unavailableTeammateLabel}`);
  });

  it("names each member's provider, so two providers of one kind read apart", async () => {
    await parkPointerAsync();
    const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
    await create(t => {
      t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]);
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
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["A", "O"]));

    expect(offered).toEqual([["1", false], ["1", true]]);
    expect(avatars().map(t => t.classList.contains("nol-avatar-unavailable"))).toEqual([false, true]);
  });

  it("greys a teammate on a disabled provider and says so after its name, on its member avatar, in its tooltip and in Add's menu", async () => {
    await create(onDisabledProvider);
    const carol = member("Carol (provider disabled)");
    await userEvent.hover(carol);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
    const tooltip = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();
    await userEvent.unhover(carol);

    expect(tooltip).toBe(`Carol · Codex · Off · ${Resources.providerDefaultModel} · ${Resources.modelDefaultEffort} · ${Resources.providerDisabledLabel}`);
    expect(avatars().map(t => [t.textContent?.trim(), t.classList.contains("nol-avatar-unavailable")])).toEqual([["A", false], ["C", true]]);
    expect(carol.contains(avatars()[1]!)).toBe(true);
    addButton().click();
    await settle();
    expect(menuItems().map(labelOf)).toEqual(["Bob", "Dave (provider disabled)", Resources.formatUnavailable("Offline"), Resources.showTeammatesTitle]);
    expect(["Bob", "Dave (provider disabled)"].map(t => menuItem(t)).map(t => [getComputedStyle(t).opacity, leadOf(t).classList.contains("nol-avatar-unavailable")]))
      .toEqual([["1", false], ["1", true]]);
  });

  it("marks a teammate's own disabled provider where the chat's mode fits no other account of its list, and not where it does", async () => {
    const shown = async (unfit: readonly string[]): Promise<readonly unknown[]> => {
      await create(t => {
        t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), off.toJson()]);
        data.teammates.push(new Teammate("carol", "Carol", null, "a2", Harness.Provider, null, null, "t", "t",
          null, null, null, [], true, [new TeammateFallback("a1")]));
        data.members.push(new ChatMember(SampleData.conversation.id, "carol", "t", null, false).withUnfitProviders(unfit));
      });
      const carol = Required.of(element().querySelector<HTMLElement>(".nol-teamrun-member[aria-label^='Carol']"));
      const name = carol.getAttribute("aria-label");
      await userEvent.hover(carol);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      const tooltip = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent ?? String.empty;
      await userEvent.unhover(carol);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
      ChatStoreService.release(context);
      fixture.destroy();
      TestBed.resetTestingModule();
      return [name, tooltip.includes(Resources.providerDisabledLabel), tooltip.includes(Resources.unavailableTeammateLabel)];
    };

    expect(await shown(["a1"])).toEqual(["Carol (provider disabled)", true, false]);
    expect(await shown([])).toEqual(["Carol", false, false]);
  });

  it("starts each of Add's rows with its teammate's avatar, with the initials and colours its member avatar shows once added", async () => {
    await create(() => data.teammates.push(data.reviewer));

    addButton().click();
    await settle();
    const rows = teammateRows();
    const offered = rows.map(t => [labelOf(t), leadOf(t).textContent?.trim(), leadOf(t).getAttribute("aria-hidden"), getComputedStyle(leadOf(t)).opacity]);
    const colours = rows.map(t => getComputedStyle(leadOf(t))).map(t => [t.backgroundColor, t.color]);
    menuItem("Code Reviewer").click();
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["A", "CR"]));
    const added = getComputedStyle(avatars()[1]!);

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
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["A", "B"]));
    member("Alice").click();
    await settle();
    const memberActions = menuItems().map(labelOf);
    menuItem(Resources.removeMemberLabel).click();
    await Wait.until(() => expect(avatars().map(t => t.textContent?.trim())).toEqual(["B"]));

    expect(offered).toEqual(["Bob", Resources.formatUnavailable("Offline"), Resources.showTeammatesTitle]);
    expect(memberActions).toEqual([Resources.chatSettingsLabel, Resources.resetSessionLabel, Resources.removeMemberLabel]);
    expect(data.members.map(t => t.teammateId)).toEqual(["bob"]);
  });

  it("opens the field for an issue from a member's menu once GitHub is signed in, and gives the focus back to the avatar on Escape", async () => {
    await create(t => {
      PullRequestBatches.serve(t)
        .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
        .answer(MethodName.TeammatePullRequestList, () => new TeammatePullRequestList([], [], []).toJson())
        .answer(MethodName.TeammateIssueList, () => new TeammateIssueList([]).toJson())
        .answerModule("git-github.readSignIn", () => HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson());
      t.changeDependency("git", true);
      t.changeDependency("git-github", true);
    });
    await Wait.until(() => expect(context.allParametersOf(MethodName.TeammateIssueList)).not.toEqual([]));
    member("Alice").focus();

    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(menuItems().map(labelOf)).toEqual([Resources.chatSettingsLabel, "Add issue…", Resources.resetSessionLabel, Resources.removeMemberLabel]));
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(document, "nol-teamrun-issue-add input")));
    expect(menuItems()).toEqual([]);
    await userEvent.keyboard("{Escape}");

    await Wait.until(() => expect([document.querySelector("nol-teamrun-issue-add"), document.activeElement]).toEqual([null, member("Alice")]));
  });

  it("has the teammate added from Add's menu answer a chat nobody answers yet", async () => {
    await create(t => {
      data.members = [];
      t.answer(MethodName.ChatList, u => ChatListParams.fromJson(u).projectId === "p1" ? [SampleData.conversation.withResponder(null).toJson()] : [])
        .answer(MethodName.ChatResponderSet, u => SampleData.conversation.withResponder(ChatResponderParams.fromJson(u).responder).toJson());
    });

    addButton().click();
    await settle();
    menuItem("Bob").click();

    await Wait.until(() => expect(store.answererOf("c1")?.id).toBe("bob"));
    expect([data.members.map(t => t.teammateId), context.count(MethodName.ChatResponderSet)]).toEqual([["bob"], 1]);
  });

  it("shows only its teammate and the folders button in an Organization chat, with no Add and no Remove, and counts no other provider's refusal", async () => {
    const cells = Object.fromEntries(Object.values(ProviderAbility).map(t => [t, (t === ProviderAbility.ExtraFolders ? AbilityCell.cannot("no flag for a chat")
      : AbilityCell.works(AbilitySource.Outside)).toJson()]));
    const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, ProviderAbilities.fromJson({ cells }));
    await create(t => {
      data.teammates = [new Teammate("alice", "Alice", null, "a2", Harness.Provider, null, null, "t", "t"), ...data.teammates.filter(u => u.id !== "alice")];
      t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(),
        new Provider("a2", "claude", "Home", "D:\\profiles\\home", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson()]);
      t.answer(MethodName.ChatList, () => [new Chat(SampleData.conversation.id, null, "Organization · Alice", "t", "t", false, null, new ChatResponder("alice"), false, "D:\\own", false,
        [], false, false, null, new OrganizationChat("my-organization", "alice")).toJson()]);
      t.answer(MethodName.OrganizationList, () => []);
      t.answer(MethodName.ProviderKindList, () => [codex.toJson(), SampleData.claude.toJson()]);
    });
    await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.organizationChat?.teammateId).toBe("alice"));
    await Wait.until(() => expect(store.kinds().some(t => !Object.isNull(t.reasonAgainst(ProviderAbility.ExtraFolders)))).toBe(true));
    await settle();

    expect(avatars().map(t => t.textContent?.trim())).toEqual(["A"]);
    expect(element().querySelector(".nol-teamrun-add-member")).toBeNull();
    expect(element().lastElementChild).toBe(folders.button());
    member("Alice").click();
    await settle();
    expect(menuItems().map(labelOf)).toEqual([Resources.chatSettingsLabel, Resources.resetSessionLabel]);
    member("Alice").click();
    await settle();
    expect((await folders.openAsync()).querySelector(".nol-teamrun-folder-refusal")).toBeNull();
  });

  it("resets a member's session from its own menu", async () => {
    await create();
    context.answer(MethodName.ChatSessionReset, () => SampleData.userMessage.toJson());

    member("Alice").click();
    await settle();
    menuItem(Resources.resetSessionLabel).click();

    await Wait.until(() => expect(SessionResets.sentOf(context)).toEqual([`${SampleData.conversation.id}/alice`]));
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

    it("leaves the effort and speed to a model that lacks the teammate's own, and keeps that on the next choices", async () => {
      await create(t => {
        ChatSettingsMenu.answerModelsOn(t);
        data.teammates = [new Teammate("alice", "Alice", "Review", "a1", Harness.Provider, "gpt-5", "high", "t", "t", "fast")];
      });

      for (const [label, held] of new Map([["GPT-5 mini", "gpt-5-mini default default"], ["Low", "gpt-5-mini low default"], ["GPT-5", "gpt-5 low -"]])) {
        await ChatSettingsMenu.openAsync("Alice", member, settle);
        await Wait.until(() => expect(ChatSettingsMenu.rows().map(labelOf)).toContain(label));
        menuItem(label).click();
        await Wait.until(() => expect([ChatSettingsMenu.sentOf(context).at(-1), ChatSettingsMenu.heldFor(store, "alice")])
          .toEqual([`${SampleData.conversation.id}/alice ${held}`, held]));
        await settle();
      }
    });

    it("shows the provider the chat uses for the teammate, keeps it on a choice, and gives it up with Use own", async () => {
      const home = new Provider("a3", "codex", "Home", "D:/home", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
      await create(t => {
        ChatSettingsMenu.answerModelsOn(t);
        t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), home.toJson()]);
        data.members = [new ChatMember(SampleData.conversation.id, "alice", "t", null, false, null, new ChatMemberSettings("gpt-5", "low", null, "a3"))];
      });
      await parkPointerAsync();
      PointerEventsFixture.enter(member("Alice"));
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Alice · Codex · Home · GPT-5 · Low in this chat, otherwise Codex · Work"));
      PointerEventsFixture.leave(member("Alice"));
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());

      await ChatSettingsMenu.openAsync("Alice", member, settle);
      await Wait.until(() => expect(ChatSettingsMenu.shownRowsOf(labelOf)).toContainEqual(new MenuRow("Low", "true")));
      menuItem("High").click();
      await Wait.until(() => expect(store.membersOf(SampleData.conversation.id)[0]?.settings).toEqual(new ChatMemberSettings("gpt-5", "high", null, "a3")));
      await settle();
      await ChatSettingsMenu.openAsync("Alice", member, settle);
      ChatSettingsMenu.useOwn().click();

      await Wait.until(() => expect(ChatSettingsMenu.heldFor(store, "alice")).toBe("own"));
      expect(store.teammateIn(SampleData.conversation.id, "alice")?.providerId).toBe(SampleData.provider.id);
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

  it("adds an extra folder chosen in the folder picker from the folder menu, marks a missing one, and removes one by its action in the same menu", async () => {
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
    FoldersMenu.action("gone (missing)", Resources.formatRemoveFolderLabel("gone")).click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(folders.count()).toBe("+1"));

    expect(empty).toEqual([Resources.addFolderLabel, null]);
    expect(tooltip).toBe(`${Resources.formatExtraFoldersLabel(2, 1)}: api, gone (missing)`);
    expect(offered).toEqual([FolderMenuEntry.main("repo", "D:\\repo"), show, ...extraRow("api", "/work/api"), FolderMenuEntry.folder("gone (missing)", "/work/gone"),
      FolderMenuEntry.action(Resources.formatRemoveFolderLabel("gone")), show, ...scratchRow(Resources.scratchEmptyShort), FolderMenuEntry.item(Resources.addFolderLabel)]);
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
    expect(menuItems().map(labelOf)).toEqual(["repo", Resources.scratchFolderTitle, Resources.addFolderLabel]);
    expect(menu.lastElementChild).toBe(refusal);
  });

  describe("with a main folder and extra folders", () => {
    it("lists the main folder, noted as such, then the extra folders, the scratch folder and Add a folder…, each folder with its path under its name and its actions at its end, with no lines or headings, and shows the project's folder first without an attached one", async () => {
      await create(t => folderChat.answerOn(t));
      const none = FolderMenuEntry.listIn(await folders.openAsync());
      await folders.closeAsync();
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await settle();
      const extrasOnly = FolderMenuEntry.listIn(await folders.openAsync());
      await folders.closeAsync();
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      const menu = await folders.openAsync();

      const end = [...scratchRow(Resources.scratchEmptyShort), FolderMenuEntry.item(Resources.addFolderLabel)];
      expect(none).toEqual([FolderMenuEntry.main("repo", "D:\\repo"), show, ...end]);
      expect(extrasOnly).toEqual([FolderMenuEntry.main("repo", "D:\\repo"), show, ...extraRow("api", "/work/api"), ...end]);
      expect(FolderMenuEntry.listIn(menu)).toEqual([FolderMenuEntry.main("CONTEXT", "/work/CONTEXT"), ...changing, ...extraRow("api", "/work/api"), ...end]);
      expect(menu.querySelectorAll("nol-menu-separator, nol-menu-group").length).toBe(0);
    });

    it("shortens the home folder in each path to ~, and leaves the paths outside it whole", async () => {
      await create(t => {
        folderChat.answerOn(t);
        t.answer(MethodName.DataFolderRead, () => new DataFolder("/home/ada/.noldova", "/home/ada/.noldova/teamrun.sqlite", "/home/ada").toJson());
      });
      await store.addFolder(SampleData.conversation.id, "/home/adam/tides");
      await store.attachFolder(SampleData.conversation.id, "/home/ada/work/site");
      await settle();
      const menu = await folders.openAsync();
      await Wait.until(() => expect(FolderMenuEntry.listIn(menu)[0]).toEqual(FolderMenuEntry.main("site", "~/work/site")));

      expect(FolderMenuEntry.listIn(menu)).toContainEqual(FolderMenuEntry.folder("tides", "/home/adam/tides"));
      expect(context.count(MethodName.DataFolderRead)).toBe(1);
    });

    it("shows a folder in its place from its row and from its action, saying when that fails, and closes the menu", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();
      for (const open of [() => FoldersMenu.item("site"), () => FoldersMenu.action("site", showLabel), () => FoldersMenu.item("api"), () => FoldersMenu.action("api", showLabel)]) {
        await folders.openAsync();
        open().click();
        await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      }
      const shown = [...context.shownInFolder];
      context.showInFolderFailure = "Not shown";
      const failed = vi.spyOn(store, "reportFailure");
      await folders.openAsync();
      FoldersMenu.action("api", showLabel).click();

      await Wait.until(() => expect(failed).toHaveBeenCalledWith(ChatAction.ShowInFolder, "/work/api", Resources.formatShowInFolderFailed("api"), SampleData.conversation.id));
      expect(shown).toEqual(["/work/site", "/work/site", "/work/api", "/work/api"]);
    });

    it("removes the extra folder whose action is pressed after asking, closing the menu, names it in the action's label and tooltip, describes each action by its folder's row, and leaves a main folder of the same name", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/home/ada/context");
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      await folders.openAsync();
      const remove = FoldersMenu.removeOf("context");
      const named = [remove.getAttribute("aria-label"), Required.of(getDebugNode(remove)).injector.get(TooltipDirective).text()];
      const described = [Resources.replaceFolderLabel, Resources.detachFolderLabel, showLabel].map(t => FoldersMenu.describedNames(FoldersMenu.action("CONTEXT", t)));
      const others = [remove, FoldersMenu.action("context", showLabel), FoldersMenu.action(Resources.scratchFolderTitle, showLabel)].map(t => FoldersMenu.describedNames(t));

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
      expect([described, others]).toEqual([[["CONTEXT"], ["CONTEXT"], ["CONTEXT"]], [["context"], ["context"], [Resources.scratchFolderTitle]]]);
      expect([folders.requested(MethodName.ChatFolderRemove), store.conversation(SampleData.conversation.id)?.attachedFolder, context.count(MethodName.ChatFolderDetach)])
        .toEqual([["/home/ada/context"], "/work/CONTEXT", 0]);
    });

    it("replaces the main folder after asking, and detaches it, from the menu by the pointer", async () => {
      await create(t => folderChat.answerOn(t));
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();
      context.chosenFolder = "/work/other";

      await folders.openAsync();
      FoldersMenu.action("site", Resources.replaceFolderLabel).click();
      await settle();
      const asked = document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim();
      document.querySelector<HTMLButtonElement>("nol-teamrun-confirm-dialog .nol-teamrun-confirm")?.click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe("/work/other"));
      await folders.openAsync();
      FoldersMenu.action("other", Resources.detachFolderLabel).click();
      const detaching = await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(false);
      const cancelled = context.count(MethodName.ChatFolderDetach);
      await folders.openAsync();
      FoldersMenu.action("other", Resources.detachFolderLabel).click();
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBeNull());

      expect(asked).toBe(Resources.formatReplaceFolderText("/work/site", "/work/other"));
      expect([detaching.text.includes(Resources.formatDetachFolderText("/work/other")), cancelled]).toEqual([true, 0]);
      expect(folders.requested(MethodName.ChatFolderAttach)).toEqual(["/work/site", "/work/other"]);
    });

    it("gives the focus back to the folder button once a question from the menu is answered", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();

      for (const [name, label] of [["site", Resources.detachFolderLabel], ["api", Resources.formatRemoveFolderLabel("api")]] as const)
        for (const isConfirmed of [false, true]) {
          await folders.openAsync();
          FoldersMenu.action(name, label).click();
          await ConfirmDialogPart.openedAsync();
          await ConfirmDialogPart.answerAsync(isConfirmed);
          await Wait.until(() => expect(document.activeElement).toBe(folders.button()));
        }

      const left = store.conversation(SampleData.conversation.id);
      expect([left?.attachedFolder, left?.extraFolders]).toEqual([null, []]);
    });

    it("moves through every row and its actions by Down, to a row's actions by Right and back by Left, and runs each by the keys", async () => {
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, "/work/api");
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      await settle();

      await folders.openByKeysAsync();
      const order = [FoldersMenu.focusedLabel()];
      for (let step = 0; step < 10; step++) {
        await userEvent.keyboard("{ArrowDown}");
        order.push(FoldersMenu.focusedLabel());
      }
      await userEvent.keyboard("{Home}{ArrowRight}");
      const sideways = [FoldersMenu.focusedLabel()];
      await userEvent.keyboard("{ArrowLeft}");
      sideways.push(FoldersMenu.focusedLabel());
      context.chosenFolder = "/work/other";
      await userEvent.keyboard("{ArrowRight}{Enter}");
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe("/work/other"));
      await folders.openByKeysAsync();
      await userEvent.keyboard("{ArrowRight}{ArrowRight}{Enter}");
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBeNull());
      context.chosenFolder = "/work/new";
      await folders.openByKeysAsync();
      await userEvent.keyboard("{End}{Enter}");
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual(["/work/api", "/work/new"]));
      await folders.openByKeysAsync();
      await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowRight}");
      const removing = FoldersMenu.focusedLabel();
      await userEvent.keyboard("{Enter}");
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.extraFolders).toEqual(["/work/new"]));

      expect(order).toEqual(["site", Resources.replaceFolderLabel, Resources.detachFolderLabel, showLabel, "api", Resources.formatRemoveFolderLabel("api"), showLabel,
        Resources.scratchFolderTitle, Resources.scratchShowContentsLabel, showLabel, Resources.addFolderLabel]);
      expect([sideways, removing]).toEqual([[Resources.replaceFolderLabel, "site"], Resources.formatRemoveFolderLabel("api")]);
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

    it.each([
      { chat: "with an attached folder", record: chatOf(null, attached).withAttachedFolder(attached, SampleData.timestamp), name: "site", path: attached, actions: changing },
      { chat: "in a project", record: chatOf(SampleData.project.id, null), name: "repo", path: "D:\\repo", actions: [show] },
      { chat: "in TeamRun's own folder", record: chatOf(null, own), name: Resources.ownFolderLabel, path: own, actions: [show, ...attach] }
    ].flatMap(t => [0, 1, 2].map(count => ({ ...t, count }))))("shows the main folder of a chat $chat first, and counts only its $count extra folders", async ({ record, name, path, actions, count }) => {
      await create(t => listed(t, record.withExtraFolders(extras.slice(0, count), SampleData.timestamp)));
      const menu = await folders.openAsync();

      expect(FolderMenuEntry.mainIn(menu)).toEqual([FolderMenuEntry.main(name, path), ...actions]);
      expect([menu.querySelectorAll(".nol-teamrun-extra-folder").length, folders.count()]).toEqual([count, count === 0 ? null : `+${count}`]);
    });

    it("attaches a folder in place of TeamRun's own folder from the row above Add a folder…", async () => {
      await create(t => listed(t, chatOf(null, own)).answer(MethodName.ChatFolderAttach,
        () => chatOf(null, attached).withAttachedFolder(attached, SampleData.timestamp).toJson()));
      context.chosenFolder = attached;
      await folders.openAsync();
      const last = menuItems().slice(-2).map(t => labelOf(t));
      menuItem(Resources.attachFolderLabel).click();
      await Wait.until(() => expect(store.conversation(SampleData.conversation.id)?.attachedFolder).toBe(attached));

      expect([last, folders.requested(MethodName.ChatFolderAttach)]).toEqual([[Resources.attachFolderLabel, Resources.addFolderLabel], [attached]]);
    });

    const organizationChats = [
      { chat: "a teammate's organization chat", record: new Chat("c1", null, "First", "t", "t", false, null, null, false, own, false, [], false, false, null, new OrganizationChat("my-organization", "bob"))
        .withOwnFolder(own) },
      { chat: "a chat placed in the organization", record: chatOf(null, own).withPlace(new ChatPlace("my-organization", OrganizationParent.department("d1")), SampleData.timestamp) }
    ];
    const organization = SampleData.organizationOf([], []);
    const withFolder = (folder: string | null): Organization => new Organization(organization.id, organization.name, folder, 0, "t", "t", [], [], []);
    const mainSection = (): FolderMenuEntry[] => FolderMenuEntry.mainIn(PartReads.one(document.body, "nol-menu"));

    it.each(organizationChats)("shows the organization's folder for $chat, and TeamRun's own once the organization has none", async ({ record }) => {
      await create(t => listed(t, record).answer(MethodName.OrganizationList, () => [withFolder(shared).toJson()]));
      const catalog = OrganizationCatalog.of(context);
      await Wait.until(() => expect(catalog.organizations().map(t => t.folder)).toEqual([shared]));
      const first = FolderMenuEntry.mainIn(await folders.openAsync());
      await folders.closeAsync();
      context.emit(EventName.OrganizationChanged, withFolder(null).toJson());
      await Wait.until(() => expect(catalog.organizations().map(t => t.folder)).toEqual([null]));
      await settle();

      expect(first).toEqual([FolderMenuEntry.main("company", shared), show, ...attach]);
      expect(FolderMenuEntry.listIn(await folders.openAsync())[0]).toEqual(FolderMenuEntry.main(Resources.ownFolderLabel, own));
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
        const checks = context.count(MethodName.ChatRead);
        context.answer(MethodName.ChatList, () => []).answer(MethodName.ChatRead, () => chat.toJson());
        context.emit(EventName.StateInvalidated, null);
        await Wait.until(() => expect(context.count(MethodName.ChatRead)).toBeGreaterThan(checks));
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
        const reads = context.count(MethodName.ChatListPart);
        FoldersMenu.action("site", Resources.detachFolderLabel).click();
        await ConfirmDialogPart.openedAsync();
        await ConfirmDialogPart.answerAsync(true);
        await Wait.until(() => expect(store.conversation(record.id)?.attachedFolder).toBeNull());
        const extraReads = context.count(MethodName.ChatListPart) - reads;
        await run(record.withFolder(shared));
        await settle();
        await folders.openAsync();
        const after = mainSection();
        context.emit(EventName.OrganizationChanged, withFolder(null).toJson());
        await Wait.until(() => expect(mainSection()).not.toEqual(after));

        expect([before, after, mainSection()]).toEqual([
          [FolderMenuEntry.main("site", attached), ...changing],
          [FolderMenuEntry.main("company", shared), show, ...attach],
          [FolderMenuEntry.main(Resources.ownFolderLabel, own), show, ...attach]]);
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

      expect(mainSection()).toEqual([FolderMenuEntry.main("site", attached), ...changing]);
    });

    it.each(organizationChats)("names no folder for $chat until the organizations are read, then the organization's in the open menu", async ({ record }) => {
      const read = new DeferredResponse();
      await create(t => listed(t, record).answer(MethodName.OrganizationList, () => read.promise));
      await folders.openAsync();
      const pending = mainSection();
      read.resolve([withFolder(shared).toJson()]);
      await Wait.until(() => expect(mainSection().length).toBe(3));

      expect(pending).toEqual(attach);
      expect(mainSection()).toEqual([FolderMenuEntry.main("company", shared), show, ...attach]);
    });

    it.each(organizationChats)("shows why the organizations can't be read for $chat, and the folder once they are, in the open menu", async ({ record }) => {
      await create(t => listed(t, record).fail(MethodName.OrganizationList, "The organizations can't be read."));
      const catalog = OrganizationCatalog.of(context);
      await Wait.until(() => expect(catalog.loadError()).not.toBeNull());
      const menu = await folders.openAsync();
      const failed = [menu.querySelector(".nol-teamrun-folder-refusal")?.textContent?.trim(), document.querySelector(".nol-teamrun-main-folder"),
        labelOf(menuItem(Resources.attachFolderLabel))];
      context.answer(MethodName.OrganizationList, () => [withFolder(shared).toJson()]);
      await catalog.reload();
      await Wait.until(() => expect(menu.querySelector(".nol-teamrun-folder-refusal")).toBeNull());

      expect(failed).toEqual(["The organizations can't be read.", null, Resources.attachFolderLabel]);
      expect(mainSection()).toEqual([FolderMenuEntry.main("company", shared), show, ...attach]);
    });

    it("lists no main folder for a chat whose folder has no known owner", async () => {
      const chat = SampleData.conversation;
      await create(t => listed(t, new Chat(chat.id, null, "First", SampleData.timestamp, SampleData.timestamp, false, null, null, false, shared)));

      await folders.openAsync();
      expect(mainSection()).toEqual([]);
    });

    it("lists no main folder for a chat in a project the window hasn't listed", async () => {
      await create(t => listed(t, chatOf(null, own)).answer(MethodName.ChatRename, () => chatOf("unlisted", null).toJson()));
      await store.renameConversation(SampleData.conversation.id, "First");
      await folders.openAsync();

      expect([store.conversation(SampleData.conversation.id)?.projectId, mainSection()]).toEqual(["unlisted", []]);
    });

    it("lists only the scratch folder and Add a folder… for a chat the window doesn't have", async () => {
      await create();
      fixture.componentRef.setInput("conversationId", "gone");
      await settle();
      const menu = await folders.openAsync();

      expect([mainSection(), menu.querySelectorAll(".nol-teamrun-folder").length, menuItems().map(t => labelOf(t))])
        .toEqual([[], 1, [Resources.scratchFolderTitle, Resources.addFolderLabel]]);
    });

    it("marks a project's missing folder and doesn't offer to show it", async () => {
      await create(t => listed(t, chatOf(SampleData.project.id, null)).answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project, true)]));
      await Wait.until(() => expect(store.isFolderMissing(SampleData.project.id)).toBe(true));

      expect(FolderMenuEntry.listIn(await folders.openAsync())[0]).toEqual(FolderMenuEntry.main("repo (missing)", "D:\\repo"));
      expect([FoldersMenu.item("repo (missing)"), FoldersMenu.action("repo (missing)", showLabel)].map(t => FoldersMenu.isDisabled(t))).toEqual([true, true]);
    });
  });

  describe("with the chat's scratch folder", () => {
    const chat = (): ScratchChat => {
      const scratch = new ScratchChat();
      scratch.items = [ScratchChat.folder("builds"), ScratchChat.file("notes.md", 1024)];
      scratch.folderSizes = new Map([["builds", 1023 * 1024]]);
      return scratch;
    };
    const line = (): string | undefined => PartReads.text(document, ".nol-teamrun-scratch-folder .nol-menu-item-description");

    it("counts the folder while its menu is open, then says its size, with its path in the tooltip, and stops the count when the menu closes", async () => {
      const scratch = chat();
      const counting = new HeldCall();
      scratch.holdAsync = () => counting.promise;
      await create(t => scratch.answerOn(t));

      folders.button().click();
      await Wait.until(() => expect(line()).toBe("Counting 2 items…"));
      counting.release();
      await Wait.until(() => expect(line()).toBe("1 MB in 2 items"));
      const path = Required.of(getDebugNode(FoldersMenu.item(Resources.scratchFolderTitle))).injector.get(TooltipDirective).text();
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
      FoldersMenu.action(Resources.scratchFolderTitle, showLabel).click();
      await Wait.until(() => expect(context.shownInFolder).toEqual([ScratchChat.path]));
      context.showInFolderFailure = "Not shown";
      const failed = vi.spyOn(store, "reportFailure");
      await folders.openAsync();
      FoldersMenu.action(Resources.scratchFolderTitle, showLabel).click();
      await Wait.until(() => expect(failed).toHaveBeenCalledWith(ChatAction.ShowInFolder, ScratchChat.path,
        Resources.formatShowInFolderFailed(Resources.scratchFolderTitle), SampleData.conversation.id));

      const rows: number[] = [];
      for (const open of [() => FoldersMenu.item(Resources.scratchFolderTitle), () => FoldersMenu.action(Resources.scratchFolderTitle, Resources.scratchShowContentsLabel)]) {
        await folders.openAsync();
        open().click();
        await ScratchDialogPart.countedAsync();
        rows.push(ScratchDialogPart.rows().length);
        ScratchDialogPart.button("cancel").click();
        await Wait.until(() => expect(ScratchDialogPart.isOpen).toBe(false));
      }

      expect(rows).toEqual([2, 2]);
    });

    it("says why the folder can't be read and doesn't offer to show it", async () => {
      await create(t => t.fail(MethodName.ChatScratchRead, "The chat is gone."));
      await folders.openAsync();

      expect(line()).toBe("The chat is gone.");
      expect([Resources.scratchShowContentsLabel, showLabel].map(t => FoldersMenu.isDisabled(FoldersMenu.action(Resources.scratchFolderTitle, t)))).toEqual([false, true]);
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

    it("is as high in an Organization chat, without Add, as in any other", async () => {
      await create();
      const height = element().getBoundingClientRect().height;
      context.answer(MethodName.ChatList, () => [new Chat(SampleData.conversation.id, null, "Organization · Alice", "t", "t", false, null, null, false, null, false,
        [], false, false, null, new OrganizationChat("my-organization", "alice")).toJson()]);
      context.emit(EventName.StateResyncRequested, null);
      await Wait.until(() => expect(element().querySelector(".nol-teamrun-add-member")).toBeNull());
      await settle();

      expect(element().getBoundingClientRect().height).toBe(height);
      expect(height).toBeGreaterThan(folders.button().getBoundingClientRect().height);
    });

    it("dims a missing main or extra folder's row as a disabled one and doesn't offer to show it, and keeps its other actions enabled in the colour of a present folder's", async () => {
      await create(t => folderChat.answerOn(t, ["/work/gone"]));
      for (const folder of ["/work/api", "/work/gone"])
        await store.addFolder(SampleData.conversation.id, folder);
      await store.attachFolder(SampleData.conversation.id, "/work/site");
      context.emit(EventName.AttachedFolderChanged, new AttachedFolderState("/work/site", true).toJson());
      await Wait.until(() => expect(folders.button().classList.contains("nol-teamrun-folders-missing")).toBe(true));
      await Wait.until(() => expect(store.isAttachedFolderMissing(Required.of(store.conversation(SampleData.conversation.id)))).toBe(true));
      await folders.openAsync();
      const enabled = [FoldersMenu.action("site (missing)", Resources.replaceFolderLabel), FoldersMenu.action("site (missing)", Resources.detachFolderLabel),
        FoldersMenu.action("gone (missing)", Resources.formatRemoveFolderLabel("gone"))];
      const disabled = ["site (missing)", "gone (missing)"].flatMap(t => [FoldersMenu.item(t), FoldersMenu.action(t, showLabel)]);
      const colour = getComputedStyle(FoldersMenu.removeOf("api")).color;

      expect([enabled, disabled].map(t => t.map(u => FoldersMenu.isDisabled(u)))).toEqual([[false, false, false], [true, true, true, true]]);
      expect(enabled.map(t => getComputedStyle(t).color)).toEqual([colour, colour, colour]);
      expect(["site (missing)", "gone (missing)", "api"].map(t => Number(getComputedStyle(PartReads.one(FoldersMenu.item(t), ".nol-menu-item-body")).opacity) < 1))
        .toEqual([true, true, false]);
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
      const [alice, carol] = avatars().map(box);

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
      await store.detachFolder(SampleData.conversation.id, long);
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

    it("opens the menu with its end at the folder button's, sets each folder's path on one muted line under its name, the folders' icons and names over Add's, the icons and the actions of the rows in columns on their names' lines, and cuts a long name and path before them with an ellipsis", async () => {
      const longName = `${"a-very-long-folder-name-".repeat(12)}end`;
      await create(t => folderChat.answerOn(t));
      await store.addFolder(SampleData.conversation.id, `/home/ada/${longName}`);
      await store.attachFolder(SampleData.conversation.id, "/work/CONTEXT");
      await settle();
      const menu = await folders.openAsync();
      const part = (name: string, selector: string): HTMLElement => PartReads.one(FoldersMenu.item(name), selector);
      const names = ["CONTEXT", longName, Resources.scratchFolderTitle];
      const add = menuItem(Resources.addFolderLabel);
      const longLabel = part(longName, ".nol-menu-item-label");
      const longPath = part(longName, ".nol-menu-item-description");
      const first = box(FoldersMenu.removeOf(longName));
      const face = AppearanceFixture.measureLook("icon-button");
      const end = AppearanceFixture.measureLook("menu-item-inset") + AppearanceFixture.measureLook("menu-item-padding");
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

      for (const name of names) {
        const label = box(part(name, ".nol-menu-item-label"));
        const shown = box(FoldersMenu.action(name, showLabel));
        AppearanceFixture.expectPixels(label.left, box(PartReads.one(add, ".nol-menu-item-label")).left);
        AppearanceFixture.expectPixels(box(part(name, ".nol-menu-item-description")).left, label.left);
        expect(getComputedStyle(part(name, ".nol-menu-item-description")).fontFamily).toBe(getComputedStyle(part(name, ".nol-menu-item-label")).fontFamily);
        AppearanceFixture.expectPixels(box(part(name, ".nol-menu-item-icon")).left, box(PartReads.one(add, ".nol-menu-item-icon")).left);
        AppearanceFixture.expectPixels(FoldersMenu.centreOf(shown), FoldersMenu.centreOf(label));
        AppearanceFixture.expectPixels(FoldersMenu.centreOf(box(part(name, ".nol-menu-item-icon"))), FoldersMenu.centreOf(label));
        AppearanceFixture.expectPixels(shown.right - (shown.width - face) / 2, box(add).right - end);
        AppearanceFixture.expectPixels(box(FoldersMenu.row(name)).height, box(FoldersMenu.row("CONTEXT")).height);
      }
      AppearanceFixture.expectPixels(first.left, box(FoldersMenu.action("CONTEXT", Resources.detachFolderLabel)).left);
      expect([longLabel, longPath].map(t => [t.scrollWidth > t.clientWidth, getComputedStyle(t).textOverflow, box(t).right <= first.left + (first.width - face) / 2 + 0.5]))
        .toEqual([[true, "ellipsis", true], [true, "ellipsis", true]]);
      if (forcedColors === "none")
        expect(getComputedStyle(longPath).color).toBe(TokenColor.read("--nol-text-muted", menu));
      expect(window.innerWidth).toBeGreaterThan(32 * rem);
      AppearanceFixture.expectPixels(box(menu).right, box(folders.button()).right);
      expect(box(menu).width).toBeLessThanOrEqual(32 * rem + 0.5);
      await userEvent.hover(longPath);
      try {
        await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(`/home/ada/${longName}`));
      }
      finally {
        await userEvent.unhover(longPath);
      }
    });

    it("shows the scratch folder's path, and a folder's full path only where its row cuts it, in a tooltip beside the menu on the row's line", async () => {
      const longName = `${"a-very-long-folder-name-".repeat(12)}end`;
      await create(t => {
        folderChat.answerOn(t);
        t.answer(MethodName.DataFolderRead, () => new DataFolder("/home/ada/.noldova", "/home/ada/.noldova/teamrun.sqlite", "/home/ada").toJson());
      });
      await store.addFolder(SampleData.conversation.id, "/home/ada/work/api");
      await store.addFolder(SampleData.conversation.id, `/home/ada/${longName}/site`);
      await store.attachFolder(SampleData.conversation.id, `/home/ada/${longName}/main`);
      await settle();
      const opened = await folders.openAsync();
      await Wait.until(() => expect(FolderMenuEntry.listIn(opened)[0]).toEqual(FolderMenuEntry.main("main", `~/${longName}/main`)));
      const menu = box(opened);
      const tooltipOf = (name: string): TooltipDirective => Required.of(getDebugNode(FoldersMenu.item(name))).injector.get(TooltipDirective);
      const shown = (): HTMLElement | null => document.body.querySelector<HTMLElement>(".cdk-overlay-container nol-tooltip");
      await Wait.until(() => expect(tooltipOf("main").isDisabled()).toBe(false));

      tooltipOf("api").show();
      await settle();
      expect([shown(), tooltipOf("api").text()]).toEqual([null, ""]);
      const paths = new Map([["main", `/home/ada/${longName}/main`], ["site", `/home/ada/${longName}/site`]]);
      for (const name of ["main", "site", Resources.scratchFolderTitle]) {
        tooltipOf(name).show();
        await settle();
        const tooltip = box(Required.of(shown()));
        const line = box(FoldersMenu.row(name));
        expect(shown()?.textContent?.trim()).toBe(paths.get(name) ?? tooltipOf(name).text());
        expect(tooltip.right <= menu.left + 0.5 || tooltip.left >= menu.right - 0.5).toBe(true);
        expect(FoldersMenu.centreOf(tooltip)).toBeGreaterThan(line.top);
        expect(FoldersMenu.centreOf(tooltip)).toBeLessThan(line.bottom);
        tooltipOf(name).hide();
        await settle();
      }
    });

    it("sets its avatars and Add half a rem apart, a rem inside its start, Add half a rem inside its top and bottom, all centred, with no rule under them", async () => {
      await create(() => data.members.push(new ChatMember(SampleData.conversation.id, "bob", "t", null, false), new ChatMember(SampleData.conversation.id, "offline", "t", null, false)));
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
      it(`keeps each avatar in Add's menu inside its row, at least the kit's row gap from the next one, in ${mode} mode`, async () => {
        AppearanceFixture.apply(theme, mode);
        await create(() => data.teammates.push(data.reviewer));
        const gap = AppearanceFixture.measureLook("row-gap");

        addButton().click();
        await settle();
        const rows = teammateRows();
        const avatars = rows.map(t => leadOf(t).getBoundingClientRect());

        expect(rows.map(labelOf)).toEqual(["Bob", "Code Reviewer", Resources.formatUnavailable("Offline")]);
        for (const [index, row] of rows.entries()) {
          const box = row.getBoundingClientRect();
          expect(avatars[index]!.top - box.top).toBeGreaterThanOrEqual(gap / 2 - 1 / 32);
          expect(box.bottom - avatars[index]!.bottom).toBeGreaterThanOrEqual(gap / 2 - 1 / 32);
        }
        for (const [index, avatar] of avatars.slice(1).entries())
          expect(avatar.top - avatars[index]!.bottom).toBeGreaterThanOrEqual(gap - 1 / 32);
      });
  });

  describe("under forced colours and at 200% zoom", () => {
    const withMembers = async (): Promise<void> => {
      await create(onDisabledProvider);
      await Wait.until(() => expect(avatars().length).toBeGreaterThan(1));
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

    it("keeps the folder button and its menu, with each folder's name, path and actions, visible under forced colours", async () => {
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
