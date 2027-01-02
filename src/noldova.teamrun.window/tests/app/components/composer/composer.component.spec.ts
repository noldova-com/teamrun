/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FocusMonitor } from "@angular/cdk/a11y";
import { afterNextRender } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { FileSaveOutcome, RuntimeRequestException, type StatusBarItem, WindowPartTokens } from "@noldova/desktop.window";
import {
  AbilityCell,
  AttachmentInput,
  AttachmentReadParams,
  AuthStatus,
  ChatMemberModeParams,
  ChatMemberParams,
  ChatMemberSettings,
  ChatPlanFirstParams,
  Chat,
  ChatIdParams,
  ChatInheritance,
  ChatListParams,
  ChatMember,
  ChatResponder,
  ChatResponderParams,
  ChatRewindResult,
  ContextUsage,
  DetailKind,
  Draft,
  DraftSaveParams,
  DraftState,
  ErrorCode,
  DiscoveredProfile,
  EventName,
  Harness,
  LimitPool,
  Message,
  MessageAttachment,
  MessageAuthor,
  MessageDelivery,
  MessageSendOutcome,
  MessageSendParams,
  MessageSendResult,
  MessageStatus,
  MethodName,
  ModelListSource,
  NotPutBackList,
  ObservedSettings,
  OrganizationChat,
  PanelAnsweredParams,
  PanelName,
  PanelOutcome,
  PanelRequestedPayload,
  type PersonFlag,
  PersonFlagIdParams,
  PlanUsage,
  PlanUsageParams,
  PlanWindow,
  PlanWindowName,
  Provenance,
  Provider,
  ProviderAbility,
  ProviderIdParams,
  ProviderKind,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderListModelsParams,
  ProviderMode,
  ProviderModel,
  ProviderProfile,
  ProviderProfileDiscovery,
  ProviderSpeed,
  ProviderTool,
  ReplyUsage,
  RequestedSettings,
  Resources as ProtocolResources,
  Teammate,
  TeammateFallback,
  TeammateMention,
  TeammateUpdateParams,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessagesPayload
} from "@noldova/teamrun.protocol";
import { ClipboardWriter, DefaultTheme, DialogService, MentionValue, ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, ClipboardWriterFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import type { MockInstance } from "vitest";
import { page, userEvent } from "vitest/browser";

import { ComposerComponent } from "../../../../src/app/components/composer/composer.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { EditOutcome } from "../../../../src/app/enums/edit-outcome";
import { ImageOpenMode } from "../../../../src/app/enums/image-open-mode";
import { SendHold } from "../../../../src/app/enums/send-hold";
import { SendKey } from "../../../../src/app/enums/send-key";
import { CatalogReads } from "../../../../src/app/models/catalog-reads";
import { ComposerAttachment } from "../../../../src/app/models/composer-attachment";
import { ComposerBar } from "../../../../src/app/models/composer-bar";
import { KeyringWait } from "../../../../src/app/models/keyring-wait";
import { TeammateModelSettings } from "../../../../src/app/models/teammate-model-settings";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { CommandTargetsService } from "../../../../src/app/services/command-targets.service";
import { ComposerDraftService } from "../../../../src/app/services/composer-draft.service";
import { EngineResync } from "../../../../src/app/services/engine-resync";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { PanelRequests } from "../../../../src/app/services/panel-requests";
import { PlanUsageStatus } from "../../../../src/app/services/plan-usage-status";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { UsageFormatterService } from "../../../../src/app/services/usage-formatter.service";
import { PersonFlagStoreService } from "../../../../src/app/services/person-flag-store.service";
import { Resources } from "../../../../src/resources";
import { RewindDialogComponent } from "../../../../src/app/components/rewind-dialog/rewind-dialog.component";
import { TeammateAvatarComponent } from "../../../../src/app/components/teammate-avatar/teammate-avatar.component";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { CodedError } from "../../../fixtures/coded-error.fixture";
import { ColorCount } from "../../../fixtures/color-count.fixture";
import { ConfirmCase } from "../../../fixtures/confirm-case.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { DeliveryKeyCase } from "../../../fixtures/delivery-key-case.fixture";
import { DraftBox } from "../../../fixtures/draft-box.fixture";
import { DraftCase } from "../../../fixtures/draft-case.fixture";
import { DraftMixer } from "../../../fixtures/draft-mixer.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { FakeTerminalLauncher } from "../../../fixtures/fake-terminal-launcher.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FlagAnswerDraftCase } from "../../../fixtures/flag-answer-draft-case.fixture";
import { FoldCase } from "../../../fixtures/fold-case.fixture";
import { GeometryCase } from "../../../fixtures/geometry-case.fixture";
import { HeldAnswer } from "../../../fixtures/held-answer.fixture";
import { HeldResponderCase } from "../../../fixtures/held-responder-case.fixture";
import { HintCase } from "../../../fixtures/hint-case.fixture";
import { PaintedSelection } from "../../../fixtures/painted-selection.fixture";
import { PartReadError } from "../../../fixtures/part-read-error.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PermissionsCase } from "../../../fixtures/permissions-case.fixture";
import { Pixel } from "../../../fixtures/pixel.fixture";
import { PixelSpan } from "../../../fixtures/pixel-span.fixture";
import { PlanModeCase } from "../../../fixtures/plan-mode-case.fixture";
import { QuoteWayCase } from "../../../fixtures/quote-way-case.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { ResizeStep } from "../../../fixtures/resize-step.fixture";
import { ResyncCase } from "../../../fixtures/resync-case.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { SampleNotices } from "../../../fixtures/sample-notices.fixture";
import { SuggestedAnswerDraftCase } from "../../../fixtures/suggested-answer-draft-case.fixture";
import { SuggestedAnswerReachCase } from "../../../fixtures/suggested-answer-reach-case.fixture";
import { SelectionLooks } from "../../../fixtures/selection-looks.fixture";
import { SendKeyCase } from "../../../fixtures/send-key-case.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";
import { StoredDrafts } from "../../../fixtures/stored-drafts.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { ThemeLook } from "../../../fixtures/theme-look.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WidthBand } from "../../../fixtures/width-band.fixture";

describe("ComposerComponent", () => {
  let context: FakeWindowPartContext;
  let people: TeammateFixture;
  let fixture: ComponentFixture<ComposerComponent>;
  const attachmentOf = (found: unknown): ComposerAttachment => {
    if (!(found instanceof ComposerAttachment))
      throw new PartReadError("A dispose ran on something other than an attachment.");
    return found;
  };
  const providerOf =(kind: string, id: string = `${kind}-1`): Provider =>
    new Provider(id, kind, "Work", `D:\\profiles\\${kind}`, AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);

  const createContext = (): FakeWindowPartContext => SampleData.createContext().answer(MethodName.MessagePage, () =>
    SampleData.page([SampleData.userMessage, SampleData.withStatus(SampleData.reply, MessageStatus.Completed)], false, false).toJson());
  const configure = (): void => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: ComposerDraftService.interval, useValue: 60 * 60 * 1000 }] });
  };
  const prepare = async (terminals?: FakeTerminalLauncher): Promise<ChatStoreService> => {
    configure();
    const store = ChatStoreService.of(context, terminals);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    return store;
  };
  const render = async (conversationId: string = "c1"): Promise<void> => {
    fixture = TestBed.createComponent(ComposerComponent);
    fixture.componentRef.setInput("conversationId", conversationId);
    await fixture.whenStable();
  };
  const answering = (model: string | null, effort: string | null = null, providerId: string = "a1", speed: string | null = null, mode: string | null = null): void => {
    people.teammates = [new Teammate("alice", "Alice", null, providerId, Harness.Provider, model, effort, "t", "t", speed, mode)];
  };
  const answeringInChat = (settings: ChatMemberSettings): void => {
    people.members = [new ChatMember("c1", "alice", "t", null, false, null, settings)];
  };
  const listAnsweredBy = (first: string, second: string): void => {
    const chats = [SampleData.conversation.withResponder(new ChatResponder(first)),
      new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp, false, null, new ChatResponder(second))];
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ChatListMembers, t => {
        const { chatId } = ChatIdParams.fromJson(t);
        return ["alice", "bob"].map(u => new ChatMember(chatId, u, "t", null, false).toJson());
      });
  };
  const answerBy = async (teammateId: string, conversationId: string = "c1"): Promise<void> => {
    await ChatStoreService.of(context).chooseResponder(conversationId, teammateId);
  };
  const answerer = (conversationId: string = "c1"): string | null => ChatStoreService.of(context).answererOf(conversationId)?.id ?? null;
  const chosen = (conversationId: string = "c1"): ChatMemberSettings | null => {
    const store = ChatStoreService.of(context);
    const teammate = store.answererOf(conversationId);
    return teammate?.settingsWith(store.membersOf(conversationId).find(t => t.teammateId === teammate.id)?.settings ?? null) ?? null;
  };
  const root = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const box = (): HTMLTextAreaElement => Required.of(root().querySelector("textarea"));
  const expectSameRect = (after: DOMRect, before: DOMRect): void => {
    AppearanceFixture.expectPixels(after.left, before.left);
    AppearanceFixture.expectPixels(after.top, before.top);
    AppearanceFixture.expectPixels(after.width, before.width);
    AppearanceFixture.expectPixels(after.height, before.height);
  };
  const picker = (): HTMLButtonElement => Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-picker"));
  const loading = (): HTMLElement => Required.of(root().querySelector<HTMLElement>(".nol-teamrun-composer-loading"));
  const summary = (): string | null => picker().getAttribute("aria-label");
  const reason = (): string | undefined => root().querySelector(".nol-teamrun-composer-unavailable nol-field-message")?.textContent?.trim();
  const holds = (): string | null => Required.of(root().querySelector(".nol-teamrun-composer-card")).getAttribute("data-send-holds");
  const unanswered = SampleData.conversation.withResponder(null);
  const listUnanswered = (chat: Chat = unanswered): void => {
    people.members = [];
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()] : []);
  };
  const askPanel = (requestId: string): void =>
    context.emit(EventName.PanelRequested, new PanelRequestedPayload(requestId, ChatStoreService.of(context).windowId, PanelName.Activity, null, true).toJson());
  const panelAnswers = (): (readonly [string, PanelOutcome])[] => context.allParametersOf(MethodName.PanelAnswered).map(t => PanelAnsweredParams.fromJson(t))
    .map(t => [t.requestId, t.outcome] as const);
  const answerPanels = (): void => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    context.answer(MethodName.WindowFocused, () => null).answer(MethodName.WindowClosed, () => null).answer(MethodName.PanelAnswered, () => null);
    PanelRequests.register(context, ChatStoreService.of(context));
  };
  const sendButton = (): HTMLButtonElement | null => root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send");
  const rows = (): NodeListOf<HTMLElement> => root().querySelectorAll<HTMLElement>(".nol-teamrun-composer-attachment");
  const previews = (): HTMLImageElement[] => [...root().querySelectorAll<HTMLImageElement>(".nol-teamrun-composer-preview")];
  const fileNames = (): (string | null)[] => [...rows()].map(t => t.querySelector(".nol-teamrun-composer-attachment-name")?.textContent ?? null);
  const frames = (): HTMLButtonElement[] => [...root().querySelectorAll<HTMLButtonElement>(".nol-teamrun-composer-frame")];
  const pixels = (width: number = 3): string => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = 2;
    const url = canvas.toDataURL("image/png");
    return url.slice(url.indexOf(",") + 1);
  };
  const clipboard = (): ClipboardWriterFixture => {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new PartReadError("The spec's clipboard isn't the fixture's.");
    return writer;
  };
  const nextWrite = (answer: () => Promise<boolean> = () => Promise.resolve(true)): Promise<void> =>
    new Promise<void>(resolve => clipboard().answer = () => (resolve(), answer()));
  const openImageMenu = async (preview: HTMLElement): Promise<void> => {
    const bounds = preview.getBoundingClientRect();
    preview.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: bounds.left + 10, clientY: bounds.top + 10 }));
    await fixture.whenStable();
  };
  const imageFile = (name: string, width: number = 3): File => new File([Uint8Array.from(atob(pixels(width)), t => t.charCodeAt(0))], name, { type: "image/png" });
  const alert = (): string | undefined => root().querySelector('[role="alert"]')?.textContent?.trim();
  const menuLabels = (): string[] => [...Required.of([...document.querySelectorAll("nol-menu")].at(-1)).querySelectorAll(".nol-menu-item-label")].map(t => Required.of(t.textContent).trim());
  const note = (): string | undefined => root().querySelector('.nol-teamrun-composer-note[role="status"]')?.textContent?.trim();
  const items = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
  const labels = (): string[] => items().map(t => Required.of(Required.of(t.querySelector(".nol-menu-item-label")).textContent).trim());
  const item = (label: string): HTMLButtonElement => Required.of(items().find(t => Required.of(Required.of(t.querySelector(".nol-menu-item-label")).textContent).trim() === label));
  const names = (): string[] => [...document.querySelectorAll(".nol-mention-name")].map(t => Required.of(t.textContent).trim());
  const sent = (): MessageSendParams[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageSend))
    .map(t => MessageSendParams.fromJson(t.parameters));
  const click = async (element: HTMLElement): Promise<void> => {
    element.click();
    await fixture.whenStable();
  };
  const ready = (): Promise<void> => Wait.until(() => expect(loading().textContent).toBe(""));
  const choose = async (...path: string[]): Promise<void> => {
    await ready();
    await click(picker());
    for (const label of path)
      await click(item(label));
  };
  const chooseProvider = async (...path: string[]): Promise<void> => {
    await choose();
    await click(providerRow());
    for (const label of path)
      await click(item(label));
  };
  const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
  const movedTo = (providerId: string, model: string | null, effort: string | null): object =>
    ({ chatId: "c1", teammateId: "alice", settings: { model, effort, speed: null, providerId } });
  const prepareMoved = async (settings: ChatMemberSettings): Promise<ChatStoreService> => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false, null, settings)];
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["medium", "high"], true, null, true)]));
    const store = await prepare();
    await render();
    return store;
  };
  const rowsOf = (column: string): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>(`.nol-teamrun-composer-${column} button[nol-menu-item]`)];
  const labelOf = (row: HTMLElement): string => Required.of(Required.of(row.querySelector(".nol-menu-item-label")).textContent).trim();
  const buttonLabel = (): string | undefined => picker().querySelector(".nol-teamrun-composer-label")?.textContent?.trim();
  const accountInSummary = (): string | undefined => /(?:Codex|Claude Code|gone) · .*This computer.*$/.exec(String(summary()))?.[0];
  const answerAs = async (name: string): Promise<void> => {
    await type(`@${name} over to you`);
    await send();
    await Wait.until(() => expect(buttonLabel()?.startsWith(`@${name} `)).toBe(true));
    await ready();
  };
  const providerRow = (): HTMLButtonElement => Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-provider-row"));
  const providerRowLabel = (): string | undefined => providerRow().querySelector(".nol-menu-item-label")?.textContent?.trim();
  const close = (): Promise<void> => click(picker());
  const access = (): HTMLButtonElement => Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-access"));
  const modeLabel = (): string | undefined => access().querySelector(".nol-teamrun-composer-label")?.textContent?.trim();
  const risky = (): HTMLElement | null => access().querySelector<HTMLElement>(".nol-teamrun-composer-risky");
  const modeRows = (): string[][] => [...Required.of([...document.querySelectorAll("nol-menu")].at(-1)).querySelectorAll<HTMLElement>("button[nol-menu-item]")]
    .map(t => [Required.of(Required.of(t.querySelector(".nol-menu-item-label")).textContent).trim(), t.querySelector(".nol-menu-item-description")?.textContent?.trim() ?? "",
      t.querySelector(".nol-menu-item-tag")?.textContent?.trim() ?? "", t.querySelector(".nol-menu-item-icon")?.textContent?.trim() ?? "", String(t.getAttribute("aria-checked"))]);
  const chatSettings = (): unknown[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatSetMemberSettings))
    .map(t => t.parameters);
  const memberModes = (): (string | null)[][] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatSetMemberMode))
    .map(t => ChatMemberModeParams.fromJson(t.parameters)).map(t => [t.chatId, t.teammateId, t.mode]);
  const chooseMode = async (name: string): Promise<void> => {
    await ready();
    await click(access());
    await click(Required.of([...Required.of([...document.querySelectorAll("nol-menu")].at(-1)).querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")]
      .find(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() === name)));
  };
  const refresh = (): HTMLButtonElement => Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-refresh-models"));
  const refreshes = (): number => document.querySelectorAll(".nol-teamrun-refresh-models").length;
  const refreshModels = async (): Promise<void> => {
    await choose();
    await click(refresh());
    await close();
  };
  const reopen = async (): Promise<void> => {
    await ready();
    if (!Object.isNull(document.querySelector("nol-menu")))
      await close();
    await choose();
  };
  const type = async (text: string): Promise<void> => {
    box().value = text;
    box().setSelectionRange(text.length, text.length);
    box().dispatchEvent(new Event("input", { bubbles: true }));
    await fixture.whenStable();
  };
  const key = async (name: string, options: KeyboardEventInit = {}): Promise<void> => {
    box().dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...options }));
    await fixture.whenStable();
  };
  const send = async (): Promise<void> => {
    await Wait.until(() => expect(sendButton()?.disabled).toBe(false));
    await click(Required.of(sendButton()));
  };
  const transferOf = (files: readonly File[]): DataTransfer => {
    const transfer = new DataTransfer();
    for (const file of files)
      transfer.items.add(file);
    return transfer;
  };
  const pasteOf = (files: readonly File[]): ClipboardEvent =>
    new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transferOf(files) });
  const pick = async (files: readonly File[]): Promise<void> => {
    const input = Required.of(root().querySelector<HTMLInputElement>('input[type="file"]'));
    input.files = transferOf(files).files;
    input.dispatchEvent(new Event("change"));
    await fixture.whenStable();
  };
  const sized = (name: string, size: number, mediaType: string = ""): File => {
    const file = new File(["a"], name, { type: mediaType });
    vi.spyOn(file, "size", "get").mockReturnValue(size);
    return file;
  };
  const answered = (): JsonValue => new MessageSendResult(SampleData.userMessage, []).toJson();
  const refusing = new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile, false, null, false, null, false, null,
    SampleData.abilities({ [ProviderAbility.ChooseEffort]: AbilityCell.cannot("its models each have one fixed setting"),
      [ProviderAbility.ChooseSpeed]: AbilityCell.notBuilt("TeamRun doesn't support this for it yet"), [ProviderAbility.PlanMode]: AbilityCell.cannot("it has no plan mode") }));
  const tooltip = (): HTMLElement | null => document.querySelector<HTMLElement>(".cdk-overlay-container nol-tooltip");
  const tooltipParts = (): (string | undefined)[] => [".nol-tooltip-title", ".nol-tooltip-description"].map(t => tooltip()?.querySelector(t)?.textContent?.trim());
  const shownTooltip = (): HTMLElement => {
    const found = tooltip();
    if (Object.isNull(found))
      throw new PartReadError("No tooltip shows.");
    return found;
  };
  const modes = [new ProviderMode("auto", "Default", "Edits files in the workspace, and asks before anything else."),
    new ProviderMode("read-only", "Read Only", "Reads files, and asks before any change."),
    new ProviderMode("full-access", "Full Access", "Edits files and runs commands anywhere without asking.", true)];
  const withModes = (): void => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false,
      modes, "auto"));
  };
  const withPlanMode = (planMode: string | null = "plan"): void => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false,
      [...modes, new ProviderMode("plan", "Plan", "Reads files and plans, and changes nothing.", false, true)], "auto", false, planMode));
  };
  const planFirstRow = (): HTMLButtonElement | null => document.querySelector<HTMLButtonElement>(".nol-teamrun-plan-first");
  const shownPlanFirstRow = (): HTMLButtonElement => {
    const row = planFirstRow();
    if (Object.isNull(row))
      throw new PartReadError("The permissions menu shows no Plan first row.");
    return row;
  };
  const plansFirst = (): (string | boolean)[][] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatSetPlanFirst))
    .map(t => ChatPlanFirstParams.fromJson(t.parameters)).map(t => [t.chatId, t.planFirst]);
  const answerPlanFirst = (): void => {
    context.answer(MethodName.ChatSetPlanFirst, t => SampleData.conversation.withPlanFirst(ChatPlanFirstParams.fromJson(t).planFirst).toJson());
  };
  const listPlanFirst = (planFirst: () => boolean): void => {
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id
      ? [SampleData.conversation.withPlanFirst(planFirst()).toJson()] : []);
  };
  const confirmTitle = (): string | undefined => document.querySelector("nol-teamrun-confirm-dialog .nol-dialog-title")?.textContent?.trim();
  const answerConfirm = async (button: string): Promise<void> => {
    Required.of(document.querySelector<HTMLButtonElement>(`nol-teamrun-confirm-dialog ${button}`)).click();
    await fixture.whenStable();
  };
  const keptChoices = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatResponderSet))
    .map(t => JSON.stringify(ChatResponderParams.fromJson(t.parameters).toJson()));
  const choiceParams = (responder: ChatResponder, conversationId: string = "c1"): string =>
    JSON.stringify(new ChatResponderParams(conversationId, responder, true).toJson());

  beforeEach(() => {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    context = createContext();
    people = new TeammateFixture(context);
    people.teammates = [SampleData.teammate];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    PanelRequests.release(context);
    ImageViewerService.release(context);
    PlanUsageStatus.release(context);
    ChatStoreService.release(context);
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it("opens one picker with the Model and Effort columns side by side, and the teammate's own rows and the provider below", async () => {
    new TeammateFixture(context);
    await prepare();
    await render();

    await choose();

    const groups = [...document.querySelectorAll<HTMLElement>('nol-menu-group[role="group"]')];
    expect(groups.map(t => Required.of(Required.of(t.querySelector(".nol-menu-label")).textContent).trim()))
      .toEqual([Resources.modelLabel, Resources.effortLabel]);
    expect(Required.of(groups[0]).getBoundingClientRect().right).toBeLessThanOrEqual(Required.of(groups[1]).getBoundingClientRect().left + 0.5);
    expect(Required.of(groups[0]).getBoundingClientRect().top).toBeCloseTo(Required.of(groups[1]).getBoundingClientRect().top, 1);
    expect(labels()).toEqual(["gpt-5", "gpt-5-mini", "Medium", "High", Resources.formatMakeDefault("Alice"), "Work · Codex", Resources.formatEditTeammate("@Alice"),
      Resources.chooseResponderLabel]);
    expect(items().map(t => t.getAttribute("aria-checked"))).toEqual(["true", "false", "false", "true", null, null, null, null]);
    expect(items().map(t => t.getAttribute("aria-haspopup"))).toEqual([null, null, null, null, null, "menu", null, "menu"]);
    expect([document.querySelectorAll("nol-menu").length, document.querySelector(".nol-teamrun-composer-scope")?.textContent?.trim()])
      .toEqual([1, Resources.formatAppliesInChat("Alice")]);
    await close();
  });

  const providerKinds = ["codex", "claude", "grok", "copilot", "opencode", "cursor", "fx", "antigravity", "pi", "muse", "local"];
  describe.each(providerKinds)("a %s teammate's model rows", kind => {
    it.each([null, "gpt-5-mini"])("selects every offered row and resumes following the teammate with own model %s", async own => {
      const data = new TeammateFixture(context);
      data.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, own, null, "t", "t")];
      context.answer(MethodName.ProviderKindList, () => [new ProviderKind(kind, kind, true).toJson()])
        .answer(MethodName.ProviderList, () => [providerOf(kind, "a1").toJson()]);
      const store = await prepare();
      await render();
      await choose();

      const rows = (): HTMLButtonElement[] => rowsOf("models");
      const first = Resources.formatProviderDefault(kind, "gpt-5");
      const models = ["gpt-5", "gpt-5-mini"];
      expect(rows().map(labelOf)).toEqual(Object.isNull(own) ? [first, ...models] : models);
      for (const label of Object.isNull(own) ? [...models, first] : models) {
        await click(item(label));
        await choose();
        expect(rows().filter(t => t.getAttribute("aria-checked") === "true").map(labelOf)).toEqual([label]);
      }
      await close();
      expect(data.members[0]?.settings).toBeNull();
      expect(context.count(MethodName.TeammateUpdate)).toBe(0);

      expect(await store.editTeammate("alice", "a1", () => new TeammateModelSettings("gpt-5", null, null))).toBe(true);
      await choose();
      expect(rows().map(labelOf)).toEqual(models);
      expect(rows().filter(t => t.getAttribute("aria-checked") === "true").map(labelOf)).toEqual(["gpt-5"]);
    });
  });

  describe.each([null, "gpt-5"])("a teammate on model %s", own => {
    it.each([new ChatMemberSettings(null, "medium"), new ChatMemberSettings(null, null, "fast")])("clears a partial chat choice %j when its checked model is chosen again", async settings => {
      const data = new TeammateFixture(context);
      data.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, own, null, "t", "t")];
      data.members = [new ChatMember("c1", "alice", "t", null, false, null, settings)];
      const store = await prepare();
      await render();

      await choose(own ?? Resources.formatProviderDefault("Codex", "gpt-5"));
      await Wait.until(() => expect(data.members[0]?.settings).toBeNull());
      expect(await store.editTeammate("alice", "a1", () => new TeammateModelSettings("gpt-5", "high", null))).toBe(true);
      await Wait.until(() => expect(summary()).toContain("Alice · gpt-5 · High"));
    });
  });

  it.each(["default", "sonnet"])("checks Claude's default alias and returns to the teammate's %s model", async own => {
    const data = new TeammateFixture(context);
    data.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, own, null, "t", "t")];
    if (own === "sonnet")
      data.members = [new ChatMember("c1", "alice", "t", null, false, null, new ChatMemberSettings("default", null))];
    context.answer(MethodName.ProviderKindList, () => [new ProviderKind("claude", "Claude", true).toJson()])
      .answer(MethodName.ProviderList, () => [providerOf("claude", "a1").toJson()])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("default", "Opus", "", null, true, "claude-opus", true),
        new ProviderModel("opus", "Opus", "", null, false, "claude-opus", true), new ProviderModel("sonnet", "Sonnet", "", null, false, "claude-sonnet", true)]));
    await prepare();
    await render();

    const first = Resources.formatProviderDefault("Claude", "Opus");
    const checked = (): string[] => rowsOf("models").filter(t => t.getAttribute("aria-checked") === "true").map(labelOf);
    await choose();
    expect(checked()).toEqual([first]);
    if (own === "default") {
      await click(item("Opus"));
      await choose();
      expect(checked()).toEqual(["Opus"]);
    }
    const label = own === "default" ? first : "Sonnet";
    await click(item(label));
    await Wait.until(() => expect(data.members[0]?.settings).toBeNull());
    await choose();
    expect(checked()).toEqual([label]);
    expect(rowsOf("models").map(labelOf)).toEqual(own === "default" ? [first, "Opus", "Sonnet"] : ["Opus", "Sonnet"]);
  });

  it("releases a chat model that now matches the teammate when the person chooses it again", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false, null, new ChatMemberSettings("gpt-5", null))];
    await prepare();
    await render();

    await choose("gpt-5");

    await Wait.until(() => expect(data.members[0]?.settings).toBeNull());
  });

  it("names a teammate's model and effort for this chat, offers to make them its default, and edits it or chooses another from the footer", async () => {
    new TeammateFixture(context);
    await prepare();
    await render();

    await choose();

    expect(labels()).toEqual(["gpt-5", "gpt-5-mini", "Medium", "High", Resources.formatMakeDefault("Alice"),
      "Work · Codex", Resources.formatEditTeammate("@Alice"), Resources.chooseResponderLabel]);
    expect(items().map(t => t.getAttribute("aria-checked"))).toEqual(["true", "false", "false", "true", null, null, null, null]);
    expect([document.querySelector(".nol-teamrun-composer-scope")?.textContent?.trim(), item(Resources.formatMakeDefault("Alice")).getAttribute("aria-disabled")])
      .toEqual([Resources.formatAppliesInChat("Alice"), "true"]);

    await click(item(Resources.formatEditTeammate("@Alice")));
    await Wait.until(() => expect(document.querySelector<HTMLInputElement>("input.nol-teamrun-teammate-name")?.value).toBe("Alice"));
    Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-cancel")).click();
    await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());
  });

  it("moves a named teammate to another enabled provider of its kind for this chat only, keeping a model the provider offers and the teammate's own provider", async () => {
    const data = new TeammateFixture(context);
    data.teammates = [new Teammate("alice", "Alice", "Review", "a1", Harness.Provider, "gpt-5", "high", "t", "t", null, "plan"), data.bob];
    const old = new Provider("a4", "codex", "Old", "D:/old", AuthStatus.LoggedIn, null, null, null, null, "t", false);
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson(), old.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)]));
    const store = await prepare();
    await render();

    await chooseProvider();
    const offered = [...Required.of(document.querySelectorAll("nol-menu")[1]).querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
    expect(offered.map(t => [Required.of(Required.of(t.querySelector(".nol-menu-item-label")).textContent).trim(), t.getAttribute("aria-checked")]))
      .toEqual([["Personal · This computer", "false"], ["Work · This computer", "true"]]);
    await click(item("Personal · This computer"));

    await Wait.until(() => expect(chatSettings()).toEqual([movedTo("a3", "gpt-5", "high")]));
    await choose();
    expect([providerRowLabel(), document.querySelector(".nol-teamrun-composer-scope")?.textContent?.trim()]).toEqual(["Personal · Codex",
      Resources.formatAppliesInChat("Alice")]);
    expect([context.count(MethodName.TeammateUpdate), store.teammate("alice")?.providerId]).toEqual([0, "a1"]);
  });

  it("puts a named teammate back on its own provider once that is chosen, keeping nothing for the chat", async () => {
    const store = await prepareMoved(new ChatMemberSettings("gpt-5", "high", null, "a3"));

    await chooseProvider("Work · This computer");

    await Wait.until(() => expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: null }]));
    await choose();
    expect([providerRowLabel(), store.membersOf("c1")[0]?.settings]).toEqual(["Work · Codex", null]);
  });

  it.each([["another provider", "a3"], ["another effort", null]])("goes back to the teammate's own settings in a chat that chose %s, and offers it only until then", async (_choice, providerId) => {
    const store = await prepareMoved(new ChatMemberSettings("gpt-5", "medium", null, providerId));
    const own = Resources.formatUseOwnSettings("@Alice");
    await choose();
    const rows = labels();

    await click(item(own));

    await Wait.until(() => expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: null }]));
    await Wait.until(() => expect(store.membersOf("c1")[0]?.settings).toBeNull());
    await choose();
    expect(rows.indexOf(own) - rows.indexOf(Resources.formatMakeDefault("Alice"))).toBe(1);
    expect([labels().includes(own), providerRowLabel(), context.count(MethodName.TeammateUpdate)]).toEqual([false, "Work · Codex", 0]);
  });

  it("moves a named teammate to a provider of another kind for this chat, at a model that provider offers", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()])
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog([ProviderListModelsParams.fromJson(t).kind === "claude"
        ? new ProviderModel("opus", "Opus 5.6", "", ["high"], true, null, true) : new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)]));
    const store = await prepare();
    await render();

    await choose("Work · Claude Code");
    await Wait.until(() => expect(chatSettings()).toEqual([movedTo("claude-1", null, null)]));
    await choose();

    expect([providerRowLabel(), rowsOf("models").map(labelOf), store.teammate("alice")?.providerId])
      .toEqual(["Work · Claude Code", [Resources.formatProviderDefault("Claude Code", "Opus 5.6"), "Opus 5.6"], "a1"]);
    await click(item("Opus 5.6"));
    await Wait.until(() => expect(chatSettings().at(-1)).toEqual(movedTo("claude-1", "opus", null)));
    await choose(Resources.formatProviderDefault("Claude Code", "Opus 5.6"));
    await Wait.until(() => expect(chatSettings().at(-1)).toEqual(movedTo("claude-1", null, null)));
  });

  it("makes the chat's provider, model and effort the teammate's own, and then keeps nothing for the chat", async () => {
    const store = await prepareMoved(new ChatMemberSettings("gpt-5", "medium", null, "a3"));

    await choose(Resources.formatMakeDefault("Alice"));

    await Wait.until(() => expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: null }]));
    expect(context.allParametersOf(MethodName.TeammateUpdate)).toEqual([{ teammateId: "alice", providerId: "a3", effort: "medium", expectedProviderId: "a1" }]);
    expect([store.teammate("alice")?.providerId, store.teammate("alice")?.effort]).toEqual(["a3", "medium"]);
  });

  it("opens the teammate's own form, with its own provider, from a chat it's on another provider in", async () => {
    await prepareMoved(new ChatMemberSettings("gpt-5", "medium", null, "a3"));

    await choose(Resources.formatEditTeammate("@Alice"));
    await Wait.until(() => expect(document.querySelector<HTMLInputElement>("input.nol-teamrun-teammate-name")?.value).toBe("Alice"));
    const shown = document.querySelector("nol-select.nol-teamrun-provider")?.textContent;
    Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-cancel")).click();
    await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());

    expect(shown).toContain("Work");
    expect(shown).not.toContain("Personal");
  });

  it("changes nothing when the provider the teammate answers on is chosen again", async () => {
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]);
    await prepare();
    await render();

    await chooseProvider("Work · This computer");
    await fixture.whenStable();

    expect([chatSettings(), accountInSummary()]).toEqual([[], "Codex · Work · This computer"]);
  });

  it("starts a named teammate moved to a provider that doesn't offer its model at that provider's default model", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog([ProviderListModelsParams.fromJson(t).providerId === "a3"
        ? new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", ["low"], true, null, true) : new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)]));
    await prepare();
    await render();

    await chooseProvider("Personal · This computer");

    await Wait.until(() => expect(chatSettings()).toEqual([movedTo("a3", null, null)]));
  });

  it("lets go of both its members' and its own model lists when it closes before they come", async () => {
    const followed = vi.spyOn(CatalogReads.prototype, "follow");
    const released = vi.spyOn(CatalogReads.prototype, "release");
    new TeammateFixture(context);
    context.answer(MethodName.ProviderModelCatalog, () => new DeferredResponse().promise);
    await prepare();
    await render();
    await Wait.until(() => expect(new Set(followed.mock.contexts).size).toBe(2));
    released.mockClear();

    fixture.destroy();

    expect(followed.mock.contexts.filter(t => !released.mock.contexts.includes(t))).toEqual([]);
  });

  it("keeps a named teammate's model and effort when its new provider's models can't load", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => {
        if (ProviderListModelsParams.fromJson(t).providerId === "a3")
          throw new Error("Personal is offline.");
        return SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)]);
      });
    await prepare();
    await render();

    await chooseProvider("Personal · This computer");

    await Wait.until(() => expect(chatSettings()).toEqual([movedTo("a3", "gpt-5", "high")]));
  });

  describe("while a named teammate's move waits for its new provider's models", () => {
    const lab = new Provider("a5", "codex", "Lab", "D:/lab", AuthStatus.LoggedIn, null, null, null, null, "t");
    let release: () => void = () => undefined;

    beforeEach(() => {
      new TeammateFixture(context);
      const catalog = SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["medium", "high"], true, null, true)]);
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson(), lab.toJson()])
        .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "a3"
          ? new Promise<JsonValue>(resolve => release = () => resolve(catalog)) : catalog);
    });

    const pickPersonal = async (): Promise<ChatStoreService> => {
      const store = await prepare();
      await render();
      await chooseProvider("Personal · This computer");
      await Wait.until(() => expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ProviderModelCatalog))
        .map(t => ProviderListModelsParams.fromJson(t.parameters).providerId)).toContain("a3"));
      await choose();
      expect([providerRowLabel(), chatSettings()]).toEqual(["Personal · Codex", []]);
      await click(providerRow());
      expect([...Required.of(document.querySelectorAll("nol-menu")[1]).querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")]
        .filter(t => t.getAttribute("aria-checked") === "true").map(labelOf)).toEqual(["Personal · This computer"]);
      await close();
      return store;
    };
    const settle = async (store: ChatStoreService): Promise<void> => {
      release();
      await store.modelCatalogs.load("codex", "a3");
      await fixture.whenStable();
    };

    it("saves the move for the chat it was picked in, also when the person picks another responder meanwhile", async () => {
      const store = await pickPersonal();

      await choose(Resources.chooseResponderLabel, "Bob");
      await settle(store);

      await Wait.until(() => expect(chatSettings()).toEqual([movedTo("a3", "gpt-5", "high")]));
    });

    it("saves nothing for a teammate deleted meanwhile", async () => {
      const store = await pickPersonal();

      expect(await store.deleteTeammate(Required.of(store.teammate("alice")))).toBe(true);
      await settle(store);

      expect(chatSettings()).toEqual([]);
    });

    it("shows the picked provider, and a newer pick replaces it, so only the newer one saves", async () => {
      const store = await pickPersonal();

      await chooseProvider("Lab · This computer");
      await Wait.until(() => expect(chatSettings()).toEqual([movedTo("a5", "gpt-5", "high")]));
      await settle(store);
      await choose();

      expect([providerRowLabel(), chatSettings().length]).toEqual(["Lab · Codex", 1]);
    });

    it("cancels the move when the teammate's own provider is picked again, saving nothing", async () => {
      const store = await pickPersonal();

      await chooseProvider("Work · This computer");
      await settle(store);
      await choose();

      expect([providerRowLabel(), chatSettings()]).toEqual(["Work · Codex", []]);
    });

    it("saves an effort picked meanwhile at once, and takes it along to the new provider", async () => {
      const store = await pickPersonal();

      await choose("Medium");
      await Wait.until(() => expect(chatSettings()).toHaveLength(1));
      await settle(store);

      await Wait.until(() => expect(chatSettings())
        .toEqual([{ chatId: "c1", teammateId: "alice", settings: { model: "gpt-5", effort: "medium", speed: null } }, movedTo("a3", "gpt-5", "medium")]));
    });
  });

  it("takes a teammate that works on another account back to its own one when that is chosen, though the menu already checks it", async () => {
    const data = new TeammateFixture(context);
    data.teammates = [new Teammate("alice", "Alice", "Review", "a1", Harness.Provider, "gpt-5", "high", "t", "t", null, null, null, [], true, [new TeammateFallback("a3")])
      .withWorksOn(new TeammateFallback("a3"))];
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]);
    const store = await prepare();
    await render();

    await chooseProvider("Work · This computer");
    await Wait.until(() => expect(store.teammate("alice")?.worksOn?.providerId).toBe("a1"));
    await chooseProvider("Work · This computer");

    expect([context.count(MethodName.TeammateUpdate), chatSettings()]).toEqual([1, []]);
  });

  it("takes a teammate back to its own account when the chat's session is on another one, before a reply has stored where it works", async () => {
    const data = new TeammateFixture(context);
    data.teammates = [new Teammate("alice", "Alice", "Review", "a1", Harness.Provider, "gpt-5", "high", "t", "t", null, null, null, [], true,
      [new TeammateFallback("a3")])];
    data.members = [new ChatMember("c1", "alice", "t", "s1", false, null, null, "a3")];
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]);
    const store = await prepare();
    await render();

    await chooseProvider("Work · This computer");
    await Wait.until(() => expect(store.teammate("alice")?.worksOn?.providerId).toBe("a1"));

    expect([context.count(MethodName.TeammateUpdate), chatSettings()]).toEqual([1, []]);
  });

  it("keeps a named teammate on its provider and says why when Core refuses the move while the chat has an open reply", async () => {
    new TeammateFixture(context);
    const refusal = "The chat \"c1\" already has a reply in progress.";
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)]))
      .refuse(MethodName.ChatSetMemberSettings, ErrorCode.Conflict, refusal, "c1");
    await prepare();
    await render();

    await chooseProvider("Personal · This computer");

    await Wait.until(() => expect(context.noticeText()).toBe(refusal));
    await choose();
    expect(providerRowLabel()).toBe("Work · Codex");
  });

  it("says the models are loading in the model submenu and in a hidden status, which stays open with Refresh models off, with no plan note, while a refresh runs", async () => {
    const refreshed = new DeferredResponse();
    let calls = 0;
    context.answer(MethodName.ProviderModelCatalog, () => ++calls === 1
      ? SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)]) : refreshed.promise);
    await prepare();
    await render();

    await choose();
    await click(refresh());
    expect(labels()).toContain(Resources.loadingModelsLabel);
    expect([item(Resources.loadingModelsLabel).getAttribute("aria-disabled"), refresh().getAttribute("aria-disabled")]).toEqual(["true", "true"]);
    const box = loading().getBoundingClientRect();
    expect([loading().getAttribute("role"), loading().textContent, picker().hasAttribute("aria-busy"), box.width, box.height, getComputedStyle(loading()).position])
      .toEqual(["status", Resources.loadingModelsLabel, false, 1, 1, "absolute"]);

    refreshed.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)]));
    await ready();
    expect(calls).toBe(2);
    expect([loading().textContent, picker().hasAttribute("aria-busy")]).toEqual(["", false]);
  });

  it("names its model column's default row for the model the catalog marks as its default, and checks only that row while no model is chosen", async () => {
    await prepare();
    await render();

    const rows = (): HTMLElement[] => rowsOf("models");
    const checked = (): string[] => rows().filter(t => t.getAttribute("aria-checked") === "true").map(labelOf);

    await choose();

    expect(summary()).toContain("Alice · gpt-5 · Codex · Work · This computer");
    expect(rows().map(labelOf)).toEqual([Resources.formatProviderDefault("Codex", "gpt-5"), "gpt-5", "gpt-5-mini"]);
    expect(checked()).toEqual([Resources.formatProviderDefault("Codex", "gpt-5")]);
    await close();
    await choose("gpt-5");
    await choose();
    expect(checked()).toEqual(["gpt-5"]);
    await close();
  });

  it("lists one default row, named after the model it resolves to, and not the provider's own default row that stands for a listed model, checking it for a chat on that row", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("default", "Opus 5.5", "", null, true, "claude-opus-5-5", true),
      new ProviderModel("opus", "Opus 5.5", "", null, false, "claude-opus-5-5", true), new ProviderModel("sonnet", "Sonnet 5.5", "", null, false, "claude-sonnet-5-5", true)]));
    answering("default");
    await prepare();
    await render();

    const rows = (): HTMLElement[] => rowsOf("models");
    await choose();

    expect(rows().map(labelOf)).toEqual([Resources.formatProviderDefault("Codex", "Opus 5.5"), "Opus 5.5", "Sonnet 5.5"]);
    expect(rows().filter(t => t.getAttribute("aria-checked") === "true").map(labelOf)).toEqual([Resources.formatProviderDefault("Codex", "Opus 5.5")]);
    await close();
  });

  it("follows the chosen effort on the button, keeping the teammate's name as its short text", async () => {
    new TeammateFixture(context);
    await prepare();
    await render();
    await ready();

    expect(buttonLabel()).toBe("@Alice · gpt-5 · High");
    await choose("Medium");
    await Wait.until(() => expect(buttonLabel()).toBe("@Alice · gpt-5 · Medium"));
    expect(root().querySelector(".nol-teamrun-composer-short")?.textContent?.trim()).toBe("@Alice");
  });

  it("names a teammate on the button by @ and its name, with its model and effort, and its provider and account only in its tooltip and accessible name", async () => {
    new TeammateFixture(context);
    await prepare();
    await render();
    await ready();

    expect([buttonLabel(), root().querySelector(".nol-teamrun-composer-short")?.textContent?.trim(), accountInSummary()])
      .toEqual(["@Alice · gpt-5 · High", "@Alice", "Codex · Work · This computer"]);
    expect(root().querySelector(".nol-teamrun-composer-bar")?.textContent).not.toMatch(/Work|Codex|%/);
    await userEvent.hover(picker());
    await Wait.until(() => expect(tooltip()?.textContent?.trim()).toBe(summary()));
  });

  it("follows the draft's mentions, names several with each one's own menu and mode, and shows the remembered teammate again once they're gone", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false, "full-access")];
    withModes();
    await prepare();
    await render();
    await ready();
    const remembered = buttonLabel();

    await type("@Bob have a look");
    await Wait.until(() => expect(buttonLabel()?.startsWith("@Bob ")).toBe(true));
    await type("@Bob and @Alice, have a look");
    await Wait.until(() => expect(buttonLabel()).toBe("@Bob, @Alice"));
    await Wait.until(() => expect(modeLabel()).toBe(Resources.mixedPermissionsLabel));
    const several = [summary(), root().querySelector(".nol-teamrun-composer-context"), risky()?.textContent?.trim()];
    await click(access());
    const permissions = [document.querySelector("nol-menu")?.getAttribute("aria-label"), menuLabels()];
    await click(item("@Bob"));
    await Wait.until(() => expect(document.querySelectorAll("nol-menu")).toHaveLength(2));
    const locked = item("Full Access").getAttribute("aria-disabled");
    await click(access());
    await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
    await click(picker());
    const recipients = [document.querySelector("nol-menu")?.getAttribute("aria-label"), menuLabels()];
    await click(item("@Bob"));
    await Wait.until(() => expect(menuLabels()).toContain(Resources.formatEditTeammate("@Bob")));
    await click(providerRow());
    await Wait.until(() => expect(document.querySelectorAll("nol-menu")).toHaveLength(3));
    const providers = [...Required.of(document.querySelectorAll("nol-menu").item(2)).querySelectorAll("button[nol-menu-item]")]
      .map(t => t.getAttribute("aria-disabled"));
    await close();
    await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
    await click(picker());
    await click(item("@Alice"));
    await Wait.until(() => expect(menuLabels()).toContain(Resources.formatEditTeammate("@Alice")));
    await close();
    await type("have a look");

    await Wait.until(() => expect(buttonLabel()).toBe(remembered));
    expect(several).toEqual([Resources.formatPicker("@Bob, @Alice"), null, Resources.unrestrictedModeGlyph]);
    expect([permissions, locked, recipients, providers])
      .toEqual([[Resources.recipientPermissionsLabel, ["@Bob", "@Alice"]], "true", [Resources.recipientsLabel, ["@Bob", "@Alice"]], ["true"]]);
    expect([box().value, answerer(), chatSettings()]).toEqual(["have a look", "alice", []]);
  });

  it("names each recipient's own mode, Plan first only where the chat asks it and the mode isn't read-only, with no chat-wide Plan first in their own menus",
    async () => {
      const data = new TeammateFixture(context);
      data.members = [new ChatMember("c1", "alice", "t", null, false, "plan")];
      data.teammates = [new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t", null, "gone"), data.alice];
      let planFirst = true;
      const catalogs = new DeferredResponse();
      context.answer(MethodName.ProviderModelCatalog, () => catalogs.promise);
      listPlanFirst(() => planFirst);
      answerPlanFirst();
      await prepare();
      await render();
      await type("@Bob and @Alice, have a look");
      await Wait.until(() => expect(buttonLabel()).toBe("@Bob, @Alice"));

      await Wait.until(() => expect(modeLabel()).toBe(Resources.permissionsLabel));
      catalogs.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false,
        [...modes, new ProviderMode("plan", "Plan", "Reads files and plans, and changes nothing.", false, true)], "auto", false, "plan"));
      await Wait.until(() => expect(modeLabel()).toBe(Resources.mixedPermissionsLabel));
      await click(access());
      const first = [menuLabels(), [...document.querySelectorAll(".nol-teamrun-recipient .nol-menu-item-value")].map(t => t.textContent?.trim()),
        item(Resources.chatPlanFirstLabel).getAttribute("aria-checked")];
      await click(item("@Bob"));
      await Wait.until(() => expect(document.querySelectorAll("nol-menu")).toHaveLength(2));
      const ownMenu = [menuLabels().includes("Plan"), planFirstRow()];
      await click(access());
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      await click(access());
      await click(item(Resources.chatPlanFirstLabel));
      await Wait.until(() => expect(plansFirst()).toEqual([["c1", false]]));
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      planFirst = false;
      context.emit(EventName.StateInvalidated, null);
      await click(access());

      await Wait.until(() => expect([...document.querySelectorAll(".nol-teamrun-recipient .nol-menu-item-value")].map(t => t.textContent?.trim()))
        .toEqual([Resources.formatUnlisted("gone"), "Plan"]));
      expect([first, ownMenu]).toEqual([[["@Bob", "@Alice", Resources.chatPlanFirstLabel], [Resources.planFirstLabel, "Plan"], "true"], [true, null]]);
    });

  it("holds a message to several until each recipient's provider names their modes, then warns of one who works without asking and goes at the next Enter", async () => {
    const data = new TeammateFixture(context);
    const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
    data.teammates = [new Teammate("bob", "Bob", null, "a3", Harness.Provider, null, null, "t", "t", null, "full-access"), data.alice];
    const later = new DeferredResponse();
    const catalog = SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false, modes, "auto");
    context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "a3" ? later.promise : catalog);
    await prepare();
    await render();
    await ready();
    await type("@Alice and @Bob, have a look");
    await Wait.until(() => expect(buttonLabel()).toBe("@Alice, @Bob"));
    await key("Enter");
    const held = [Required.of(sendButton()).disabled, risky()];

    later.resolve(catalog);
    await Wait.until(() => expect(risky()?.textContent?.trim()).toBe(Resources.unrestrictedModeGlyph));
    await Wait.until(() => expect(box().readOnly).toBe(false));
    const warned = [Required.of(sendButton()).disabled, box().value, sent().length];
    await key("Enter");
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([held, warned, sent()[0]?.mentionedTeammateIds]).toEqual([[true, null], [false, "@Alice and @Bob, have a look", 0], ["alice", "bob"]]);
  });

  it.each([false, true])("warns of a recipient whose provider couldn't name their modes, as one who may work without asking (it learns them: %s)", async learnsModes => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false), new ChatMember("c1", "bob", "t", null, false, "plan")];
    const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
    data.teammates = [new Teammate("bob", "Bob", null, "a3", Harness.Provider, null, null, "t", "t", null, "full-access"), data.alice];
    const catalog = SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false, modes, "auto");
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
      .answer(MethodName.ProviderKindList, () => [ProviderKind.fromJson({ ...SampleData.codex.toJson(), learnsModes }).toJson(), SampleData.claude.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "a3" ? Promise.reject(new Error("offline")) : catalog);
    await prepare();
    await render();
    await ready();
    await type("@Alice and @Bob, have a look");

    await Wait.until(() => expect(risky()?.textContent?.trim()).toBe(Resources.unrestrictedModeGlyph));
    await click(access());
    const bob = item("@Bob");
    expect([bob.querySelector(".nol-menu-item-value")?.textContent?.trim(), bob.querySelector(".nol-menu-item-icon")?.textContent?.trim()])
      .toEqual([learnsModes ? Resources.formatUnlisted("plan") : Resources.permissionsLabel, Resources.unrestrictedModeGlyph]);
  });

  it("tells apart providers of one kind by name in the button's tooltip and on the picker's provider row, and names a provider called as its kind once", async () => {
    const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
    const plain = new Provider("a4", "codex", "Codex", "D:/codex", AuthStatus.LoggedIn, null, null, null, null, "t");
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson(), plain.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "gpt-5", "", ["high"], true, null, true)]));
    answering("gpt-5", "high", "a3");
    await prepare();
    await render();
    await ready();

    expect(accountInSummary()).toBe("Codex · Personal · This computer");
    await choose();
    expect(providerRowLabel()).toBe("Personal · Codex");
    await close();
    await chooseProvider("Codex · This computer");
    await ready();
    expect(summary()).toMatch(/ · High · Codex · This computer$/);
  });

  it("names the model on the button as its provider's catalog does, showing the stored id only until that catalog loads", async () => {
    const models = new DeferredResponse();
    context.answer(MethodName.ProviderModelCatalog, () => models.promise);
    answering("gpt-5-mini", "high");
    await prepare();
    await render();

    await Wait.until(() => expect(buttonLabel()).toBe("@Alice · gpt-5-mini · High"));
    models.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5 Astra", "", ["high"], true, null, true),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", ["high"], false, null, true)]));
    await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT-5 Mini · High"));
  });

  const resyncs = [
    new ResyncCase("the runtime asks for a resync", (): void => context.emit(EventName.StateResyncRequested, null)),
    new ResyncCase("the window reconnects", (): void => {
      EngineResync.request(context);
      void ChatStoreService.resync(context);
    })
  ];

  it.each(resyncs)("asks the provider for its models again after $cause, and names the model as the new list does", async ({ resync }) => {
    let name = "GPT-5 Mini";
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5-mini", name, "", ["high"], true, null, true)]));
    answering("gpt-5-mini", "high");
    await prepare();
    await render();
    await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT-5 Mini · High"));
    const asked = context.count(MethodName.ProviderModelCatalog);
    name = "GPT-5 Mini Next";

    resync();

    await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT-5 Mini Next · High"));
    expect(context.count(MethodName.ProviderModelCatalog)).toBeGreaterThan(asked);
  });

  it.each(resyncs)("asks a member teammate's provider for its models again after $cause, while the providers are still being read", async ({ resync }) => {
    const teammates = new TeammateFixture(context);
    const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
    teammates.teammates.push(new Teammate("erin", "Erin", null, "a3", Harness.Provider, null, null, "t", "t"));
    teammates.members.push(new ChatMember("c1", "erin", "t", null, false));
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]);
    const personalReads = (): number => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ProviderModelCatalog)
      && ProviderListModelsParams.fromJson(t.parameters).providerId === "a3").length;
    answering("gpt-5", "high");
    await prepare();
    await render();
    await Wait.until(() => expect(personalReads()).toBe(1));
    const providers = new DeferredResponse();
    context.answer(MethodName.ProviderList, () => providers.promise);

    resync();

    await Wait.until(() => expect(personalReads()).toBe(2));
    providers.resolve([SampleData.provider.toJson(), personal.toJson()]);
    await fixture.whenStable();
  });

  it("asks no provider for its models at a resync once the composer is gone", async () => {
    answering("gpt-5", "high");
    await prepare();
    await render();
    await ready();
    const asked = context.count(MethodName.ProviderModelCatalog);
    const providers = new DeferredResponse();
    context.answer(MethodName.ProviderList, () => providers.promise);
    fixture.destroy();

    context.emit(EventName.StateResyncRequested, null);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    expect(context.count(MethodName.ProviderModelCatalog)).toBe(asked);
    providers.resolve([SampleData.provider.toJson()]);
  });

  it("draws each teammate in the mention list in the colour of its avatar in the chat's members bar", async () => {
    const data = new TeammateFixture(context);
    TestBed.configureTestingModule({ providers: [ChatStoreService.provider] });
    await prepare();
    await render();

    await type("@");
    await Wait.until(() => expect(names()).toEqual(["Alice", "Bob", "Offline"]));
    const fill = (avatar: Element | null): string => PartReads.elementOf(avatar).style.getPropertyValue("--nol-avatar-fill");
    const listed = [...document.querySelectorAll("nol-mention-list nol-avatar")].map(fill);
    const members = [data.alice, data.bob, data.unavailable].map(teammate => {
      const avatar = TestBed.createComponent(TeammateAvatarComponent);
      avatar.componentRef.setInput("teammate", teammate);
      avatar.componentRef.setInput("unavailable", teammate === data.unavailable);
      avatar.detectChanges();
      return fill(PartReads.elementOf(avatar.nativeElement).querySelector("nol-avatar"));
    });
    await key("Escape");

    expect(listed).toEqual(members);
    expect(new Set(listed).size).toBe(3);
  });

  it("sorts each section of the mention completions and the kind's providers by name, ignoring case with an accented name beside its letter", async () => {
    const teammates = new TeammateFixture(context);
    teammates.teammates = ["zoe", "edgar", "Émile", "bob", "Élise", "Alice", "dora"].map(t => new Teammate(t, t, null, "a1", Harness.Provider, null, null, "t", "t"));
    teammates.members = ["zoe", "Émile", "bob", "Alice"].map(t => new ChatMember("c1", t, "t", null, false));
    const provider = (id: string, label: string): Provider => new Provider(id, "codex", label, `D:/${id}`, AuthStatus.LoggedIn, null, null, null, null, "t");
    context.answer(MethodName.ProviderList, () => [provider("a1", "work"), provider("a2", "Émile"), provider("a3", "alpha")].map(t => t.toJson()));
    await prepare();
    await answerBy("Alice");
    await render();

    await type("@");
    await Wait.until(() => expect(names()).toEqual(["Alice", "bob", "Émile", "zoe", "dora", "edgar", "Élise"]));
    await key("Escape");
    await chooseProvider();
    expect(menuLabels()).toEqual(["alpha · This computer", "Émile · This computer", "work · This computer"]);
    await close();
  });

  for (const way of ["Enter", "a click"])
    it(`paints the picker above the composer low in the window, at the size and place it settles at, in the first frame after it opens by ${way}`, async () => {
      new TeammateFixture(context);
      await prepare();
      await render();
      await ready();
      root().style.marginTop = `${window.innerHeight - root().getBoundingClientRect().bottom}px`;
      const menu = (): DOMRect | undefined => document.querySelector(".cdk-overlay-container nol-menu")?.getBoundingClientRect();
      const focused = (): string | undefined => document.activeElement?.querySelector(".nol-menu-item-label")?.textContent?.trim();

      picker().focus();
      const painted = new Promise<DOMRect | undefined>(resolve => void afterNextRender({ read: () => resolve(menu()) }, { injector: fixture.componentRef.injector }));
      if (way === "Enter")
        picker().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true }));
      else
        picker().click();
      const first = await painted;
      await Wait.until(() => expect(focused()).toBe("gpt-5"));
      await fixture.whenStable();
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
      const settled = menu();

      expect([first, settled].map(t => !Object.isUndefined(t))).toEqual([true, true]);
      AppearanceFixture.expectPixels(settled?.bottom ?? Number.NaN, picker().getBoundingClientRect().top);
      AppearanceFixture.expectPixels(first?.top ?? 0, settled?.top ?? Number.NaN);
      AppearanceFixture.expectPixels(first?.height ?? 0, settled?.height ?? Number.NaN);
      AppearanceFixture.expectPixels(first?.left ?? 0, settled?.left ?? Number.NaN);
      await userEvent.keyboard("{Escape}");
    });

  it("reaches every row of the picker from the keyboard, opening at its checked model, Right opening the provider's submenu at its checked row and Left closing it back to its row", async () => {
    new TeammateFixture(context);
    await prepare();
    await render();
    await ready();
    const press = async (name: string): Promise<void> => {
      await userEvent.keyboard(`{${name}}`);
      await fixture.whenStable();
    };
    const focused = (): string | undefined => document.activeElement?.querySelector(".nol-menu-item-label")?.textContent?.trim();

    picker().focus();
    await press("Enter");
    await Wait.until(() => expect(focused()).toBe("gpt-5"));
    const reached = [focused()];
    for (let step = 0; step < 4; step++) {
      await press("ArrowDown");
      reached.push(focused());
    }
    expect(reached).toEqual(["gpt-5", "gpt-5-mini", "Medium", "High", Resources.formatMakeDefault("Alice")]);
    await press("ArrowDown");
    await Wait.until(() => expect(focused()).toBe("Work · Codex"));
    await press("ArrowRight");
    await Wait.until(() => expect(focused()).toBe("Work · This computer"));
    expect(document.querySelectorAll("nol-menu")).toHaveLength(2);
    await press("ArrowLeft");
    await Wait.until(() => expect(focused()).toBe("Work · Codex"));
    expect(document.querySelectorAll("nol-menu")).toHaveLength(1);
    for (let step = 0; step < 4; step++)
      await press("ArrowUp");
    await Wait.until(() => expect(focused()).toBe("gpt-5-mini"));
    await press("Enter");
    await Wait.until(() => expect(chosen()?.model).toBe("gpt-5-mini"));
    expect(document.querySelectorAll("nol-menu")).toHaveLength(0);
  });

  it("keeps the model and its effort when another provider's catalog still offers them", async () => {
    const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]);
    answering("gpt-5", "high");
    await prepare();
    await render();
    await ready();

    await chooseProvider("Personal · This computer");
    await ready();

    expect(summary()).toContain("Alice · gpt-5 · High · Codex · Personal · This computer");
  });

  it("names the effort levels as the provider does, tags and checks the model's default while none is chosen and sends none, keeps a level when the same model is chosen again, and starts another model at its default", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", ["low", "high"], true, null, true, "high", { high: "Deep" }),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", ["low", "medium"], false, null, true)
    ])).answer(MethodName.MessageSend, answered);
    answeringInChat(new ChatMemberSettings("gpt-5-mini", "low"));
    await prepare();
    await render();
    const effortMenu = (): HTMLElement[] => rowsOf("efforts");
    const tags = (): (string | null)[] => effortMenu().map(t => t.querySelector(".nol-menu-item-tag")?.textContent?.trim() ?? null);
    const checked = (): string[] => effortMenu().filter(t => t.getAttribute("aria-checked") === "true").map(t => Required.of(Required.of(t.querySelector(".nol-menu-item-label")).textContent).trim());

    await choose("GPT-5");
    await ready();
    expect(chosen()?.effort).toBeNull();
    await choose();
    expect(buttonLabel()).toBe("@Alice · GPT-5 · Deep");
    expect(effortMenu().map(t => Required.of(Required.of(t.querySelector(".nol-menu-item-label")).textContent).trim())).toEqual(["Low", "Deep"]);
    expect(checked()).toEqual(["Deep"]);
    expect(tags()).toEqual([null, Resources.recommendedEffortTag]);
    await close();

    await type("hello");
    Required.of(root().querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(chosen()?.effort ?? null).toBeNull();
    await choose("Low");
    await choose("GPT-5");
    await ready();
    expect(chosen()?.effort).toBe("low");

    await choose("GPT-5 Mini");
    await ready();
    await choose();
    expect(buttonLabel()).toBe(`@Alice · GPT-5 Mini · ${Resources.modelDefaultEffort}`);
    expect(checked()).toEqual([]);
    expect(tags()).toEqual([null, null]);
  });

  it("sends the chat's chosen speed with its turn, and starts another model at its default speed", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true, null, {}, [new ProviderSpeed("priority", "Fast")], null),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", null, false, null, true)
    ])).answer(MethodName.MessageSend, answered);
    answeringInChat(new ChatMemberSettings("gpt-5", null, "priority"));
    await prepare();
    await render();
    await ready();

    await type("hello");
    Required.of(root().querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(chosen()?.speed ?? null).toBe("priority");
    await choose("GPT-5 Mini");
    await ready();
    expect([chosen()?.model, chosen()?.speed]).toEqual(["gpt-5-mini", null]);
  });

  it("offers Claude's fast mode as a speed column under Effort beside Standard, keeps it with the chat, and says why it can't serve with the provider's reason", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true, null, {}, [new ProviderSpeed("standard", "Standard"), new ProviderSpeed("fast", "Fast")], "standard"),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", null, false, null, true)
    ]));
    answering("gpt-5");
    await prepare();
    await render();
    const rows = (): string[][] => rowsOf("speeds").map(t => [labelOf(t), String(t.getAttribute("aria-checked"))]);
    const note = (): string | undefined => document.querySelector(".nol-teamrun-speed-note .nol-menu-item-label")?.textContent?.trim();

    await choose();
    expect(rows()).toEqual([["Standard", "true"], ["Fast", "false"]]);
    const effort = document.querySelector(".nol-teamrun-composer-efforts");
    const speed = document.querySelector(".nol-teamrun-composer-speeds");
    expect([effort, speed?.parentElement?.classList.contains("nol-teamrun-composer-column")]).toEqual([null, true]);
    await click(item("Fast"));
    await ready();
    expect(chosen()?.speed).toBe("fast");
    if (!Object.isNull(document.querySelector("nol-menu")))
      await close();
    const reply = new Message("r9", "c1", 9, MessageAuthor.Provider, "m1", MessageStatus.Running, [], new Provenance("a1",
      new RequestedSettings("codex", "gpt-5", null, "fast"), new ObservedSettings("codex", "gpt-5", null, null, false, null, "extra_usage_disabled"), "s1", false),
      SampleData.timestamp, SampleData.timestamp, null, [], "alice", "Alice");
    context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());
    await reopen();
    expect(rows())
      .toEqual([["Standard", "false"], ["Fast", "true"], ["Fast mode needs usage credits, which are turned off. Replies run at standard speed.", "null"]]);
    expect(note()).toBe("Fast mode needs usage credits, which are turned off. Replies run at standard speed.");
    await close();
    await choose("Standard");
    await ready();
    expect(chosen()?.speed).toBe("standard");
    if (!Object.isNull(document.querySelector("nol-menu")))
      await close();
    await choose("GPT-5 Mini");
    await reopen();
    expect(document.querySelector(".nol-teamrun-composer-speeds")).toBeNull();
  });

  it("offers Codex's service tiers as a speed column by their own names and descriptions, with the model's default checked while none is chosen", async () => {
    const tiers = [new ProviderSpeed("priority", "Fast", "Faster replies at a higher cost."), new ProviderSpeed("flex", "Flex", "Slower replies at a lower cost.")];
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true, null, {}, tiers, null),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", null, false, null, true, null, {}, tiers, "priority")
    ]));
    answering("gpt-5");
    await prepare();
    await render();
    const rows = (): string[][] => rowsOf("speeds").map(t => [labelOf(t), t.querySelector(".nol-menu-item-description")?.textContent?.trim() ?? "",
      String(t.getAttribute("aria-checked"))]);

    await choose();
    expect(rows())
      .toEqual([[Resources.modelDefaultSpeed, "", "true"], ["Fast", "Faster replies at a higher cost.", "false"], ["Flex", "Slower replies at a lower cost.", "false"]]);
    await click(item("Flex"));
    await ready();
    expect(chosen()?.speed).toBe("flex");
    if (!Object.isNull(document.querySelector("nol-menu")))
      await close();
    const reply = new Message("r9", "c1", 9, MessageAuthor.Provider, "m1", MessageStatus.Running, [], new Provenance("a1",
      new RequestedSettings("codex", "gpt-5", null, "flex"), new ObservedSettings("codex", "gpt-5", null, null, false, "priority", "tier_not_served"), "s1", false),
      SampleData.timestamp, SampleData.timestamp, null, [], "alice", "Alice");
    context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());
    await reopen();
    expect(document.querySelector(".nol-teamrun-speed-note .nol-menu-item-label")?.textContent?.trim())
      .toBe("The provider served another speed. Replies run at Fast speed.");
    await close();
    await choose("GPT-5 Mini");
    await reopen();
    expect(rows().map(t => t[2])).toEqual(["true", "false"]);
  });

  it("sets the named teammate's model and effort for this chat only, keeping its effort when the same model is chosen again, and makes them its default on request", async () => {
    const data = new TeammateFixture(context);
    const store = await prepare();
    await render();
    const picked = (model: string, effort: string | null): object => ({ chatId: "c1", teammateId: "alice", settings: { model, effort, speed: null } });

    await choose("gpt-5-mini");
    await Wait.until(() => expect(chatSettings()).toEqual([picked("gpt-5-mini", null)]));
    await choose("Medium");
    await Wait.until(() => expect(chatSettings()).toEqual([picked("gpt-5-mini", null), picked("gpt-5-mini", "medium")]));
    await Wait.until(() => expect(summary()).toContain("Alice · gpt-5-mini · Medium · Codex · Work · This computer"));

    expect([context.count(MethodName.TeammateUpdate), store.teammate("alice")?.model, store.teammate("alice")?.effort])
      .toEqual([0, "gpt-5", "high"]);
    await choose("gpt-5-mini");
    await choose("Medium");
    expect(chatSettings()).toHaveLength(2);
    await choose();
    expect(item(Resources.formatMakeDefault("Alice")).getAttribute("aria-disabled")).not.toBe("true");
    await click(item(Resources.formatMakeDefault("Alice")));
    await Wait.until(() => expect(chatSettings()).toHaveLength(3));
    expect([context.parametersOf(MethodName.TeammateUpdate), chatSettings()[2], data.members.find(t => t.teammateId === "alice")?.settings])
      .toEqual([{ teammateId: "alice", model: "gpt-5-mini", effort: "medium", expectedProviderId: "a1" }, { chatId: "c1", teammateId: "alice", settings: null }, null]);
    await Wait.until(() => expect(store.teammate("alice")?.effort).toBe("medium"));
    expect(summary()).toContain("Alice · gpt-5-mini · Medium");
    await store.removeMember("c1", "alice");
    await Wait.until(() => expect(answerer()).toBeNull());
    await Wait.until(() => expect(summary()).toContain(Resources.chooseResponderLabel));
    expect(data.members).toEqual([]);
  });

  it("leaves the effort and speed to a model that lacks the teammate's own, and lets Model default stand over its own speed", async () => {
    const data = new TeammateFixture(context);
    data.teammates = [new Teammate("alice", "Alice", "Review", "a1", Harness.Provider, "gpt-5", "max", "t", "t", "fast")];
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", ["low", "max"], true, null, true, "low", {}, [new ProviderSpeed("fast", "Fast")]),
      new ProviderModel("gpt-5-mini", "GPT-5 mini", "", ["low", "medium"], false, null, true, "medium", {}, [new ProviderSpeed("quick", "Quick")]),
      new ProviderModel("gpt-5-nano", "GPT-5 nano", "", [], false, null, true)]));
    await prepare();
    await render();
    const defaults = { usesDefaultEffort: true, usesDefaultSpeed: true };
    const picked: object[] = [];

    for (const [label, settings] of new Map<string, object | null>([
      ["GPT-5 nano", { model: "gpt-5-nano", effort: null, speed: null, ...defaults }],
      ["GPT-5 mini", { model: "gpt-5-mini", effort: null, speed: null, ...defaults }],
      ["Quick", { model: "gpt-5-mini", effort: null, speed: "quick", usesDefaultEffort: true }],
      [Resources.modelDefaultSpeed, { model: "gpt-5-mini", effort: null, speed: null, ...defaults }],
      ["Low", { model: "gpt-5-mini", effort: "low", speed: null, usesDefaultSpeed: true }],
      ["GPT-5", null]])) {
      await choose(label);
      picked.push({ chatId: "c1", teammateId: "alice", settings });
      await Wait.until(() => expect(chatSettings()).toEqual(picked));
    }
    await choose(Resources.modelDefaultSpeed);

    await Wait.until(() => expect(chatSettings().at(-1))
      .toEqual({ chatId: "c1", teammateId: "alice", settings: { model: "gpt-5", effort: "max", speed: null, usesDefaultSpeed: true } }));
  });

  it("keeps the chat's own model for its teammate when making them its default fails", async () => {
    new TeammateFixture(context);
    await prepare();
    await render();
    await choose("gpt-5-mini");
    await Wait.until(() => expect(chatSettings()).toHaveLength(1));
    context.fail(MethodName.TeammateUpdate, "Refused");

    await choose();
    await click(item(Resources.formatMakeDefault("Alice")));

    await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).at(-1)?.title).toBe(Resources.chatActionTitles[ChatAction.SaveTeammate]));
    await fixture.whenStable();
    expect([context.count(MethodName.TeammateUpdate), chatSettings(), summary()?.includes("Alice · gpt-5-mini")])
      .toEqual([1, [{ chatId: "c1", teammateId: "alice", settings: { model: "gpt-5-mini", effort: null, speed: null } }], true]);
  });

  it("sets nothing for the chat when its teammate's own model and effort are chosen again, and clears what the chat chose", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false, null, new ChatMemberSettings("gpt-5-mini", null))];
    await prepare();
    await render();
    await ready();
    expect(buttonLabel()).toBe("@Alice · gpt-5-mini · High");

    await choose("gpt-5");

    await Wait.until(() => expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: null }]));
    await Wait.until(() => expect(buttonLabel()).toBe("@Alice · gpt-5 · High"));
    expect(context.count(MethodName.TeammateUpdate)).toBe(0);
  });

  it("shows the teammate's own model and effort where the chat chose only another one, and keeps them when the chat's choice becomes its default", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false, null, new ChatMemberSettings(null, null, "fast"))];
    const store = await prepare();
    await render();
    await ready();
    expect(buttonLabel()).toBe("@Alice · gpt-5 · High");

    await store.setMemberSettings("c1", "alice", new ChatMemberSettings(null, "medium"));
    await Wait.until(() => expect(buttonLabel()).toBe("@Alice · gpt-5 · Medium"));
    await choose();
    await click(item(Resources.formatMakeDefault("Alice")));

    await Wait.until(() => expect(context.parametersOf(MethodName.TeammateUpdate)).toMatchObject({ teammateId: "alice", effort: "medium" }));
    expect([store.teammate("alice")?.model, store.teammate("alice")?.effort]).toEqual(["gpt-5", "medium"]);
  });

  it("drops a teammate removed from the chat an opened project sets aside on screen as that chat's responder", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false), new ChatMember("c3", "bob", "t", null, false)];
    context.answer(MethodName.ChatListMembers, t => data.members.filter(u => u.chatId === ChatIdParams.fromJson(t).chatId).map(u => u.toJson()))
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p2"
        ? [new Chat("c3", "p2", "Third", SampleData.timestamp, SampleData.timestamp).toJson()] : [SampleData.conversation.toJson()])
      .answer(MethodName.ProjectOpen, () => SampleData.otherProject.toJson());
    const store = await prepare();
    await store.conversationInView("c1");
    await render();
    await ready();
    expect(summary()).toContain("Alice");

    await store.openProject(SampleData.otherProject.rootPath);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c3"));
    await store.removeMember("c1", "alice");
    await Wait.until(() => expect(answerer()).toBeNull());
    await ready();

    expect(store.screenConversationId()).toBe("c1");
    await Wait.until(() => expect(summary()).not.toContain("Alice"));
    expect(data.members.map(t => t.teammateId)).toEqual(["bob"]);
  });

  it("keeps a member chosen as the responder while its chat comes back on screen and its members still load", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false)];
    context.answer(MethodName.ChatListMembers, t => data.members.filter(u => u.chatId === ChatIdParams.fromJson(t).chatId).map(u => u.toJson()))
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1"
        ? [SampleData.conversation.toJson(), new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp).toJson()] : []);
    const store = await prepare();
    await render();
    await ready();
    await store.selectConversation("c2");
    const held = new DeferredResponse();
    context.answer(MethodName.ChatListMembers, () => held.promise);

    const selected = store.selectConversation("c1");
    await Wait.until(() => expect(store.screenConversationId()).toBe("c1"));
    await fixture.whenStable();
    const during = [store.areMembersLoaded("c1"), answerer()];
    held.resolve(data.members.map(t => t.toJson()));
    await selected;
    await fixture.whenStable();

    expect([during, [store.areMembersLoaded("c1"), answerer()]]).toEqual([[false, "alice"], [true, "alice"]]);
  });

  it("names a chosen or served speed the provider gives no name by its id", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true, null, {}, [new ProviderSpeed("priority", "Fast"), new ProviderSpeed("flex")], null)]));
    answering("gpt-5", null, "a1", "flex");
    await prepare();
    await render();
    await ready();

    await choose();

    expect(rowsOf("speeds").filter(t => t.getAttribute("aria-checked") === "true").map(labelOf)).toEqual([Resources.formatEffort("flex")]);
    const reply = new Message("r9", "c1", 9, MessageAuthor.Provider, "m1", MessageStatus.Running, [], new Provenance("a1",
      new RequestedSettings("codex", "gpt-5", null, "flex"), new ObservedSettings("codex", "gpt-5", null, null, false, "turbo", "tier_not_served"), "s1", false),
      SampleData.timestamp, SampleData.timestamp, null, [], "alice", "Alice");
    context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());
    await reopen();
    expect(document.querySelector(".nol-teamrun-speed-note .nol-menu-item-label")?.textContent?.trim())
      .toBe(Resources.formatSpeedUnavailable("tier_not_served", Resources.formatEffort("turbo")));
  });

  it("names the named teammate's speed by its id when its model no longer lists it", async () => {
    const data = new TeammateFixture(context);
    data.teammates = [new Teammate("alice", "Alice", "Review", "a1", Harness.Provider, "gpt-5", "high", "t", "t", "turbo")];
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true, null, {}, [new ProviderSpeed("priority", "Fast")], null)]));
    await prepare();
    await render();
    await ready();

    await choose();

    expect(rowsOf("speeds").filter(t => t.getAttribute("aria-checked") === "true").map(labelOf))
      .toEqual([Resources.formatUnlisted(Resources.formatEffort("turbo"))]);
  });

  it("sets the named teammate's speed for this chat from its Speed column without changing the default responder's speed or the teammate", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true, null, {}, [new ProviderSpeed("standard", "Standard"), new ProviderSpeed("fast", "Fast")], "standard")]));
    await prepare();
    await render();

    await choose("Fast");

    await Wait.until(() => expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: { model: "gpt-5", effort: "high", speed: "fast" } }]));
    expect([chosen()?.speed, context.count(MethodName.TeammateUpdate)]).toEqual(["fast", 0]);
  });

  it("keeps the named teammate's chosen mode in the chat when its speed changes there", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false).withMode("plan")];
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true, null, {}, [new ProviderSpeed("standard", "Standard"), new ProviderSpeed("fast", "Fast")], "standard")]));
    await prepare();
    await render();

    await choose("Fast");

    await Wait.until(() => expect(data.members[0]?.settings?.speed).toBe("fast"));
    expect([data.members[0]?.mode, context.count(MethodName.TeammateUpdate)]).toEqual(["plan", 0]);
  });

  it("opens the provider's permission modes from the permission button, under the provider's name, by their names and descriptions, with the default tagged and checked", async () => {
    withModes();
    answering("gpt-5");
    await prepare();
    await render();
    await ready();

    expect([modeLabel(), access().querySelector(".nol-teamrun-composer-glyph")?.textContent?.trim(), access().getAttribute("aria-label"), access().disabled])
      .toEqual(["Default", Resources.permissionsGlyph, Resources.formatChatPermissions("Default"), false]);
    await click(access());
    const menu = Required.of(document.querySelector("nol-menu"));
    expect([menu.getAttribute("aria-label"), menu.querySelector(".nol-menu-label")?.textContent?.trim()])
      .toEqual([Resources.chatPermissionsLabel, Resources.formatChatPermissionsOf("Codex")]);
    expect(modeRows())
      .toEqual([["Default", Required.of(modes[0]).description, Resources.formatOwnDefaultMode("Alice"), "", "true"], ["Read Only", Required.of(modes[1]).description, "", "", "false"],
      ["Full Access", Required.of(modes[2]).description, "", Resources.unrestrictedModeGlyph, "false"], [Resources.formatChangeDefaultMode("Alice"), Resources.toolsFollowMode, "", "", "null"]]);
    await click(access());

    await choose();
    expect(labels()).not.toContain(Resources.permissionsLabel);
    expect(labels()).not.toContain(Resources.chatPermissionsLabel);
  });

  describe("with /logout", () => {
    const signingOut = new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile, true);
    const failure = (): string | undefined => root().querySelector(".nol-teamrun-composer-sign-out-failure")?.textContent?.trim();
    const inTerminal = new ProviderKind("codex", "Codex", true, false, null, new ProviderProfile("CODEX_HOME", null, "D:\\profiles\\codex", "codex"),
      false, "/logout");
    const start = async (configure: () => void = () => undefined): Promise<void> => {
      context.answer(MethodName.ProviderKindList, () => [signingOut.toJson(), SampleData.claude.toJson()])
        .answer(MethodName.ProviderSignOut, () => SampleData.provider.withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null).toJson())
        .answer(MethodName.MessageSend, answered);
      configure();
      await prepare();
      await render();
    };
    const byCommand = new ProviderKind("codex", "Codex", true, false, null, new ProviderProfile("CODEX_HOME", null, "D:\\profiles\\codex"),
      false, "codex logout", true);
    const startInTerminal = async (terminals: FakeTerminalLauncher, checked: AuthStatus, kind: ProviderKind = inTerminal): Promise<ChatStoreService> => {
      context.answer(MethodName.ProviderKindList, () => [kind.toJson(), SampleData.claude.toJson()])
        .answer(MethodName.ProviderCheck, () => SampleData.provider.withCheck(checked, null, "1.0", SampleData.timestamp, null).toJson())
        .answer(MethodName.MessageSend, answered);
      answering("gpt-5");
      const store = await prepare(terminals);
      await render();
      return store;
    };
    const confirmLogout = async (): Promise<void> => {
      await type("/logout");
      await send();
      await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));
      await answerConfirm(".nol-teamrun-confirm");
    };

    it("asks to sign the chat's provider out for /logout alone, as the Providers page does, sends nothing, signs it out once confirmed and says so",
      async () => {
        await start();

        await type(" /Logout ");
        await send();
        await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));

        expect(document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim()).toBe(Resources.formatSignOut("Work", "Codex"));
        expect(context.count(MethodName.ProviderSignOut)).toBe(0);
        await answerConfirm(".nol-teamrun-confirm");
        await Wait.until(() => expect(note()).toBe(Resources.formatSignedOut("Work")));
        expect(ProviderIdParams.fromJson(context.parametersOf(MethodName.ProviderSignOut)).providerId).toBe("a1");
        expect([sent(), box().value, failure()]).toEqual([[], "", undefined]);
      });

    it("takes the line about a sign-out away when the box moves to another chat", async () => {
      await start(() => context.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson()]));
      await type("/logout");
      await send();
      await Wait.until(() => expect(failure()).toBe(Resources.logoutUnavailable));

      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();

      expect([note(), failure()]).toEqual([undefined, undefined]);
    });

    it.each([
      { name: "ends", end: (reply: DeferredResponse): void => reply.resolve(
        SampleData.provider.withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null).toJson()) },
      { name: "fails", end: (reply: DeferredResponse): void => reply.reject(new RuntimeRequestException(FailureCode.Internal, "Still signed in.")) }
    ])("says nothing in another chat when a sign-out $name after the box moved there", async ({ end }) => {
      const reply = new DeferredResponse();
      await start(() => context.answer(MethodName.ProviderSignOut, () => reply.promise));
      await confirmLogout();
      await Wait.until(() => expect(context.count(MethodName.ProviderSignOut)).toBe(1));
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();

      end(reply);
      await reply.promise.catch(() => undefined);
      await fixture.whenStable();

      expect([note(), failure()]).toEqual([undefined, undefined]);
    });

    it("keeps /logout in the box and signs nothing out when the person cancels", async () => {
      await start();

      await type("/logout");
      await send();
      await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));
      await answerConfirm(".nol-teamrun-cancel");

      expect([context.count(MethodName.ProviderSignOut), sent(), box().value, note(), failure()]).toEqual([0, [], "/logout", undefined, undefined]);
    });

    it("shows in the chat why a confirmed sign-out failed", async () => {
      await start(() => context.fail(MethodName.ProviderSignOut, "\"Work\" is still signed in after signing out: its tool keeps another sign-in."));

      await type("/logout");
      await send();
      await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));
      await answerConfirm(".nol-teamrun-confirm");

      await Wait.until(() => expect(failure()).toBe("\"Work\" is still signed in after signing out: its tool keeps another sign-in."));
      expect([note(), sent()]).toEqual([undefined, []]);
    });

    it("sends /logout with other text as a message, asking nothing", async () => {
      await start();

      await type("/logout now");
      await send();

      await Wait.until(() => expect(sent().map(t => t.text)).toEqual(["/logout now"]));
      expect([confirmTitle(), context.count(MethodName.ProviderSignOut)]).toEqual([undefined, 0]);
    });

    it("sends /logout with an attachment as a message, asking nothing", async () => {
      await start();

      await type("/logout");
      await pick([new File(["hello"], "notes.txt", { type: "text/plain" })]);
      await send();

      await Wait.until(() => expect(sent().map(t => [t.text, t.attachments.length])).toEqual([["/logout", 1]]));
      expect([confirmTitle(), context.count(MethodName.ProviderSignOut)]).toEqual([undefined, 0]);
    });

    it("signs out the provider of the teammate who answers the chat, not the first one", async () => {
      const studio = new Provider("a2", "codex", "Studio", "D:\\profiles\\studio", AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, null, SampleData.timestamp);
      new TeammateFixture(context).teammates = [new Teammate("alice", "Alice", null, "a2", Harness.Provider, null, null, "t", "t")];
      await start(() => context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), studio.toJson()]));

      await type("/logout");
      await send();
      await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));

      expect(document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim()).toBe(Resources.formatSignOut("Studio", "Codex"));
      await answerConfirm(".nol-teamrun-confirm");
      await Wait.until(() => expect(note()).toBe(Resources.formatSignedOut("Studio")));
      expect([ProviderIdParams.fromJson(context.parametersOf(MethodName.ProviderSignOut)).providerId, sent()]).toEqual(["a2", []]);
    });

    it("signs out the provider of the teammate a /logout names, as a bare /logout in that teammate's chat does, and sends nothing", async () => {
      const studio = new Provider("a2", "codex", "Studio", "D:\\profiles\\studio", AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, null, SampleData.timestamp);
      new TeammateFixture(context).teammates = [new Teammate("alice", "Alice", null, "a2", Harness.Provider, null, null, "t", "t")];
      await start(() => context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), studio.toJson()]));

      await type("@Alice /logout");
      await send();
      await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));

      expect(document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim()).toBe(Resources.formatSignOut("Studio", "Codex"));
      await answerConfirm(".nol-teamrun-confirm");
      await Wait.until(() => expect(note()).toBe(Resources.formatSignedOut("Studio")));
      expect([ProviderIdParams.fromJson(context.parametersOf(MethodName.ProviderSignOut)).providerId, sent(), box().value]).toEqual(["a2", [], ""]);
    });

    it("sends a /logout that names a teammate with other text as a message, asking nothing", async () => {
      new TeammateFixture(context).teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, null, null, "t", "t")];
      await start();

      await type("@Alice /logout now");
      await send();

      await Wait.until(() => expect(sent().map(t => [t.text, t.mentionedTeammateIds])).toEqual([["@Alice /logout now", ["alice"]]]));
      expect([confirmTitle(), context.count(MethodName.ProviderSignOut)]).toEqual([undefined, 0]);
    });

    it("signs out a provider whose tool signs out only in its own session through the Providers page's terminal, and says so once the tool ends signed out",
      async () => {
        const terminals = new FakeTerminalLauncher();
        await startInTerminal(terminals, AuthStatus.LoggedOut);

        await type("/logout");
        await send();
        await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));
        expect(document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim())
          .toBe(Resources.formatSignOutInTool("Work", "Codex", "/logout", "D:\\profiles\\codex"));
        await answerConfirm(".nol-teamrun-confirm");
        await Wait.until(() => expect(terminals.launches).toHaveLength(1));
        await fixture.whenStable();

        expect(note()).toBeUndefined();
        terminals.endCommand(0, 0);
        await Wait.until(() => expect(note()).toBe(Resources.formatSignedOut("Work")));
        expect([context.count(MethodName.ProviderSignOut), terminals.closes, sent(), box().value, failure()]).toEqual([0, [0], [], "", undefined]);
      });

    it("signs out a provider whose kind signs out with its own command once the command ends without an error, whatever the check then finds", async () => {
      const terminals = new FakeTerminalLauncher();
      await startInTerminal(terminals, AuthStatus.LoggedIn, byCommand);

      await type("/logout");
      await send();
      await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));
      expect(document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim())
        .toBe(Resources.formatSignOutByCommand("Work", "Codex", "codex logout", "D:\\profiles\\codex"));
      await answerConfirm(".nol-teamrun-confirm");
      await Wait.until(() => expect(terminals.launches).toHaveLength(1));
      terminals.endCommand(0, 0);

      await Wait.until(() => expect(note()).toBe(Resources.formatSignedOut("Work")));
      expect([terminals.launches[0]?.request.command, terminals.launches[0]?.request.notice, terminals.closes, failure()])
        .toEqual(["codex logout", Resources.terminalSignOutCommandNotice, [0], undefined]);
    });

    it("says TeamRun couldn't tell whether a sign-out with its own command finished when its terminal closes without the command's exit code", async () => {
      const terminals = new FakeTerminalLauncher();
      await startInTerminal(terminals, AuthStatus.LoggedIn, byCommand);

      await confirmLogout();
      await Wait.until(() => expect(terminals.launches).toHaveLength(1));
      terminals.end(0);

      await Wait.until(() => expect(note()).toBe(Resources.formatSignOutUnknown("Work")));
      expect([terminals.closes, failure(), sent()]).toEqual([[], undefined, []]);
    });

    it("says the provider is still signed in when its terminal sign-out is stopped", async () => {
      const terminals = new FakeTerminalLauncher();
      const store = await startInTerminal(terminals, AuthStatus.LoggedIn);

      await confirmLogout();
      await Wait.until(() => expect(terminals.launches).toHaveLength(1));
      await store.stopTerminalSignOut("a1");

      await Wait.until(() => expect(note()).toBe(Resources.formatStillSignedIn("Work")));
      expect([terminals.closes, failure(), sent()]).toEqual([[0], undefined, []]);
    });

    it("follows a terminal sign-out already running for the provider, rather than saying at once that it's still signed in", async () => {
      const terminals = new FakeTerminalLauncher();
      const store = await startInTerminal(terminals, AuthStatus.LoggedOut);
      const running = store.signOutInTerminal("a1");
      await Wait.until(() => expect(terminals.launches).toHaveLength(1));

      await confirmLogout();
      await fixture.whenStable();

      expect(note()).toBeUndefined();
      terminals.endCommand(0, 0);
      await running;
      await Wait.until(() => expect(note()).toBe(Resources.formatSignedOut("Work")));
      expect(terminals.launches).toHaveLength(1);
    });

    it("says nothing was signed out, and sends nothing, when the chat's provider can't sign out from TeamRun", async () => {
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()]).answer(MethodName.MessageSend, answered);
      answering("gpt-5");
      await prepare();
      await render();

      await type("/logout");
      await send();

      await Wait.until(() => expect(failure()).toBe(Resources.logoutUnavailable));
      expect([confirmTitle(), sent(), box().value]).toEqual([undefined, [], "/logout"]);
    });
  });

  describe("flags for the person", () => {
    const branch = SampleFlags.of("f1", "Which branch should I release from?");
    const price = SampleFlags.of("f2", "The price page needs your words.", "bob");
    const line = (): string | undefined => root().querySelector("nol-teamrun-person-flags .line")?.textContent?.trim();
    const button = (name: string): HTMLButtonElement => Required.of(root().querySelector<HTMLButtonElement>(`nol-teamrun-person-flags .${name}`));
    const answering = (): string[] => sent().map(t => t.answeredFlagIds.join(","));
    const open = (): void => {
      fixture = TestBed.createComponent(ComposerComponent);
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
    };
    const put = (text: string): void => {
      box().value = text;
      box().dispatchEvent(new Event("input", { bubbles: true }));
      fixture.detectChanges();
    };
    const done = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.PersonFlagDone))
      .map(t => PersonFlagIdParams.fromJson(t.parameters).flagId);

    const listFlags = (...flags: readonly PersonFlag[]): void => {
      new TeammateFixture(context);
      listAnsweredBy("bob", "bob");
      SampleFlags.listIn(context, ...flags);
      context.answer(MethodName.MessageSend, answered);
    };
    const restart = async (stored: StoredDrafts, ...flags: readonly PersonFlag[]): Promise<StoredDrafts> => startAgain(stored, () => listFlags(...flags));
    const startAgain = async (stored: StoredDrafts, answerFlags: () => void): Promise<StoredDrafts> => {
      await Promise.all([...context.saves].map(t => t()));
      const [text, answeredFlags] = [Required.of(stored.textOf("c1")), stored.flagsOf("c1")];
      TestBed.resetTestingModule();
      ChatStoreService.release(context);
      context = createContext();
      answerFlags();
      const next = new StoredDrafts(context);
      next.store("c1", text, [], answeredFlags);
      await prepare();
      await render();
      await Wait.until(() => expect(box().value).toBe(text));
      return next;
    };

    const listNoFlags = (): void => {
      listFlags();
      context.fail(MethodName.PersonFlagList, "Busy.");
    };

    beforeEach(() => listFlags(price, branch));

    it.each([
      { count: 1, flags: [branch] },
      { count: 2, flags: [price, branch] }
    ])("answers $count flags whose answer was unsent when the app started again", async ({ flags }) => {
      SampleFlags.listIn(context, ...flags);
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      for (const flag of flags.toReversed()) {
        SampleFlags.emitIn(context, "c1", flag);
        await fixture.whenStable();
        await click(button("answer"));
      }

      await restart(stored, ...flags);
      await send();

      await Wait.until(() => expect(answering().map(t => t.split(",").sort().join(","))).toEqual([flags.map(t => t.id).sort().join(",")]));
    });

    it("starts the answer to a flag the person chose to answer on another page, only in that flag's chat", async () => {
      const elsewhere = SampleFlags.of("f9", "Another chat's.", "bob", "c2");
      SampleFlags.listIn(context, price, elsewhere);
      const kept = PersonFlagStoreService.of(context);
      kept.ask(elsewhere);
      await prepare();
      await render();
      expect([box().value, kept.asked()]).toEqual(["", elsewhere]);

      kept.ask(price);
      await fixture.whenStable();

      expect([box().value.includes(`> ${price.line}`), document.activeElement === box(), kept.asked()]).toEqual([true, true, null]);
    });

    it("leaves the message box and its links alone when the flag to answer ends while the draft is restored", async () => {
      SampleFlags.listIn(context, price);
      const kept = PersonFlagStoreService.of(context);
      await Wait.until(() => expect(kept.flags()).toEqual([price]));
      const reading = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => reading.promise);
      await prepare();
      fixture = TestBed.createComponent(ComposerComponent);
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      kept.ask(price);
      fixture.detectChanges();
      expect([kept.asked(), holds()?.split(",").includes(SendHold.ReadsDraft)]).toEqual([price, true]);
      SampleFlags.emitIn(context, "c1");
      reading.resolve(SampleData.draftState(new Draft("c1", "My own words", [], [], 3, SampleData.timestamp)));

      await Wait.until(() => expect(box().value).toBe("My own words"));
      await fixture.whenStable();
      expect([box().value, kept.asked(), kept.answeredIn("c1", box().value)]).toEqual(["My own words", null, []]);
    });

    it("answers after a start neither a flag that has ended nor one whose line was only pasted", async () => {
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      await click(button("answer"));
      await type(`${box().value}\n> ${price.line}`);

      await restart(stored, price);
      await send();

      await Wait.until(() => expect(answering()).toEqual([""]));
      expect(sent()[0]?.text).toContain(`> ${branch.line}`);
    });

    it("still answers the flag when the app starts again a second time after the draft was changed", async () => {
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      await click(button("answer"));

      const next = await restart(stored, branch);
      await type(`${box().value}From main.`);
      await restart(next, branch);
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1"]));
    });

    it("answers no flag after a start whose quote was then taken out and pasted again by hand", async () => {
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      await click(button("answer"));

      await restart(stored, branch);
      const quoted = box().value;
      await type("");
      await type(quoted);
      await send();

      await Wait.until(() => expect(answering()).toEqual([""]));
    });

    it.each([
      { flag: "no flag", others: [] },
      { flag: "another flag with the same line", others: [SampleFlags.of("f4", branch.line, "bob")] }
    ])("answers $flag once another window saved the same text for it while the chat was closed here", async ({ others }) => {
      const answers = SampleFlags.answered(...others);
      listFlags(branch, SampleFlags.of("f4", branch.line, "bob"));
      const stored = new StoredDrafts(context);
      stored.store("c1", `> ${branch.line}\n\n@Alice\n\nFrom main.`, [], SampleFlags.answered(branch));
      await prepare();
      await render();
      await Wait.until(() => expect(box().value).toContain(branch.line));
      const text = box().value;
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      stored.store("c1", text, [], answers);
      fixture.componentRef.setInput("conversationId", "c1");
      await Wait.until(() => expect(box().value).toBe(text));
      await fixture.whenStable();

      await type(`${text} Today.`);
      await Promise.all([...context.saves].map(t => t()));
      const saved = [stored.textOf("c1"), stored.flagsOf("c1")];
      await send();

      await Wait.until(() => expect(answering()).toEqual([others.map(t => t.id).join(",")]));
      expect(saved).toEqual([`${text} Today.`, answers]);
    });

    it.each([
      { when: "both quotes stay", isTaken: false, isPasted: false, flags: [branch, price] },
      { when: "one quote is taken out", isTaken: true, isPasted: false, flags: [price] },
      { when: "one quote is taken out and pasted again by hand", isTaken: true, isPasted: true, flags: [price] }
    ])("sends with an unsent message the flags whose quotes Answer put there, also when the flags can't be read before or after a start, when $when",
      async ({ isTaken, isPasted, flags }) => {
        const quote = `> ${branch.line}\n\n`;
        const text = `${quote}> ${price.line}\n\n@Alice @Bob\n\nFrom main.`;
        const stored = new StoredDrafts(context);
        stored.store("c1", text, [], SampleFlags.answered(branch, price));
        listNoFlags();
        await prepare();
        await render();
        await Wait.until(() => expect(box().value).toBe(text));

        if (isTaken)
          await type(text.replace(quote, String.empty));
        await type(`${isTaken && !isPasted ? text.replace(quote, String.empty) : text} Today.`);
        const typed = box().value;
        const next = await startAgain(stored, listNoFlags);
        await type(`${typed} Please.`);
        await Promise.all([...context.saves].map(t => t()));
        const kept = next.flagsOf("c1");
        await send();

        await Wait.until(() => expect(sent().map(t => t.text)).toEqual([`${typed} Please.`]));
        expect([kept, answering()]).toEqual([SampleFlags.answered(...flags), [flags.map(t => t.id).join(",")]]);
      });

    describe.each([{ where: "in the chat's only tab", isTwice: false }, { where: "in one of the chat's two tabs", isTwice: true }])("$where", ({ isTwice }) => {
      it.each([
        { what: "that was undone", steps: ["delete", "undo"], ids: ["f1", "f2"] },
        { what: "that was undone, redone and undone", steps: ["delete", "undo", "redo", "undo"], ids: ["f1", "f2"] },
        { what: "pasting it by hand was undone and redone", steps: ["delete", "paste", "undo", "redo"], ids: ["f2"] },
        { what: "deleting it once pasted by hand was undone", steps: ["delete", "paste", "delete", "undo"], ids: ["f2"] },
        { what: "pasting it by hand and the cut itself were undone", steps: ["delete", "paste", "undo", "undo"], ids: ["f1", "f2"] }
      ])("answers $ids after a start, though the flags can't be read, when one of two quotes was cut and $what", async ({ steps, ids }) => {
        const quote = `> ${branch.line}\n\n`;
        const text = `${quote}> ${price.line}\n\n@Alice @Bob\n\nFrom main.`;
        const stored = new StoredDrafts(context);
        stored.store("c1", text, [], SampleFlags.answered(branch, price));
        listNoFlags();
        await prepare();
        await render();
        const others = isTwice ? [TestBed.createComponent(ComposerComponent)] : [];
        for (const other of others) {
          other.componentRef.setInput("conversationId", "c1");
          document.body.append(root());
          await other.whenStable();
        }
        const shown = (): readonly string[] =>
          [box(), ...others.map(t => Required.of(PartReads.elementOf(t.nativeElement).querySelector("textarea")))].map(t => t.value);
        await Wait.until(() => expect(new Set(shown())).toEqual(new Set([text])));

        const seen: (readonly string[])[] = [];
        for (const step of steps) {
          box().focus();
          box().setSelectionRange(0, step === "delete" ? quote.length : 0);
          document.execCommand(step === "paste" ? "insertText" : step, false, step === "paste" ? quote : undefined);
          await fixture.whenStable();
          seen.push([...new Set(shown())]);
        }
        await startAgain(stored, listNoFlags);
        await send();

        await Wait.until(() => expect(answering().map(t => t.split(",").sort())).toEqual([ids]));
        expect(seen).toEqual(steps.map((_, index) => [index % 2 === 0 ? text.slice(quote.length) : text]));
      });
    });

    it.each([
      { how: "pressed twice", isLeft: false },
      { how: "pressed once the chat was left and shown again", isLeft: true }
    ])("sends an unsent answer once, for its flag, while the flags are still being read, with Enter $how", async ({ isLeft }) => {
      const stored = new StoredDrafts(context);
      stored.store("c1", `> ${branch.line}\n\n@Alice\n\nFrom main.`, [], SampleFlags.answered(branch));
      stored.store("c2", "Another message");
      context.answer(MethodName.PersonFlagList, () => new DeferredResponse().promise);
      const store = await prepare();
      await render();
      await Wait.until(() => expect(box().value).toContain(branch.line));
      const text = box().value;
      if (isLeft)
        for (const [chatId, draft] of [["c2", "Another message"], ["c1", text]] as const) {
          await store.selectConversation(chatId);
          fixture.componentRef.setInput("conversationId", chatId);
          await Wait.until(() => expect([box().value, sendButton()?.disabled]).toEqual([draft, false]));
        }

      await Wait.until(() => expect(sendButton()?.disabled).toBe(false));
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      if (!isLeft)
        box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await fixture.whenStable();
      await type("Another one");
      await send();

      await Wait.until(() => expect(sent().map(t => [t.chatId, t.text])).toEqual([["c1", text], ["c1", "Another one"]]));
      expect(answering()).toEqual(["f1", ""]);
    });

    it("answers a flag with its line quoted and the name of the teammate who raised it, and sends that flag's id alone with the message", async () => {
      await prepare();
      await render();
      await type("From main.");

      await click(button("answer"));
      const quoted = [box().value, document.activeElement === box()];
      await click(button("answer"));
      const again = box().value;
      await send();

      await Wait.until(() => expect(box().value).toBe(""));
      await type(`> ${branch.line}\n\nAnother matter`);
      await send();

      const text = `> ${branch.line}\n\n@Alice\n\nFrom main.`;
      await Wait.until(() => expect(answering()).toEqual(["f1", ""]));
      expect([quoted, again, sent()[0]?.text, line(), done()]).toEqual([[text, true], text, text, branch.line, []]);
    });

    it("has the folder of files a restore couldn't put back follow its flags like the next one, with the gap only below the last line", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      onTestFinished(() => AppearanceFixture.reset());
      const notices = ["Files not put back", "Files not put back 2"].map(t => SampleNotices.of(t));
      context.answer(MethodName.NotPutBackList, () => new NotPutBackList([]).toJson());
      await prepare();
      await render();
      const boxOf = (selector: string): DOMRect => Required.of(root().querySelector(selector)).getBoundingClientRect();
      const card = ".nol-teamrun-composer-card";
      const alone = boxOf(card).top - boxOf("nol-teamrun-person-flags .row").bottom;

      context.answer(MethodName.NotPutBackList, () => new NotPutBackList(notices).toJson());
      context.emit(EventName.NotPutBackChanged, null);
      await Wait.until(() => expect(root().querySelectorAll("nol-teamrun-not-put-back .row")).toHaveLength(2));
      await fixture.whenStable();

      const rows = [...root().querySelectorAll("nol-teamrun-person-flags .row, nol-teamrun-not-put-back .row")].map(t => t.getBoundingClientRect());
      const gaps = rows.slice(1).map((t, index) => Math.round(t.top - Required.of(rows[index]).bottom));
      expect([gaps, alone > 0]).toEqual([[0, 0], true]);
      AppearanceFixture.expectPixels(boxOf(card).top - Required.of(rows.at(-1)).bottom, alone);
    });

    it("clears the box when Enter comes before the window has redrawn it with the flag's quote", async () => {
      await prepare();
      await render();
      await ready();

      button("answer").click();
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await fixture.whenStable();

      expect([sent()[0]?.text, answering(), box().value, holds()]).toEqual([`> ${branch.line}\n\n@Alice`, ["f1"], "", SendHold.Empty]);
    });

    it("names only the flag it answers when another teammate raised the same line", async () => {
      const same = SampleFlags.of("f4", branch.line, "bob");
      SampleFlags.listIn(context, same, branch);
      await prepare();
      await render();

      await click(button("answer"));
      await send();
      await Wait.until(() => expect(answering()).toEqual(["f1"]));
      SampleFlags.emitIn(context, "c1", same);
      await fixture.whenStable();
      await click(button("answer"));
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1", "f4"]));
      expect(sent().map(t => t.text)).toEqual([`> ${branch.line}\n\n@Alice`, `> ${branch.line}\n\n@Bob`]);
    });

    it("answers two flags from a teammate who doesn't answer the chat, each quote on its own line and the name once after them", async () => {
      const tests = SampleFlags.of("f3", "Should I run the tests first?");
      SampleFlags.listIn(context, tests, price, branch);
      await prepare();
      await render();

      await click(button("answer"));
      await click(button("more"));
      await click(Required.of(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .others .row .answer")));
      await type(`${box().value}Main, after the tests.`);
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1,f3"]));
      expect(sent()[0]?.text).toBe(`> ${branch.line}\n\n> ${tests.line}\n\n@Alice\n\nMain, after the tests.`);
    });

    it("names the teammate whose name the draft only shows inside code", async () => {
      await prepare();
      await render();
      await type("```\n@Alice\n```");

      await click(button("answer"));
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1"]));
      expect(sent()[0]?.text).toBe(`> ${branch.line}\n\n@Alice\n\n\`\`\`\n@Alice\n\`\`\``);
    });

    it("names a teammate whose name has a space once, however many of their flags are answered", async () => {
      const data = new TeammateFixture(context);
      data.teammates.push(data.reviewer);
      const first = SampleFlags.of("f5", "Which tests should run?", "reviewer");
      const second = SampleFlags.of("f6", "Is the change log written?", "reviewer");
      SampleFlags.listIn(context, first, second);
      await prepare();
      await render();

      await click(button("answer"));
      await click(button("more"));
      await click(Required.of(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .others .row .answer")));

      expect(box().value).toBe(`> ${second.line}\n\n> ${first.line}\n\n@Code Reviewer\n\n`);
    });

    it.each([
      new FlagAnswerDraftCase("plain text", "From main."),
      new FlagAnswerDraftCase("a code fence", "```\nnpm test\n```"),
      new FlagAnswerDraftCase("a code fence indented by three spaces", "   ```\nnpm test\n   ```"),
      new FlagAnswerDraftCase("a tilde fence", "~~~\nnpm test\n~~~"),
      new FlagAnswerDraftCase("indented code", "    npm test"),
      new FlagAnswerDraftCase("a quotation", "> first\n> second\n\nMy note"),
      new FlagAnswerDraftCase("a heading", "# Plan\n\nMain."),
      new FlagAnswerDraftCase("an issue number", "#1455 first."),
      new FlagAnswerDraftCase("a list", "- main\n- tests"),
      new FlagAnswerDraftCase("a numbered list", "1. Run the tests\n2. Merge"),
      new FlagAnswerDraftCase("a table", "| Branch |\n| --- |\n| main |")
    ])("puts the flag's quote and then the name on a line of its own above a draft that starts with $kind, and keeps the draft as it is", async ({ draft }) => {
      await prepare();
      await render();
      await type(draft);

      await click(button("answer"));

      expect(box().value).toBe(`> ${branch.line}\n\n@Alice\n\n${draft}`);
    });

    it("leaves the name out when the teammate who raised the flag answers the chat already", async () => {
      await prepare();
      await render();
      await answerAs("Alice");

      await click(button("answer"));

      expect(box().value).toBe(`> ${branch.line}\n\n`);
    });

    it("names the teammate who raised the flag also when they answer the chat, where the draft names another one", async () => {
      await prepare();
      await render();
      await answerAs("Alice");
      await type("@Bob can read it.");

      await click(button("answer"));
      await send();

      await Wait.until(() => expect(sent()).toHaveLength(2));
      expect([sent()[1]?.text, sent()[1]?.mentionedTeammateIds]).toEqual([`> ${branch.line}\n\n@Alice\n\n@Bob can read it.`, ["alice", "bob"]]);
    });

    it("puts the name under a quote with a lone backtick, which hides nothing outside its line, so the answer still goes to the teammate who raised the flag", async () => {
      SampleFlags.listIn(context, SampleFlags.of("f8", "Use `npm test?"));
      await prepare();
      await render();
      await type("Yes.");

      await click(button("answer"));
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f8"]));
      expect([sent()[0]?.text, sent()[0]?.mentionedTeammateIds]).toEqual(["> Use `npm test?\n\n@Alice\n\nYes.", ["alice"]]);
    });

    it("puts a second quote under the first when the draft holds only the quotes Answer put there", async () => {
      const tests = SampleFlags.of("f3", "Should I run the tests first?");
      SampleFlags.listIn(context, tests, price, branch);
      await prepare();
      await render();
      await answerAs("Alice");

      await click(button("answer"));
      await click(button("more"));
      await click(Required.of(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .others .row .answer")));

      expect(box().value).toBe(`> ${branch.line}\n\n> ${tests.line}\n\n`);
    });

    it("answers no flag whose line the person quoted without Answer, or whose quote was taken out before sending", async () => {
      await prepare();
      await render();
      await type(`> ${branch.line}\n\nAnother matter`);
      await send();
      await Wait.until(() => expect(box().value).toBe(""));
      await click(button("answer"));
      await type("@Alice something else");
      await send();

      await Wait.until(() => expect(answering()).toEqual(["", ""]));
    });

    it("answers no flag whose quote was taken out and then pasted again without Answer", async () => {
      await prepare();
      await render();
      await click(button("answer"));
      const quoted = box().value;
      await type("");
      await type(quoted);
      await send();

      await Wait.until(() => expect(answering()).toEqual([""]));
    });

    it("answers no flag whose quote was taken out and pasted again by hand while the unsent message is still read", async () => {
      const stored = new StoredDrafts(context);
      const read = stored.holdRead();
      await prepare();
      open();
      await Wait.until(() => expect(line()).toBe(branch.line));
      button("answer").click();
      fixture.detectChanges();
      const quoted = box().value;
      put("");
      put(quoted);

      read.resolve(null);
      await fixture.whenStable();
      await send();

      await Wait.until(() => expect(answering()).toEqual([""]));
      expect(sent()[0]?.text).toBe(quoted.trim());
    });

    it("answers the flag quoted in an unsent message that is still read and the one answered meanwhile", async () => {
      const tests = SampleFlags.of("f3", "Should I run the tests first?");
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      await click(button("answer"));
      const text = box().value;
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      await Wait.until(() => expect(stored.textOf("c1")).toBe(text));
      SampleFlags.emitIn(context, "c1", branch, tests);
      const read = stored.holdRead();
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      button("answer").click();

      read.resolve(null);
      await Wait.until(() => expect(box().value.startsWith(text.trimEnd())).toBe(true));
      await fixture.whenStable();
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1,f3"]));
    });

    it.each([new DraftCase("cut", null), new DraftCase("cut and pasted by hand", "again")])("answers only the flag quoted in an unsent message that is still read when the same line of another flag, answered meanwhile, is $when", async ({ kept }) => {
      const same = SampleFlags.of("f4", branch.line, "bob");
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      await click(button("answer"));
      const text = box().value;
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      await Wait.until(() => expect(stored.textOf("c1")).toBe(text));
      SampleFlags.emitIn(context, "c1", branch, same);
      const read = stored.holdRead();
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      button("answer").click();
      fixture.detectChanges();
      const quoted = box().value;
      put("");
      if (!Object.isNull(kept))
        put(quoted);

      read.resolve(null);
      await Wait.until(() => expect(box().value.startsWith(text.trimEnd())).toBe(true));
      await fixture.whenStable();
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1"]));
      expect(quoted).toContain(branch.line);
    });

    it.each([new DraftCase("fails", "f1,f3"), new DraftCase("goes out", "f3")])("answers a flag quoted in the chat's other tab while a message with another one is sent, when that send $when", async ({ when, kept }) => {
      const tests = SampleFlags.of("f3", "Should I run the tests first?");
      const sending = new DeferredResponse();
      new StoredDrafts(context);
      await prepare();
      await render();
      const other = TestBed.createComponent(ComposerComponent);
      other.componentRef.setInput("conversationId", "c1");
      document.body.append(root());
      await other.whenStable();
      context.answer(MethodName.MessageSend, () => sending.promise);
      await click(button("answer"));
      await send();
      await Wait.until(() => expect(sent().length).toBe(1));
      SampleFlags.emitIn(context, "c1", branch, tests);
      await other.whenStable();
      Required.of(PartReads.elementOf(other.nativeElement).querySelector<HTMLButtonElement>("nol-teamrun-person-flags .answer")).click();
      await other.whenStable();

      if (when === "fails")
        sending.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
      else
        sending.resolve(answered());
      await Wait.until(() => expect(box().value).toContain(tests.line));
      context.answer(MethodName.MessageSend, answered);
      await send();

      await Wait.until(() => expect(answering().map(t => t.split(",").sort().join(","))).toEqual(["f1", kept]));
    });

    it("answers the flag quoted in a message that waited for the models", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await click(button("answer"));
      await key("Enter");
      const during = [box().readOnly, sent().length];
      reading.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)]));

      await Wait.until(() => expect(answering()).toEqual(["f1"]));
      expect(during).toEqual([true, 0]);
    });

    it("still answers the flag when the message goes on the second try", async () => {
      await prepare();
      await render();
      context.fail(MethodName.MessageSend, "Busy.");
      await click(button("answer"));
      await send();
      await Wait.until(() => expect(context.count(MethodName.MessageSend)).toBe(1));
      await fixture.whenStable();
      context.answer(MethodName.MessageSend, answered);
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1", "f1"]));
    });

    it("saves the quote Answer puts in the box as part of the unsent message", async () => {
      const stored = new StoredDrafts(context);
      await prepare();
      await render();

      await click(button("answer"));
      await Promise.all([...context.saves].map(t => t()));

      expect(stored.textOf("c1")).toBe(box().value);
    });

    it("still answers the flag when its chat is left and shown again while its unsent message is read slowly", async () => {
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      await click(button("answer"));
      const text = box().value;
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      await Wait.until(() => expect(stored.textOf("c1")).toBe(text));
      const read = stored.holdRead();
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      const early = box().value;

      read.resolve(null);
      await Wait.until(() => expect(box().value).toBe(text));
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1"]));
      expect(early).toBe("");
    });

    it("still answers the flag when its chat is shown again during the save that follows a read no tab saw end", async () => {
      const stored = new StoredDrafts(context);
      await prepare();
      await render();
      await click(button("answer"));
      const text = box().value;
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      await Wait.until(() => expect(stored.textOf("c1")).toBe(text));
      const read = stored.holdRead();
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      box().value = "typed";
      box().dispatchEvent(new Event("input", { bubbles: true }));
      fixture.componentRef.setInput("conversationId", "c2");
      fixture.detectChanges();
      const saves = context.count(MethodName.DraftSave);
      const save = stored.holdSave();

      read.resolve(null);
      await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBeGreaterThan(saves));
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      const shown = box().value;
      save.resolve(null);
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1"]));
      expect(shown).toContain(`> ${branch.line}`);
    });

    it("still answers the flag on the second try when the chat's other tab typed while the first one was sent", async () => {
      const stored = new StoredDrafts(context);
      const sending = new DeferredResponse();
      await prepare();
      await render();
      const other = await DraftBox.openAsync(fixture.debugElement.injector.get(ComposerDraftService));
      context.answer(MethodName.MessageSend, () => sending.promise);
      await click(button("answer"));
      const text = box().value.trimEnd();
      await send();
      await Wait.until(() => expect(sent().length).toBe(1));
      other.type("other");

      sending.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
      await Wait.until(() => expect(box().value).toContain("other"));
      context.answer(MethodName.MessageSend, answered);
      await send();

      await Wait.until(() => expect(answering()).toEqual(["f1", "f1"]));
      await Wait.until(() => expect(stored.textOf("c1")).toBeNull());
      expect(sent().map(t => t.text)).toEqual([text, `other\n\n${text}`]);
    });

    it("puts no second quote in the box while a message with the first is sent", async () => {
      const tests = SampleFlags.of("f3", "Should I run the tests first?");
      const sending = new DeferredResponse();
      context.answer(MethodName.MessageSend, () => sending.promise);
      await prepare();
      await render();
      await click(button("answer"));
      const text = box().value;
      await send();
      await Wait.until(() => expect(sent().length).toBe(1));
      SampleFlags.emitIn(context, "c1", branch, tests);
      await fixture.whenStable();

      await click(button("answer"));
      const during = box().value;
      sending.resolve(answered());
      await Wait.until(() => expect(box().value).toBe(""));
      await click(button("answer"));

      expect([during, box().value.startsWith(`> ${tests.line}\n\n`), answering()]).toEqual([text, true, ["f1"]]);
    });

    describe("with a suggested answer", () => {
      const release = SampleFlags.suggesting("f7", "Release today?", "Yes, release it.");
      const quote = `> ${release.line}\n\n@Alice\n\n`;
      const selected = (): string => box().value.slice(box().selectionStart, box().selectionEnd);

      beforeEach(async () => {
        SampleFlags.listIn(context, release);
        await prepare();
        await render();
      });

      afterEach(() => AppearanceFixture.reset());

      it.each([
        new SuggestedAnswerDraftCase("is empty", "", ""),
        new SuggestedAnswerDraftCase("has text", "Fix the link first.", "\n\n"),
        new SuggestedAnswerDraftCase("ends with a line break", "Fix the link first.\n", "\n"),
        new SuggestedAnswerDraftCase("ends with an empty line", "Fix the link first.\n\n", "")
      ])("puts the quote and the answer under a draft that $kind, selects only the answer, and sends nothing", async ({ draft, gap }) => {
        await type(draft);

        await click(button("answer"));

        expect([box().value, selected(), document.activeElement === box(), sent().length])
          .toEqual([`${draft}${gap}${quote}Yes, release it.`, "Yes, release it.", true, 0]);
      });

      it("clears the box when Enter comes before the window has redrawn it with the answer", async () => {
        button("answer").click();
        box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        await Wait.until(() => expect(sent()).toHaveLength(1));
        await fixture.whenStable();

        expect([sent()[0]?.text, box().value, holds()]).toEqual([`${quote}Yes, release it.`, "", SendHold.Empty]);
      });

      it("sends the answer with the flag's id on Enter", async () => {
        await click(button("answer"));
        await ready();
        await key("Enter");

        await Wait.until(() => expect(answering()).toEqual(["f7"]));
        expect(sent()[0]?.text).toBe(`${quote}Yes, release it.`);
      });

      it("lets typing replace the answer, and Undo brings back first the answer and then the draft as it was", async () => {
        await type("Fix the link first.");
        await click(button("answer"));
        const suggested = box().value;

        document.execCommand("insertText", false, "Tomorrow.");
        await fixture.whenStable();
        const typed = box().value;
        document.execCommand("undo");
        await fixture.whenStable();
        const undone = box().value;
        document.execCommand("undo");
        await fixture.whenStable();

        expect([typed, undone, box().value]).toEqual([`Fix the link first.\n\n${quote}Tomorrow.`, suggested, "Fix the link first."]);
      });

      it("puts the answer in again after it was undone, and only once when Answer is pressed twice", async () => {
        await click(button("answer"));
        document.execCommand("undo");
        await fixture.whenStable();
        const undone = box().value;
        await click(button("answer"));
        await click(button("answer"));

        expect([undone, box().value]).toEqual(["", `${quote}Yes, release it.`]);
      });

      it("still answers the flag when Undo took the quote out and Redo brought it back", async () => {
        await click(button("answer"));
        document.execCommand("undo");
        await fixture.whenStable();
        const undone = box().value;
        document.execCommand("redo");
        await fixture.whenStable();
        await send();

        await Wait.until(() => expect(answering()).toEqual(["f7"]));
        expect([undone, sent()[0]?.text]).toEqual(["", `${quote}Yes, release it.`]);
      });

      it("saves which flag the unsent message answers also when Undo took the quote out and Redo brought it back", async () => {
        const stored = new StoredDrafts(context);
        await click(button("answer"));
        document.execCommand("undo");
        await fixture.whenStable();
        document.execCommand("redo");
        await fixture.whenStable();
        await Promise.all([...context.saves].map(t => t()));

        expect([stored.textOf("c1"), stored.flagsOf("c1").map(t => t.id)]).toEqual([`${quote}Yes, release it.`, ["f7"]]);
      });

      it("still reaches the teammate who raised the flag when typing replaces an answer that names them", async () => {
        SampleFlags.emitIn(context, "c1", SampleFlags.suggesting("f8", "Release today?", "@Alice go ahead."));
        await fixture.whenStable();

        await click(button("answer"));
        const suggested = box().value;
        document.execCommand("insertText", false, "Tomorrow.");
        await fixture.whenStable();
        await send();

        await Wait.until(() => expect(answering()).toEqual(["f8"]));
        expect([suggested, sent()[0]?.text, sent()[0]?.mentionedTeammateIds]).toEqual([`${quote}@Alice go ahead.`, `${quote}Tomorrow.`, ["alice"]]);
      });

      it("adds no name for a flag of the default teammate while a named one answers the chat, as the engine gives it the answer", async () => {
        await answerAs("Alice");
        SampleFlags.emitIn(context, "c1", SampleFlags.suggesting("f8", "Release today?", "@Bob can do it.", null));
        await fixture.whenStable();

        await click(button("answer"));
        await send();

        await Wait.until(() => expect(answering()).toEqual(["", "f8"]));
        expect(sent()[1]?.toJson()).toEqual({ chatId: "c1", text: "> Release today?\n\n@Bob can do it.", requested: null, providerId: null,
          mentionedTeammateIds: ["bob"], responderTeammateId: "alice", answeredFlagIds: ["f8"], sendId: expect.any(String) });
      });

      it("adds no name for a flag of the default teammate without a suggested answer while a named one answers the chat", async () => {
        await answerAs("Alice");
        SampleFlags.emitIn(context, "c1", SampleFlags.of("f8", "Release today?", null));
        await fixture.whenStable();
        await type("@Bob can do it.");

        await click(button("answer"));
        await send();

        await Wait.until(() => expect(answering()).toEqual(["", "f8"]));
        expect([sent()[1]?.text, sent()[1]?.mentionedTeammateIds]).toEqual(["> Release today?\n\n@Bob can do it.", ["bob"]]);
      });

      it.each([null, "Yes, release it."])("names a renamed teammate once in an answer to their flag whose suggestion is %s", async suggested => {
        SampleFlags.emitIn(context, "c1", SampleFlags.of("f8", "Release today?", "bob", "c1", 2, suggested));
        await fixture.whenStable();
        await type("Ask @Bo");
        await Wait.until(() => expect(names()).toEqual(["Bob"]));
        await key("Enter");
        await ChatStoreService.of(context).updateTeammate("bob", new TeammateUpdateParams("bob", "Robert", undefined, undefined, undefined, undefined, undefined));
        await fixture.whenStable();

        await click(button("answer"));
        await send();

        await Wait.until(() => expect(answering()).toEqual(["f8"]));
        expect([sent()[0]?.text.match(/@\w+/g), sent()[0]?.mentionedTeammateIds]).toEqual([["@Robert"], ["bob"]]);
      });

      it("answers no flag whose quote was pasted by hand when Undo takes back something else", async () => {
        await click(button("answer"));
        const suggested = box().value;
        box().select();
        document.execCommand("delete");
        await fixture.whenStable();
        document.execCommand("insertText", false, suggested);
        await fixture.whenStable();
        box().setSelectionRange(0, 0);
        document.execCommand("insertText", false, "More.\n\n");
        await fixture.whenStable();
        const typed = box().value;
        document.execCommand("undo");
        await fixture.whenStable();
        await send();

        await Wait.until(() => expect(answering()).toEqual([""]));
        expect([typed, sent()[0]?.text]).toEqual([`More.\n\n${suggested}`, suggested]);
      });

      it("goes above a code block that isn't finished also when the teammate who raised the flag answers the chat", async () => {
        await answerAs("Alice");
        await type("```\nnpm test");

        await click(button("answer"));
        const chosen = selected();
        await send();

        await Wait.until(() => expect(answering()).toEqual(["", "f7"]));
        expect([chosen, sent()[1]?.text, sent()[1]?.mentionedTeammateIds]).toEqual(["Yes, release it.", `> ${release.line}\n\nYes, release it.\n\n\`\`\`\nnpm test`, []]);
      });

      it.each([
        new SuggestedAnswerReachCase("the answer names another teammate", "Which tests?", "@Bob knows them.", "", "> Which tests?\n\n@Alice\n\n@Bob knows them."),
        new SuggestedAnswerReachCase("the draft names another teammate", "Release today?", "Yes.", "@Bob, look.",
          "@Bob, look.\n\n> Release today?\n\n@Alice\n\nYes.")
      ])("names the teammate who raised the flag also when they answer the chat, where $kind", async ({ line: asked, answer, draft, text }) => {
        await answerAs("Alice");
        SampleFlags.emitIn(context, "c1", SampleFlags.suggesting("f8", asked, answer));
        await fixture.whenStable();
        await type(draft);

        await click(button("answer"));
        const chosen = selected();
        await send();

        await Wait.until(() => expect(answering()).toEqual(["", "f8"]));
        expect([chosen, sent()[1]?.text, [...sent()[1]?.mentionedTeammateIds ?? []].sort()]).toEqual([answer, text, ["alice", "bob"]]);
      });

      it.each([
        new SuggestedAnswerReachCase("the draft ends in a code block that isn't finished", "Release today?", "Yes.", "```\nnpm test",
          "@Alice\n\n> Release today?\n\nYes.\n\n```\nnpm test"),
        new SuggestedAnswerReachCase("the line has a lone backtick", "Use `npm test?", "Yes.", "", "> Use `npm test?\n\n@Alice\n\nYes."),
        new SuggestedAnswerReachCase("the line names another teammate", "Should @Bob read it?", "Yes.", "", "> Should @Bob read it?\n\n@Alice\n\nYes.")
      ])("still goes to the teammate who raised the flag when another one answers the chat and $kind", async ({ line: asked, answer, draft, text }) => {
        SampleFlags.emitIn(context, "c1", SampleFlags.suggesting("f8", asked, answer));
        await fixture.whenStable();
        await type(draft);

        await click(button("answer"));
        const chosen = selected();
        await send();

        await Wait.until(() => expect(answering()).toEqual(["f8"]));
        expect([chosen, sent()[0]?.text, sent()[0]?.mentionedTeammateIds]).toEqual([answer, text, ["alice"]]);
      });

      it("opens no name list for an answer that ends with a name, so Enter sends it as it is", async () => {
        const named = SampleFlags.suggesting("f8", "Who reviews it?", "/review by @Bob");
        SampleFlags.emitIn(context, "c1", named);
        await fixture.whenStable();

        await click(button("answer"));
        const before = [box().getAttribute("aria-expanded"), sent().length];
        await ready();
        await key("Enter");

        await Wait.until(() => expect(answering()).toEqual(["f8"]));
        expect([before, sent()[0]?.text]).toEqual([["false", 0], "> Who reviews it?\n\n@Alice\n\n/review by @Bob"]);
      });

      it.each([
        new SuggestedAnswerDraftCase("under a long draft", "One more line.\n".repeat(30), "\n"),
        new SuggestedAnswerDraftCase("above a long draft it can't follow", `${"One more line.\n".repeat(30)}\`\`\`\nnpm test`, "")
      ])("scrolls the box to the answer $kind, so the person sees what Enter sends", async ({ draft }) => {
        AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
        await type(draft);
        box().scrollTop = draft.endsWith("\n") ? 0 : box().scrollHeight;

        await click(button("answer"));

        const style = getComputedStyle(box());
        const height = Number.parseFloat(style.lineHeight);
        const top = (box().value.slice(0, box().selectionStart).split("\n").length - 1) * height + Number.parseFloat(style.paddingTop) - box().scrollTop;
        expect(box().scrollHeight).toBeGreaterThan(box().clientHeight + height);
        expect(selected()).toBe("Yes, release it.");
        expect(top).toBeGreaterThan(-1);
        expect(top + height).toBeLessThan(box().clientHeight + 1);
      });

      it("puts the answer in also where the browser runs no edit command", async () => {
        const command = vi.spyOn(document, "execCommand").mockReturnValue(false);
        try {
          await type("Fix the link first.");
          await click(button("answer"));

          expect([box().value, selected()]).toEqual([`Fix the link first.\n\n${quote}Yes, release it.`, "Yes, release it."]);
        }
        finally {
          command.mockRestore();
        }
      });
    });

    it("gives the box the focus when the person is done with a flag", async () => {
      await prepare();
      await render();

      await click(button("done"));

      await Wait.until(() => expect(line()).toBe(price.line));
      expect([document.activeElement === box(), done()]).toEqual([true, ["f1"]]);
    });

    it("leaves the box, its text and the caret where they are when a flag comes or goes while the person types", async () => {
      await prepare();
      await render();
      const host = root();
      Object.assign(host.style, { position: "fixed", insetInline: "0", bottom: "0" });
      await type("Half a sentence");
      box().focus();
      box().setSelectionRange(4, 4);
      const before = box().getBoundingClientRect();

      for (const flags of [[], [branch], [price, branch, SampleFlags.of("f3", "One more.")], []]) {
        SampleFlags.emitIn(context, "c1", ...flags);
        await fixture.whenStable();
        expect(line()).toBe(flags.at(-1)?.line);
        expectSameRect(box().getBoundingClientRect(), before);
      }

      expect([box().value, box().selectionStart, document.activeElement === box()]).toEqual(["Half a sentence", 4, true]);
    });
  });

  describe("with /reset", () => {
    beforeEach(async () => {
      new TeammateFixture(context).teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, null, null, "t", "t"),
        new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t")];
      context.answer(MethodName.ChatSessionReset, () => SampleData.userMessage.toJson()).answer(MethodName.MessageSend, answered);
      await prepare();
    });

    it("resets the session of the teammate who answers the chat for /reset alone, whatever its case and spaces, and sends nothing", async () => {
      await render();

      await type(" /Reset ");
      await send();

      await Wait.until(() => expect(SessionResets.teammatesOf(context)).toEqual(["alice"]));
      expect([sent(), box().value]).toEqual([[], ""]);
    });

    it("resets each teammate a /reset names once, and sends nothing", async () => {
      await render();

      await type("@Alice @Bob @Alice /reset");
      await send();

      await Wait.until(() => expect(SessionResets.teammatesOf(context)).toEqual(["alice", "bob"]));
      expect([sent(), box().value]).toEqual([[], ""]);
    });

    it("sends /reset with other text or an attachment as a message, resetting nothing", async () => {
      await render();

      await type("/reset now");
      await send();
      await Wait.until(() => expect(sent().map(t => t.text)).toEqual(["/reset now"]));
      await type("/reset");
      await pick([new File(["hello"], "notes.txt", { type: "text/plain" })]);
      await send();

      await Wait.until(() => expect(sent().map(t => [t.text, t.attachments.length])).toEqual([["/reset now", 0], ["/reset", 1]]));
      expect(SessionResets.teammatesOf(context)).toEqual([]);
    });
  });

  it("disables the permission button and names no mode for a provider that lists no modes", async () => {
    answering("gpt-5");
    await prepare();
    await render();
    await ready();

    expect([access().disabled, modeLabel(), access().getAttribute("aria-label")])
      .toEqual([true, Resources.permissionsLabel, Resources.formatChatPermissions(Resources.permissionsLabel)]);
  });

  it("offers Plan first as a checkbox under the modes of a provider that names a plan mode, turns it on and off for the chat, and names it on the permission button", async () => {
    withPlanMode();
    answerPlanFirst();
    answering("gpt-5");
    await prepare();
    await render();
    await ready();
    await click(access());

    expect([planFirstRow()?.getAttribute("role"), planFirstRow()?.getAttribute("aria-checked"), planFirstRow()?.querySelector(".nol-menu-item-label")?.textContent?.trim(),
      planFirstRow()?.querySelector(".nol-menu-item-description")?.textContent?.trim()]).toEqual(["menuitemcheckbox", "false", Resources.planFirstLabel, Resources.planFirstDescription]);
    await click(shownPlanFirstRow());
    await Wait.until(() => expect(modeLabel()).toBe(Resources.planFirstLabel));
    expect([plansFirst(), access().querySelector(".nol-teamrun-composer-glyph")?.textContent?.trim(), access().getAttribute("aria-label"), memberModes()])
      .toEqual([[["c1", true]], Resources.planFirstGlyph, Resources.formatChatPermissions(Resources.planFirstLabel), []]);
    await ready();
    await click(access());
    expect(planFirstRow()?.getAttribute("aria-checked")).toBe("true");
    await click(shownPlanFirstRow());
    await Wait.until(() => expect(modeLabel()).toBe("Default"));
    expect([plansFirst(), access().querySelector(".nol-teamrun-composer-glyph")?.textContent?.trim()])
      .toEqual([[["c1", true], ["c1", false]], Resources.permissionsGlyph]);
  });

  it.each([
    new PlanModeCase("names no plan mode", null, null, "Default"),
    new PlanModeCase("runs in a read-only mode", "plan", "plan", "Plan")
  ])("offers no Plan first and names the chat's mode while its provider $kind, even with the chat's Plan first on", async ({ chosenMode, planMode, mode }) => {
    withPlanMode(planMode);
    listPlanFirst(() => true);
    answering("gpt-5", null, "a1", null, chosenMode);
    await prepare();
    await render();
    await ready();
    await click(access());

    expect([planFirstRow(), modeLabel(), access().querySelector(".nol-teamrun-composer-glyph")?.textContent?.trim()])
      .toEqual([null, mode, Resources.permissionsGlyph]);
  });

  describe("with a provider whose cells say it can't", () => {
    const start = async (mode: string | null = null): Promise<void> => {
      context.answer(MethodName.ProviderKindList, () => [refusing.toJson(), SampleData.claude.toJson()]);
      withPlanMode();
      answerPlanFirst();
      answering("gpt-5", null, "a1", null, mode);
      await prepare();
      await render();
      await ready();
    };
    const reach = async (row: () => HTMLElement): Promise<void> => {
      await Wait.until(() => expect(document.querySelector("nol-menu")?.contains(document.activeElement)).toBe(true));
      for (let step = 0; step < 12 && document.activeElement !== row(); step++)
        await userEvent.keyboard("{ArrowDown}");
      expect(document.activeElement).toBe(row());
    };
    const closeMenu = async (): Promise<void> => {
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(tooltip()).toBeNull());
      expect(document.querySelector("nol-menu")).not.toBeNull();
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
    };

    it("says why in the Effort and Speed columns with a row each that chooses nothing", async () => {
      await start();
      await choose();
      const effort = rowsOf("efforts");
      const speed = rowsOf("speeds");

      expect([effort.map(labelOf), speed.map(labelOf), effort[0]?.getAttribute("aria-disabled"), speed[0]?.getAttribute("aria-disabled")])
        .toEqual([["Codex can't change effort: its models each have one fixed setting."], ["Codex can't change speed: TeamRun doesn't support this for it yet."], "true", "true"]);
      await click(Required.of(effort[0]));
      expect([document.querySelectorAll("nol-menu").length, chosen()?.effort]).toEqual([1, null]);
      await close();
    });

    it("reaches why Effort can't change from the keyboard in the picker", async () => {
      await start();
      picker().focus();
      await userEvent.keyboard("{Enter}");
      await reach(() => Required.of(rowsOf("efforts")[0]));

      expect(labelOf(PartReads.elementOf(document.activeElement))).toBe("Codex can't change effort: its models each have one fixed setting.");
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
    });

    it("shows Plan first disabled and unchecked under the modes, says why on hover, and turns nothing on", async () => {
      await start();
      await click(access());
      const row = shownPlanFirstRow();

      expect([row.getAttribute("aria-disabled"), row.getAttribute("aria-checked")]).toEqual(["true", "false"]);
      await userEvent.hover(row);
      await Wait.until(() => expect(tooltipParts()).toEqual(["Codex can't plan first: it has no plan mode.", Resources.planFirstDescription]));
      await click(row);
      expect([plansFirst(), modeLabel()]).toEqual([[], "Default"]);
      await userEvent.unhover(row);
    });

    it("says why Plan first is disabled when the keyboard reaches it in the permissions menu", async () => {
      await start();
      access().focus();
      await userEvent.keyboard("{Enter}");
      await reach(shownPlanFirstRow);

      await Wait.until(() => expect(tooltipParts()).toEqual(["Codex can't plan first: it has no plan mode.", Resources.planFirstDescription]));
      await closeMenu();
    });

    it("leaves out Plan first in a read-only mode, as for a provider that can plan", async () => {
      await start("plan");
      await click(access());

      expect([planFirstRow(), modeLabel()]).toEqual([null, "Plan"]);
    });
  });

  describe("with a provider whose rows refuse a read-only and an unrestricted mode", () => {
    const refusingModes = new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile, false, null, false, null, false, null,
      SampleData.abilities({ [ProviderAbility.ReadOnlyMode]: AbilityCell.cannot("its guide lists read-only mode as missing"),
        [ProviderAbility.UnrestrictedMode]: AbilityCell.notBuilt("TeamRun doesn't support this for it yet") }));
    const refusedRows = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>(".nol-teamrun-refused-mode")];
    const start = async (open: () => Promise<void> = () => click(access())): Promise<void> => {
      context.answer(MethodName.ProviderKindList, () => [refusingModes.toJson(), SampleData.claude.toJson()]);
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false,
        modes.slice(0, 1), "auto"));
      answering("gpt-5");
      await prepare();
      await render();
      await ready();
      await open();
      await Wait.until(() => expect(refusedRows()).toHaveLength(2));
    };

    it("lists each refused mode disabled after the modes, the unrestricted one with its mark, and chooses nothing", async () => {
      await start();

      expect(modeRows().slice(0, 3)).toEqual([["Default", "Edits files in the workspace, and asks before anything else.", Resources.formatOwnDefaultMode("Alice"), "", "true"],
        ["Read-only", "", "", "", "null"], ["Unrestricted", "", "", Resources.unrestrictedModeGlyph, "null"]]);
      expect(refusedRows().map(t => t.getAttribute("aria-disabled"))).toEqual(["true", "true"]);
      await click(Required.of(refusedRows()[1]));
      expect(modeLabel()).toBe("Default");
    });

    it("reaches a refused mode by the arrow keys, says its reason as its tooltip and description, and keeps Default on Enter", async () => {
      await start(async () => {
        access().focus();
        await userEvent.keyboard("{Enter}");
      });
      const row = Required.of(refusedRows()[0]);
      const described = (): string => (row.getAttribute("aria-describedby") ?? "").split(" ").filter(t => t.length > 0)
        .map(t => document.getElementById(t)?.textContent?.trim() ?? "").join(" ");
      const reason = "Codex can't use a read-only mode: its guide lists read-only mode as missing.";
      await Wait.until(() => expect(document.querySelector("nol-menu")?.contains(document.activeElement)).toBe(true));
      for (let step = 0; step < 12 && document.activeElement !== row; step++)
        await userEvent.keyboard("{ArrowDown}");

      expect([document.activeElement === row, row.getAttribute("aria-disabled")]).toEqual([true, "true"]);
      await Wait.until(() => expect(tooltip()?.textContent?.trim()).toBe(reason));
      expect(described()).toBe(reason);
      await userEvent.keyboard("{Enter}");

      expect([modeLabel(), document.activeElement === row]).toEqual(["Default", true]);
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(tooltip()).toBeNull());
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      expect(modeLabel()).toBe("Default");
    });

    it("says each refused mode's row reason on hover", async () => {
      await start();

      const reasons = ["Codex can't use a read-only mode: its guide lists read-only mode as missing.",
        "Codex can't use an unrestricted mode: TeamRun doesn't support this for it yet."];
      for (let index = 0; index < reasons.length; index++) {
        const row = Required.of(refusedRows()[index]);
        const reason = Required.of(reasons[index]);
        await userEvent.hover(row);
        await Wait.until(() => expect(tooltip()?.textContent?.trim()).toBe(reason));
        await userEvent.unhover(row);
        await Wait.until(() => expect(tooltip()).toBeNull());
      }
    });

    it("gives a refused mode the offered mode's start, end and name start, and the plain row's height and name top, in rem", async () => {
      const rem = (pixels: number): number => pixels / AppearanceFixture.toPixels(1);
      const label = (row: HTMLElement): DOMRect => Required.of(row.querySelector(".nol-menu-item-label")).getBoundingClientRect();
      let plainBox = new DOMRect();
      let plainLabel = new DOMRect();
      await start(async () => {
        await choose();
        const plain = item(Resources.formatMakeDefault("Alice"));
        plainBox = plain.getBoundingClientRect();
        plainLabel = label(plain);
        await close();
        await click(access());
      });
      const offered = Required.of(document.querySelector<HTMLElement>(".nol-teamrun-composer-permissions button[nol-menu-item]"));
      const offeredBox = offered.getBoundingClientRect();
      const offeredLabel = label(offered);

      expect(rem(plainBox.height)).toBeGreaterThan(0);
      expect(refusedRows().map(t => {
        const box = t.getBoundingClientRect();
        const name = label(t);
        return [rem(box.left - offeredBox.left), rem(box.right - offeredBox.right), rem(name.left - offeredLabel.left), rem(box.height - plainBox.height),
          rem(name.top - box.top - (plainLabel.top - plainBox.top))].map(u => Math.round(u * 1000) / 1000 + 0);
      })).toEqual([[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]);
    });
  });

  it("names the chat's mode again once its Plan first turns off elsewhere, as an approved plan turns it off", async () => {
    let planFirst = true;
    withPlanMode();
    listPlanFirst(() => planFirst);
    answering("gpt-5");
    await prepare();
    await render();
    await ready();
    await Wait.until(() => expect(modeLabel()).toBe(Resources.planFirstLabel));

    planFirst = false;
    context.emit(EventName.StateInvalidated, null);

    await Wait.until(() => expect(modeLabel()).toBe("Default"));
    expect(plansFirst()).toEqual([]);
  });

  it("names the chat's mode once the responder's own plan is approved while Plan first stays on, and turning it on again plans first again", async () => {
    let chat = SampleData.conversation.withPlanFirst(true);
    withPlanMode();
    answerPlanFirst();
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()] : []);
    answering("gpt-5");
    await prepare();
    await render();
    await ready();
    await Wait.until(() => expect(modeLabel()).toBe(Resources.planFirstLabel));

    chat = chat.withPlanApproved("alice");
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(modeLabel()).toBe("Default"));
    await click(access());
    expect([chat.planFirst, planFirstRow()?.getAttribute("aria-checked")]).toEqual([true, "false"]);
    await click(shownPlanFirstRow());

    await Wait.until(() => expect(modeLabel()).toBe(Resources.planFirstLabel));
    expect(plansFirst()).toEqual([["c1", true]]);
  });

  it.each([
    new ConfirmCase("Cancel", ".nol-teamrun-cancel", null),
    new ConfirmCase("Use Full Access", ".nol-teamrun-confirm", "full-access")
  ])("asks before the chat takes an unrestricted mode, and $answer keeps $kept", async ({ button, kept }) => {
    withModes();
    answering("gpt-5");
    await prepare();
    await render();

    await chooseMode("Full Access");

    expect(confirmTitle()).toBe(Resources.formatUnrestrictedModeTitle("Full Access"));
    expect(document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim())
      .toBe(Resources.formatUnrestrictedModeText("Codex", Required.of(modes[2]).description));
    expect(memberModes()).toEqual([]);
    await answerConfirm(button);

    await Wait.until(() => expect(Object.isNull(risky())).toBe(Object.isNull(kept)));
    expect([confirmTitle(), memberModes()]).toEqual([undefined, Object.isNull(kept) ? [] : [["c1", "alice", kept]]]);
  });

  it("marks the permission button while the chat runs in an unrestricted mode, names the mode in the picker's accessible name, and asks nothing when it is chosen again", async () => {
    withModes();
    answering("gpt-5", null, "a1", null, "full-access");
    await prepare();
    await render();
    await ready();

    expect([...picker().querySelectorAll<HTMLElement>(".material-symbols-rounded:not(.nol-teamrun-composer-glyph)")].map(t => getComputedStyle(t).display))
      .toEqual(["none"]);
    expect([risky()?.textContent?.trim(), modeLabel(), access().getAttribute("aria-label")])
      .toEqual([Resources.unrestrictedModeGlyph, "Full Access", Resources.formatChatPermissions("Full Access")]);
    expect(summary()?.endsWith(`${Resources.titleSeparator}Full Access`)).toBe(true);
    await chooseMode("Full Access");
    expect([confirmTitle(), memberModes()]).toEqual([undefined, []]);
    await chooseMode("Read Only");
    await Wait.until(() => expect(risky()).toBeNull());
    expect([risky(), access().querySelector(".nol-teamrun-composer-glyph")?.textContent?.trim(), summary()?.includes("Full Access")])
      .toEqual([null, Resources.permissionsGlyph, false]);
  });

  it("sets the named teammate's mode for this chat only after asking for an unrestricted one, marks the permission button while it runs in it, and takes the mode that is its default as a choice of its own", async () => {
    const data = new TeammateFixture(context);
    withModes();
    await prepare();
    await render();

    await chooseMode("Full Access");
    expect(confirmTitle()).toBe(Resources.formatUnrestrictedModeTitle("Full Access"));
    await answerConfirm(".nol-teamrun-confirm");

    await Wait.until(() => expect(risky()).not.toBeNull());
    expect([memberModes(), context.count(MethodName.TeammateUpdate), data.teammates.find(t => t.id === "alice")?.mode, modeLabel(), risky()?.textContent?.trim()])
      .toEqual([[["c1", "alice", "full-access"]], 0, null, "Full Access", Resources.unrestrictedModeGlyph]);
    await chooseMode("Default");
    await Wait.until(() => expect(risky()).toBeNull());
    expect([memberModes().at(-1), modeLabel(), risky()]).toEqual([["c1", "alice", "auto"], "Default", null]);
  });

  it("starts a chat at the named teammate's own default, tags it with the teammate's name, and links to change that default", async () => {
    const data = new TeammateFixture(context);
    data.teammates = data.teammates.map(t => t.id === data.alice.id
      ? new Teammate(t.id, t.name, t.role, t.providerId, t.harness, t.model, t.effort, t.createdAt, t.updatedAt, null, "read-only")
      : t);
    withModes();
    await prepare();
    await render();
    await ready();

    expect(modeLabel()).toBe("Read Only");
    await click(access());
    expect(modeRows())
      .toEqual([["Default", Required.of(modes[0]).description, "", "", "false"], ["Read Only", Required.of(modes[1]).description, Resources.formatOwnDefaultMode("Alice"), "", "true"],
      ["Full Access", Required.of(modes[2]).description, "", Resources.unrestrictedModeGlyph, "false"], [Resources.formatChangeDefaultMode("Alice"), Resources.toolsFollowMode, "", "", "null"]]);
    await click(item(Resources.formatChangeDefaultMode("Alice")));

    await Wait.until(() => expect(document.querySelector<HTMLInputElement>("input.nol-teamrun-teammate-name")?.value).toBe("Alice"));
    Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-cancel")).click();
    await Wait.until(() => expect(document.querySelector("input.nol-teamrun-teammate-name")).toBeNull());
    expect(memberModes()).toEqual([]);
  });

  it("shows and sets the current responder's mode, each teammate keeping its own for the chat, and its own default for a mode its provider no longer lists", async () => {
    const data = new TeammateFixture(context);
    data.members = [new ChatMember("c1", "alice", "t", null, false, "full-access"), new ChatMember("c1", "bob", "t", null, false, "gone")];
    context.answer(MethodName.MessageSend, answered);
    withModes();
    await prepare();
    await render();
    await ready();

    expect([modeLabel(), Object.isNull(risky())]).toEqual(["Full Access", false]);
    await answerAs("Bob");
    expect([modeLabel(), Object.isNull(risky())]).toEqual(["Default", true]);
    await chooseMode("Read Only");
    await Wait.until(() => expect(modeLabel()).toBe("Read Only"));
    await answerAs("Alice");

    expect([modeLabel(), memberModes()]).toEqual(["Full Access", [["c1", "bob", "read-only"]]]);
  });

  describe("in a chat that follows the provider's default mode", () => {
    const arrange = (mode: string | null): void => {
      const data = new TeammateFixture(context);
      const own = (t: Teammate): Teammate => new Teammate(t.id, t.name, t.role, t.providerId, t.harness, t.model, t.effort, t.createdAt, t.updatedAt, null, "full-access");
      data.teammates = [own(data.alice), own(data.bob)];
      data.members = [data.alice, data.bob].map(t => new ChatMember("c1", t.id, "t", null, false, mode));
      context.answer(MethodName.ChatListMembers, () => data.members.map(t => t.followingDefaultMode().toJson()));
    };

    it("shows that mode and not the teammate's own, tags it, and sets the teammate's own only after asking", async () => {
      arrange(null);
      withModes();
      await prepare();
      await render();
      await ready();

      const before = [modeLabel(), risky()];
      await click(access());
      const tags = modeRows().map(t => [t[0], t[2], t[4]]);
      await click(access());
      await chooseMode("Full Access");
      await answerConfirm(".nol-teamrun-confirm");
      await Wait.until(() => expect(modeLabel()).toBe("Full Access"));
      await chooseMode("Default");
      await Wait.until(() => expect(modeLabel()).toBe("Default"));

      expect([before, tags]).toEqual([["Default", null], [["Default", Resources.defaultModeTag, "true"], ["Read Only", "", "false"], ["Full Access", "", "false"],
        [Resources.formatChangeDefaultMode("Alice"), "", "null"]]]);
      expect(memberModes()).toEqual([["c1", "alice", "full-access"], ["c1", "alice", "auto"]]);
    });

    it("names it for each of several recipients, and warns of none", async () => {
      arrange(null);
      withModes();
      await prepare();
      await render();
      await ready();
      await type("@Bob and @Alice, have a look");

      await Wait.until(() => expect(buttonLabel()).toBe("@Bob, @Alice"));
      await Wait.until(() => expect([modeLabel(), risky()]).toEqual(["Default", null]));
    });

    it("offers it on a row of its own when the list has only the mode saved for the chat", async () => {
      arrange("read-only");
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false,
        modes.slice(1, 2), null));
      await prepare();
      await render();
      await ready();

      await click(access());
      expect(modeRows().map(t => [t[0], t[4]])).toEqual([["Read Only", "true"], [Resources.defaultModeTag, "false"], [Resources.formatChangeDefaultMode("Alice"), "null"]]);
    });
  });

  describe("of a teammate whose agent learns its modes from its sessions", () => {
    const learning = ProviderKind.fromJson({ ...SampleData.codex.toJson(), learnsModes: true });
    const listing = (listed: readonly ProviderMode[]): void => {
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false,
        listed, listed[0]?.id ?? null)).answer(MethodName.ProviderKindList, () => [learning.toJson(), SampleData.claude.toJson()]);
    };
    const rowNames = (): string[][] => modeRows().map(t => [String(t[0]), String(t[4])]);

    it.each([1, 2])("shows the mode saved for the chat though its list of %i no longer has it, and saves the default as chosen", async count => {
      new TeammateFixture(context).members = [new ChatMember("c1", "alice", "t", null, false, "gone")];
      listing(modes.slice(0, count));
      await prepare();
      await render();
      await ready();

      const saved = modeLabel();
      await click(access());
      const rows = rowNames();
      await close();
      await chooseMode("Default");
      await Wait.until(() => expect(modeLabel()).toBe("Default"));

      expect([saved, rows]).toEqual([Resources.formatUnlisted("gone"), [[Resources.formatUnlisted("gone"), "true"],
        ...modes.slice(0, count).map(t => [t.name, "false"]), [Resources.formatChangeDefaultMode("Alice"), "null"]]]);
      expect(memberModes()).toEqual([["c1", "alice", "auto"]]);
    });

    it.each([false, true])("lets the person follow the teammate's default again when it lists no mode (its list failed: %s)", async isFailed => {
      new TeammateFixture(context).members = [new ChatMember("c1", "alice", "t", null, false, "gone")];
      listing([]);
      if (isFailed)
        context.answer(MethodName.ProviderModelCatalog, () => { throw new Error("No list."); });
      await prepare();
      await render();
      await ready();

      const before = [modeLabel(), access().disabled];
      await click(access());
      const rows = rowNames();
      await click(item(Resources.formatOwnDefaultMode("Alice")));
      await Wait.until(() => expect(modeLabel()).toBe(Resources.permissionsLabel));

      expect([before, rows]).toEqual([[Resources.formatUnlisted("gone"), false], [[Resources.formatUnlisted("gone"), "true"],
        [Resources.formatOwnDefaultMode("Alice"), "false"], [Resources.formatChangeDefaultMode("Alice"), "null"]]]);
      expect([memberModes(), access().disabled]).toEqual([[["c1", "alice", null]], true]);
    });

    it("saves nothing when the row of the mode saved for the chat is chosen again, also when the teammate's default has become that mode", async () => {
      const data = new TeammateFixture(context);
      data.members = [new ChatMember("c1", "alice", "t", null, false, "auto")];
      data.teammates = data.teammates.map(t => t.id === data.alice.id
        ? new Teammate(t.id, t.name, t.role, t.providerId, t.harness, t.model, t.effort, t.createdAt, t.updatedAt, null, "auto") : t);
      listing(modes.slice(0, 1));
      await prepare();
      await render();
      await ready();

      await chooseMode("Default");

      expect([modeLabel(), memberModes()]).toEqual(["Default", []]);
    });

    it("offers the teammate's default on a row of its own when the list has only the mode saved for the chat", async () => {
      const data = new TeammateFixture(context);
      data.members = [new ChatMember("c1", "alice", "t", null, false, "auto")];
      data.teammates = data.teammates.map(t => t.id === data.alice.id
        ? new Teammate(t.id, t.name, t.role, t.providerId, t.harness, t.model, t.effort, t.createdAt, t.updatedAt, null, "gone") : t);
      listing(modes.slice(0, 1));
      await prepare();
      await render();
      await ready();

      await click(access());
      const rows = rowNames();
      await click(item(Resources.formatOwnDefaultMode("Alice")));
      await Wait.until(() => expect(modeLabel()).toBe(Resources.formatUnlisted("gone")));

      expect(rows).toEqual([["Default", "true"], [Resources.formatOwnDefaultMode("Alice"), "false"], [Resources.formatChangeDefaultMode("Alice"), "null"]]);
      expect(memberModes()).toEqual([["c1", "alice", null]]);
    });

    it("names the mode saved for each of several recipients", async () => {
      new TeammateFixture(context).members = [new ChatMember("c1", "alice", "t", null, false, "gone"), new ChatMember("c1", "bob", "t", null, false, "gone")];
      listing([]);
      await prepare();
      await render();
      await ready();
      await type("@Bob and @Alice, have a look");

      await Wait.until(() => expect(modeLabel()).toBe(Resources.formatUnlisted("gone")));
    });
  });

  it("names the named teammate's mode as not offered right now when its provider no longer lists it", async () => {
    const data = new TeammateFixture(context);
    data.teammates = data.teammates.map(t => t.id === data.alice.id
      ? new Teammate(t.id, t.name, t.role, t.providerId, t.harness, t.model, t.effort, t.createdAt, t.updatedAt, null, "gone")
      : t);
    withModes();
    await prepare();
    await render();
    await ready();

    expect(modeLabel()).toBe(Resources.formatUnlisted("gone"));
    await click(access());

    const first = Required.of([...Required.of(document.querySelector("nol-menu")).querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")][0]);
    expect([first.querySelector(".nol-menu-item-label")?.textContent?.trim(), first.getAttribute("aria-checked"), first.getAttribute("aria-disabled")])
      .toEqual([Resources.formatUnlisted("gone"), "true", "true"]);
    expect(risky()).toBeNull();
  });

  it("says why the named teammate's model or effort could not change in the chat, and keeps what it had", async () => {
    new TeammateFixture(context);
    context.fail(MethodName.ChatSetMemberSettings, "Chat refused");
    const store = await prepare();
    await render();

    await choose("gpt-5-mini");
    await Wait.until(() => expect(context.noticeText()).toBe("Chat refused"));
    await choose("Medium");

    await Wait.until(() => expect(context.count(MethodName.ChatSetMemberSettings)).toBe(2));
    expect([store.teammate("alice")?.model, store.teammate("alice")?.effort, store.membersOf("c1").find(t => t.teammateId === "alice")?.settings])
      .toEqual(["gpt-5", "high", null]);
    expect([chosen()?.model, context.count(MethodName.TeammateUpdate)]).toEqual(["gpt-5", 0]);
    expect(summary()).toContain("Alice · gpt-5 · High");
  });

  it("completes members first without sending, resolves mentions and continues with the mentioned teammate", async () => {
    const data = new TeammateFixture(context);
    context.answer(MethodName.MessageSend, () => {
      data.members.push(new ChatMember("c1", "bob", "t", null, false));
      return answered();
    });
    await prepare();
    await render();
    expect(summary()).toContain("Alice");

    await type("@");
    await Wait.until(() => expect(names()).toEqual(["Alice", "Bob", "Offline"]));
    expect([...document.querySelectorAll(".nol-mention-section")].map(t => Required.of(t.textContent).trim())).toEqual(["Chat members", "Other teammates"]);
    expect(document.querySelector(".nol-mention-option-unavailable")?.textContent).toContain("Offline");
    await key("ArrowDown");
    await key("Enter");

    expect(box().value).toBe("@Bob ");
    expect(sent()).toEqual([]);
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]?.mentionedTeammateIds).toEqual(["bob"]);
    expect(sent()[0]?.responderTeammateId).toBe("alice");
    expect(sent()[0]?.requested).toBeNull();
    await Wait.until(() => expect(box().value).toBe(""));
    expect(answerer()).toBe("bob");

    fixture.destroy();
    await render();
    expect(summary()).toContain("Bob");
  });

  it("answers with its fixed teammate, whatever the chat chose, with no mentions and no way to choose another", async () => {
    new TeammateFixture(context);
    await prepare();
    await answerBy("bob");
    fixture = TestBed.createComponent(ComposerComponent);
    fixture.componentRef.setInput("conversationId", "c1");
    fixture.componentRef.setInput("teammateId", "alice");
    await fixture.whenStable();

    expect(summary()).toContain("Alice");
    await type("@");
    await fixture.whenStable();
    expect([names(), document.querySelectorAll("nol-mention-list").length]).toEqual([[], 0]);

    await type("@Bob, look");
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect([sent()[0]?.text, sent()[0]?.mentionedTeammateIds, sent()[0]?.responderTeammateId]).toEqual(["@Bob, look", [], "alice"]);

    await choose();
    expect([labels().includes(Resources.formatEditTeammate("@Alice")), labels().includes(Resources.chooseResponderLabel)]).toEqual([true, false]);
  });

  describe("in a chat nobody answers yet", () => {
    const newRow = (): HTMLButtonElement => item(Resources.newTeammateLabel);
    const checked = (): string[] => items().filter(t => t.getAttribute("aria-checked") === "true").map(labelOf);
    const added = (): readonly JsonValue[] => context.allParametersOf(MethodName.ChatAddMember);
    const start = async (chat: Chat = unanswered): Promise<ChatStoreService> => {
      listUnanswered(chat);
      const store = await prepare();
      await render(chat.id);
      await ready();
      return store;
    };

    it("says Choose who answers in place of a model, with permissions and Send off, and offers every teammate and New teammate…", async () => {
      people.teammates = [people.bob, people.alice, people.unavailable];
      await start();
      await type("hello");
      await click(picker());

      expect([buttonLabel(), summary()]).toEqual([Resources.chooseResponderLabel, Resources.formatPicker(Resources.chooseResponderLabel)]);
      expect(root().classList.contains("nol-teamrun-composer-unanswered")).toBe(true);
      expect([access().disabled, getComputedStyle(access()).display]).toEqual([true, "none"]);
      expect(getComputedStyle(Required.of(picker().querySelector(".nol-teamrun-composer-glyph"))).color).toBe(getComputedStyle(picker()).color);
      expect([sendButton()?.disabled, holds()]).toEqual([true, SendHold.NoTeammate]);
      expect([labels(), checked()]).toEqual([["Alice", "Bob", Resources.formatUnavailable("Offline"), Resources.newTeammateLabel], []]);
      expect(items().slice(0, 3).map(t => t.querySelector("nol-avatar")?.textContent?.trim())).toEqual(["A", "B", "O"]);
      expect(context.count(MethodName.ChatResponderSet)).toBe(0);
    });

    it("adds the chosen teammate to the chat and has it answer there, with Send on for the text already written", async () => {
      people.teammates = [people.bob, people.alice];
      context.answer(MethodName.MessageSend, answered);
      await start();
      await type("hello");
      await click(picker());

      await click(item("Alice"));
      await Wait.until(() => expect(answerer()).toBe("alice"));
      await ready();
      await send();

      await Wait.until(() => expect(sent()).toHaveLength(1));
      expect([added(), keptChoices()]).toEqual([[new ChatMemberParams("c1", "alice").toJson()], [choiceParams(new ChatResponder("alice"))]]);
      expect([sent()[0]?.text, sent()[0]?.responderTeammateId, buttonLabel()?.startsWith("@Alice")]).toEqual(["hello", "alice", true]);
    });

    it("sends a message that names a teammate, who answers there from then on", async () => {
      people.teammates = [people.bob, people.alice];
      context.answer(MethodName.MessageSend, answered);
      await start();
      await type("@Bob, look");

      await send();

      await Wait.until(() => expect(answerer()).toBe("bob"));
      expect([sent()[0]?.mentionedTeammateIds, sent()[0]?.responderTeammateId, added(), keptChoices()])
        .toEqual([["bob"], null, [new ChatMemberParams("c1", "bob").toJson()], [choiceParams(new ChatResponder("bob"))]]);
    });

    it("chooses another teammate from the picker's last row, which marks the one that answers, and changes nothing when that one is chosen again", async () => {
      people.teammates = [people.bob, people.alice];
      await prepare();
      await render();
      await choose(Resources.chooseResponderLabel);
      const marked = checked().filter(t => ["Alice", "Bob"].includes(t));
      await click(item("Alice"));
      const kept = keptChoices().length;

      await choose(Resources.chooseResponderLabel, "Bob");

      await Wait.until(() => expect(answerer()).toBe("bob"));
      expect([marked, kept, keptChoices()]).toEqual([["Alice"], 0, [choiceParams(new ChatResponder("bob"))]]);
    });

    it("has a teammate made from New teammate… answer the chat", async () => {
      await start();
      await click(picker());

      await click(newRow());
      const name = Required.of(document.querySelector<HTMLInputElement>(".nol-teamrun-teammate-name"));
      name.value = "Carol";
      name.dispatchEvent(new Event("input"));
      await fixture.whenStable();
      Required.of(name.closest("form")).requestSubmit();

      await Wait.until(() => expect(answerer()).toBe("created"));
      await Wait.until(() => expect(document.querySelector(".nol-dialog-title")).toBeNull());
      expect(added()).toEqual([new ChatMemberParams("c1", "created").toJson()]);
    });

    it("starts the words New teammate… exactly under the names above them", async () => {
      people.teammates = [people.bob, people.alice];
      await start();
      await click(picker());
      const startOf = (row: HTMLElement): number => Required.of(row.querySelector(".nol-menu-item-label")).getBoundingClientRect().left;

      const [first, second, last] = items().map(startOf);

      AppearanceFixture.expectPixels(Required.of(second), Required.of(first));
      AppearanceFixture.expectPixels(Required.of(last), Required.of(first));
    });

    describe("from before teammates answered", () => {
      const inheritance = new ChatInheritance(new RequestedSettings("codex", "gpt-5-mini", "medium"), "a1");
      const old = new Chat("c1", "p1", "First", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false, null, null, null, [], [], [],
        null, null, [], inheritance);

      it("keeps Send off and shows no name while it looks for who goes on, then shows that teammate, asking once", async () => {
        const heir = new HeldAnswer();
        context.answer(MethodName.ChatGoOn, () => heir.promise);
        await start(old);
        await type("hello");
        await Wait.until(() => expect(context.count(MethodName.ChatGoOn)).toBe(1));
        const during = [holds(), sendButton()?.disabled, buttonLabel(), getComputedStyle(picker()).visibility, picker().disabled];

        people.members = [new ChatMember("c1", "alice", "t", null, false)];
        heir.resolve(SampleData.conversation.toJson());
        await Wait.until(() => expect(answerer()).toBe("alice"));
        await ready();

        expect(during).toEqual([SendHold.GoesOn, true, "", "hidden", true]);
        await Wait.until(() => expect(sendButton()?.disabled).toBe(false));
        expect([buttonLabel()?.startsWith("@Alice"), context.count(MethodName.ChatGoOn), context.count(MethodName.ChatResponderSet)]).toEqual([true, 1, 0]);
      });

      it("holds Send until the person has chosen a mode in the usual menu where none is within the chat's and the teammate's", async () => {
        context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5-mini", "GPT-5 mini", "", ["medium", "high"], true, null, true)], true, false, null,
          false, [...modes, new ProviderMode("plan", "Plan", "Reads files and plans, and changes nothing.", false, true)], "auto", false, "plan"));
        const waits = old.withPlanFirst(true).withModeAsked(inheritance.withHeir("alice"));
        context.answer(MethodName.ChatGoOn, () => {
          people.members = [new ChatMember("c1", "alice", "t", null, false)];
          return waits.toJson();
        });
        await start(waits);
        await ready();
        await type("hello");
        const note = (): string | undefined => root().querySelector(".nol-teamrun-composer-asks-mode")?.textContent?.trim();
        await Wait.until(() => expect(holds()).toBe(SendHold.AsksMode));
        const held = [sendButton()?.disabled, access().disabled, access().textContent?.includes(Resources.choosePermissionsLabel), note(), buttonLabel()?.startsWith("@Alice")];
        await click(picker());
        const locked = items().filter(t => ["medium", "high"].includes(labelOf(t).toLowerCase())).map(t => t.getAttribute("aria-disabled"));
        await close();
        await click(access());
        const marked = [checked(), planFirstRow()?.getAttribute("aria-disabled"), modeRows()[0]?.slice(0, 3)];
        context.answer(MethodName.ChatSetMemberMode, () => new ChatMember("c1", "alice", "t", null, false).toJson())
          .answer(MethodName.ChatGoOn, () => waits.withHeir("alice").toJson());

        await click(item("Default"));

        expect([held, locked, marked]).toEqual([[true, false, true, Resources.formatChooseMode("Alice"), true], ["true", "true"], [[Resources.planFirstLabel], "true", ["Default", Required.of(modes[0]).description, ""]]]);
        await Wait.until(() => expect(sendButton()?.disabled).toBe(false));
        expect([context.allParametersOf(MethodName.ChatSetMemberMode).map(t => ChatMemberModeParams.fromJson(t).mode), note()]).toEqual([["auto"], undefined]);
      });

      it("asks the person to choose when nobody can go on, and starts a new teammate with the chat's own model", async () => {
        context.answer(MethodName.ChatGoOn, () => old.toJson());
        await start(old);
        await Wait.until(() => expect(buttonLabel()).toBe(Resources.chooseResponderLabel));
        await type("hello");
        expect(holds()).toBe(SendHold.NoTeammate);

        await click(picker());
        await click(newRow());

        const dialog = document.querySelector("nol-teamrun-teammate-dialog, .nol-dialog");
        await Wait.until(() => expect(Required.of(dialog).querySelector("nol-select.nol-teamrun-model .nol-select-value")?.textContent?.trim()).toBe("gpt-5-mini"));
      });
    });

    describe("while the person has no teammate", () => {
      const step = (): HTMLElement | null => root().querySelector<HTMLElement>("nol-teamrun-first-teammate");

      beforeEach(() => {
        people.teammates = [];
      });

      it("makes the first teammate above the message box, who then answers the chat, and offers only New teammate… in the menu", async () => {
        await start();
        await click(picker());
        const offered = labels();
        await close();
        expect(Required.of(step()).getBoundingClientRect().bottom).toBeLessThanOrEqual(box().getBoundingClientRect().top);

        Required.of(step()?.querySelector("form")).requestSubmit();

        await Wait.until(() => expect(answerer()).toBe("created"));
        await Wait.until(() => expect(step()).toBeNull());
        expect([offered, added()]).toEqual([[Resources.newTeammateLabel], [new ChatMemberParams("c1", "created").toJson()]]);
      });

      it("leaves the step for the chat it was put off in, and shows it again in another", async () => {
        const other = new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp);
        listUnanswered();
        context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1" ? [unanswered.toJson(), other.toJson()] : []);
        await prepare();
        await render();
        await ready();

        await click(Required.of(step()?.querySelector<HTMLButtonElement>(".nol-teamrun-not-now")));
        const putOff = step();
        fixture.componentRef.setInput("conversationId", "c2");
        await fixture.whenStable();

        expect([putOff, Object.isNull(step())]).toEqual([null, false]);
      });

      it("shows no step without a provider that is on", async () => {
        context.answer(MethodName.ProviderList, () => []);
        await start();

        expect([step(), summary(), picker().disabled]).toEqual([null, Resources.formatPicker(Resources.noProviderAddedLabel), true]);
      });
    });
  });

  describe("in a teammate's Organization chat", () => {
    const open = async (responder: ChatResponder | null): Promise<TeammateFixture> => {
      const data = new TeammateFixture(context);
      const chat = new Chat("c1", null, "Organization · Alice", SampleData.timestamp, SampleData.timestamp, false, null, responder,
        false, null, false, [], false, false, null, new OrganizationChat("mine", "alice"));
      context.answer(MethodName.ChatList, () => [chat.toJson()]).answer(MethodName.MessageSend, answered);
      await prepare();
      await render();
      return data;
    };

    it.each([
      new HeldResponderCase("its teammate", new ChatResponder("alice")),
      new HeldResponderCase("another teammate", new ChatResponder("bob")),
      new HeldResponderCase("no one", null)
    ])("starts on and answers with the chat's teammate, with no mentions and no way to choose another, when the chat holds $held", async ({ responder }) => {
      await open(responder);

      expect(summary()).toContain("Alice");
      await choose();
      expect(labels()).toContain(Resources.formatEditTeammate("@Alice"));
      expect(labels()).not.toContain(Resources.chooseResponderLabel);
      expect(document.querySelectorAll(".nol-teamrun-other-provider")).toHaveLength(0);
      await userEvent.keyboard("{Escape}");
      await type("@");
      await fixture.whenStable();
      expect(names()).toEqual([]);
      await type("@Bob, look");
      await send();
      await Wait.until(() => expect(sent()).toHaveLength(1));
      expect([sent()[0]?.text, sent()[0]?.mentionedTeammateIds, sent()[0]?.responderTeammateId]).toEqual(["@Bob, look", [], "alice"]);
      await Wait.until(() => expect(box().value).toBe(""));

      expect(summary()).toContain("Alice");
      expect(TeammateFixture.respondersSetIn(context, "c1")).toEqual([]);
    });

    it("keeps the chat's teammate once it left the chat, without setting another", async () => {
      const data = await open(new ChatResponder("alice"));
      data.members = [];
      context.emit(EventName.StateInvalidated, null);
      await fixture.whenStable();

      expect(summary()).toContain("Alice");
      expect(TeammateFixture.respondersSetIn(context, "c1")).toEqual([]);
    });
  });

  it("resolves a written name with spaces to its teammate, shows its initials, and offers it in completion", async () => {
    const data = new TeammateFixture(context);
    data.teammates.push(data.reviewer, new Teammate("code", "Code", null, "a1", Harness.Provider, null, null, "t", "t"));
    data.members.push(new ChatMember("c1", "reviewer", "t", null, false));
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await answerBy("reviewer");
    await render();
    expect(summary()).toContain("Code Reviewer");
    expect(buttonLabel()?.startsWith("@Code Reviewer")).toBe(true);

    await type("@");
    await Wait.until(() => expect(names()).toContain("Code"));
    expect(names()).toContain("Code Reviewer");
    await key("Escape");
    await type("@code   reviewer, then @Code Reviewers");
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]?.mentionedTeammateIds).toEqual(["reviewer", "code"]);
    expect(sent()[0]?.responderTeammateId).toBe("reviewer");
  });

  it("sends to the teammate picked, and shows them on the picker, after the teammate is renamed", async () => {
    const data = new TeammateFixture(context);
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await render();
    await type("Ask @Bo");
    await Wait.until(() => expect(names()).toEqual(["Bob"]));
    await key("Enter");

    await ChatStoreService.of(context).updateTeammate("bob", new TeammateUpdateParams("bob", "Robert", undefined, undefined, undefined, undefined, undefined));
    await fixture.whenStable();
    const shown = summary();
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([data.teammates[0]?.name, shown?.includes("Robert"), sent()[0]?.text, sent()[0]?.mentionedTeammateIds])
      .toEqual(["Robert", true, "Ask @Robert", ["bob"]]);
  });

  it.each([
    { title: "to the teammate picked after Backspace leaves a first word that two teammates share", typed: "", text: "Ask @Anna Dev", id: "dev",
      name: "Anna Dev" },
    { title: "to the other teammate once their last word is typed after it", typed: " Docs", text: "Ask @Anna Docs", id: "docs", name: "Anna Docs" }
  ])("sends $title, and shows them on the picker", async ({ typed, text, id, name }) => {
    const data = new TeammateFixture(context);
    data.teammates.push(new Teammate("dev", "Anna Dev", null, "a1", Harness.Provider, null, null, "t", "t"),
      new Teammate("docs", "Anna Docs", null, "a1", Harness.Provider, null, null, "t", "t"));
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await render();
    await type("Ask @Anna De");
    await Wait.until(() => expect(names()).toEqual(["Anna Dev"]));
    await key("Enter");
    const end = box().value.trimEnd().length;
    box().setSelectionRange(end, end);
    await key("Backspace");
    const shortened = box().value.trimEnd();
    if (typed.length > 0)
      await type(`${shortened}${typed}`);
    const shown = summary();
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([shortened, shown?.includes(name), sent()[0]?.text.trimEnd(), sent()[0]?.mentionedTeammateIds]).toEqual(["Ask @Anna", true, text, [id]]);
  });

  it("completes a name with spaces across the space it's typed with, writing the whole name as one mention", async () => {
    const data = new TeammateFixture(context);
    data.teammates.push(data.reviewer, new Teammate("code", "Code", null, "a1", Harness.Provider, null, null, "t", "t"));
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await render();

    await type("Ask @code r");
    await Wait.until(() => expect(names()).toEqual(["Code Reviewer"]));
    await key("Enter");
    await type(`${box().value}please`);
    const chips = [...root().querySelectorAll(".nol-mention-chip")].map(t => t.textContent?.replaceAll("\u200b", "").trim());
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([chips, sent()[0]?.text, sent()[0]?.mentionedTeammateIds]).toEqual([["@Code Reviewer"], "Ask @Code Reviewer please", ["reviewer"]]);
  });

  it("opens the mention list on the card, a field's width wide, its bottom on the field's top at the field's start, with the card low in the window", async () => {
    new TeammateFixture(context);
    await prepare();
    await render();
    root().style.marginTop = "24rem";

    await type("@");
    await Wait.until(() => expect(names()).toContain("Alice"));
    const field = box().getBoundingClientRect();
    const list = Required.of(document.querySelector("nol-mention-list")).getBoundingClientRect();

    expect(getComputedStyle(Required.of(root().querySelector(".nol-teamrun-composer-card"))).position).toBe("relative");
    expect([list.left - field.left, list.width - field.width, list.bottom - field.top].map(t => Math.abs(t) < 0.5)).toEqual([true, true, true]);
  });

  it("clears the field and the text it draws once a message that wraps past two lines with a mention is sent, leaving only the placeholder at the field's first height", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await render();
    const empty = box().getBoundingClientRect().height;
    const line = Number.parseFloat(getComputedStyle(box()).lineHeight);
    const words = "thank you for looking at the build and the tests, ".repeat(12);
    const copy = Required.of(root().querySelector<HTMLElement>(".nol-mention-backdrop"));
    const drawnWidth = (): number => {
      const drawn = document.createRange();
      drawn.selectNodeContents(copy);
      return [...drawn.getClientRects()].reduce((width, t) => width + t.width, 0);
    };
    await type(`${words}@Ali`);
    await Wait.until(() => expect(names()).toContain("Alice"));
    await key("Enter");
    const grown = box().getBoundingClientRect().height;
    const typed = drawnWidth();
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    await Wait.until(() => expect(box().value).toBe(""));

    expect([grown - empty > line * 2, typed > 0]).toEqual([true, true]);
    expect([sent()[0]?.text, copy.textContent?.replaceAll("\u200b", ""), copy.querySelectorAll(".nol-mention-chip").length]).toEqual([`${words}@Alice`, "", 0]);
    expect(drawnWidth()).toBeLessThan(0.5);
    expect(Math.abs(box().getBoundingClientRect().height - empty)).toBeLessThan(0.5);
    expect([box().placeholder, box().matches(":placeholder-shown")]).toEqual([Resources.composerPlaceholder, true]);
  });

  describe("quoting selected text", () => {
    const quoteIn = async (markdown: string, conversationId: string = "c1"): Promise<void> => {
      CommandTargetsService.of(context).quote(conversationId, markdown);
      await fixture.whenStable();
    };

    it("puts the quote at the caret on a line of its own, the caret under it, and one Undo takes it out", async () => {
      await prepare();
      await render();
      await ready();
      await type("Before after");
      box().setSelectionRange(7, 7);

      await quoteIn("One.\n\nTwo.");
      const quoted = [box().value, box().selectionStart, box().selectionEnd, document.activeElement === box(), sent().length];
      document.execCommand("undo");
      await fixture.whenStable();

      const head = "Before \n> One.\n> \n> Two.\n\n";
      expect(quoted).toEqual([`${head}after`, head.length, head.length, true, 0]);
      expect(box().value).toBe("Before after");
    });

    it("keeps an earlier quote when a second one comes, and the text typed under them", async () => {
      await prepare();
      await render();
      await ready();

      await quoteIn("One.");
      await quoteIn("Two.");
      document.execCommand("insertText", false, "Both.");
      await fixture.whenStable();

      expect(box().value).toBe("> One.\n\n> Two.\n\nBoth.");
    });

    it.each([
      new QuoteWayCase("Quote put in", async () => quoteIn("Ask @Alice first.")),
      new QuoteWayCase("the person typed", async () => type("> Ask @Alice first.\n\n"))
    ])("marks and starts no one for a teammate named in a quote $way, and marks one named under it", async ({ quoteAsync }) => {
      new TeammateFixture(context);
      await prepare();
      await render();
      await ready();
      const marks = (): (string | null)[] => [...root().querySelectorAll(".nol-mention-chip")].map(t => t.textContent?.replaceAll("\u200b", "").trim() ?? null);

      await quoteAsync();
      box().focus();
      document.execCommand("insertText", false, "@Ali");
      await Wait.until(() => expect(names()).toContain("Alice"));
      await key("Enter");
      const under = marks();
      await type("> Ask @Alice first.\n\nAgreed.");
      expect([under, marks()]).toEqual([["@Alice"], []]);
      await send();
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([sent()[0]?.text, sent()[0]?.mentionedTeammateIds]).toEqual(["> Ask @Alice first.\n\nAgreed.", []]);
    });

    it("shows a teammate picked from the list in a quoted line as plain text and doesn't start them", async () => {
      new TeammateFixture(context);
      await prepare();
      await render();
      await ready();

      await type("> @Ali");
      await Wait.until(() => expect(names()).toContain("Alice"));
      await key("Enter");
      const picked = [box().value.trimEnd(), root().querySelectorAll(".nol-mention-chip").length];
      await type(`${box().value.trimEnd()}\n\nAgreed.`);
      await send();
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect(picked).toEqual(["> @Alice", 0]);
      expect([sent()[0]?.text, sent()[0]?.mentionedTeammateIds]).toEqual(["> @Alice\n\nAgreed.", []]);
    });

    it("takes a quote while the chat's unsent message is still read, and keeps both", async () => {
      const stored = new StoredDrafts(context);
      stored.store("c1", "Typed before.");
      const read = stored.holdRead();
      await prepare();
      fixture = TestBed.createComponent(ComposerComponent);
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();

      CommandTargetsService.of(context).quote("c1", "One.");
      const early = box().value.trim();
      read.resolve(null);
      await fixture.whenStable();

      expect([early, box().value.trimEnd()]).toEqual(["> One.", "Typed before.\n\n> One."]);
    });
  });

  describe("with Send held back", () => {
    const models = (takesImages: boolean = true): JsonValue => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, takesImages)]);
    const write = (text: string): void => {
      box().value = text;
      box().setSelectionRange(text.length, text.length);
      box().dispatchEvent(new Event("input", { bubbles: true }));
    };
    const submitBy = async (way: string): Promise<void> => way === "Enter" ? key("Enter") : click(Required.of(sendButton()));
    const waitingNote = (): Element | null => root().querySelector(".nol-teamrun-composer-secret-waiting");
    const isFaded = (): boolean => !Object.isNull(root().querySelector(".nol-teamrun-composer-idle"));
    const heldStop = (): HTMLButtonElement | null => root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop");
    const escape = async (): Promise<void> => {
      box().addEventListener("keydown", t => fixture.componentInstance.stopOnEscape(t), { once: true });
      await key("Escape");
    };
    const unsentReasons = (): readonly (string | null)[] => context.shownNotices(Resources.messageNotSentNotice).map(t => t.text);
    const listTwoChats = (members: readonly ChatMember[]): void => void context
      .answer(MethodName.ChatList, () => [SampleData.conversation, new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp)].map(t => t.toJson()))
      .answer(MethodName.ChatListMembers, t => members.filter(u => u.chatId === ChatIdParams.fromJson(t).chatId).map(u => u.toJson()));

    it("clears the box when Enter comes before the window has redrawn it with what was typed", async () => {
      context.answer(MethodName.MessageSend, answered);
      await prepare();
      await render();
      await ready();

      write("hello");
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await fixture.whenStable();

      expect([sent()[0]?.text, box().value, holds()]).toEqual(["hello", "", SendHold.Empty]);
    });

    it("clears the box when Enter comes as soon as the unsent message read from the runtime is in it", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.DraftRead, () => reading.promise);
      await prepare();
      fixture = TestBed.createComponent(ComposerComponent);
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      const during = holds();

      reading.resolve(SampleData.draftState(new Draft("c1", "hello", [], [], 3, SampleData.timestamp)));
      await Wait.until(() => expect(box().value).toBe("hello"));
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await fixture.whenStable();

      expect([during?.split(",").includes(SendHold.ReadsDraft), sent()[0]?.text, box().value]).toEqual([true, "hello", ""]);
    });

    it("clears the box when Enter comes as soon as its chat shows again with a message that isn't saved yet", async () => {
      new StoredDrafts(context);
      context.answer(MethodName.MessageSend, answered);
      await prepare();
      await render();
      await ready();
      await type("hello");

      fixture.componentRef.setInput("conversationId", "c2");
      fixture.detectChanges();
      const other = box().value;
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      const back = box().value;
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await fixture.whenStable();

      expect([other, back, sent()[0]?.text, box().value]).toEqual(["", "hello", "hello", ""]);
    });

    it.each(["Enter", "a click on Send"])("sends once the chosen model list is read, for %s that came during the read, and keeps the text as it was", async way => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      const before = [holds(), sendButton()?.disabled];

      await submitBy(way);
      const during = [box().value, box().readOnly, sendButton()?.disabled, sent().length];
      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await Wait.until(() => expect(box().value).toBe(""));

      expect([before, during, sent()[0]?.text, box().readOnly]).toEqual([[SendHold.ReadsModels, false], ["hello", true, true, 0], "hello", false]);
    });

    it("says that a message waits for the keyring only while its provider's list waits for a saved key, and sends it afterwards", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      const waits = async (ids: readonly string[]): Promise<string | undefined> => {
        context.emit(EventName.ModelListWaitsChanged, ids.map(t => new ModelListSource(t, null).toJson()));
        await fixture.whenStable();
        return waitingNote()?.textContent;
      };

      const unsent = await waits(["a1"]);
      await waits([]);
      await submitBy("Enter");
      const said = [await waits([]), await waits(["a2"]), await waits(["a1"]), await waits([])];
      await waits(["a1"]);
      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await Wait.until(() => expect(waitingNote()).toBeNull());

      const words = KeyringWait.textOf(navigator.platform, Resources.secretWaiting);
      expect([unsent, ...said]).toEqual([undefined, undefined, undefined, words, undefined]);
      expect(sent()[0]?.text).toBe("hello");
    });

    it.each(["Stop", "Escape"])("gives a message that waits for the keyring back at once, without a reason, for %s", async way => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await submitBy("Enter");
      await escape();
      const before = [heldStop(), box().readOnly, isFaded()];
      context.emit(EventName.ModelListWaitsChanged, [new ModelListSource("a1", null).toJson()]);
      await fixture.whenStable();
      const isFadedWithWords = isFaded();

      if (way === "Stop")
        await click(Required.of(heldStop()));
      else
        await escape();
      await Wait.until(() => expect(box().readOnly).toBe(false));
      const back = [box().value, sent().length, unsentReasons(), waitingNote(), heldStop()];
      await submitBy("Enter");
      const again = box().readOnly;
      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect(before).toEqual([null, true, true]);
      expect(isFadedWithWords).toBe(false);
      expect(back).toEqual(["hello", 0, [], null, null]);
      expect(again).toBe(true);
    });

    it.each(["Enter", "a click on Send"])("sends once the models of every teammate the message names are read, for %s that came during the read", async way => {
      const reading = new DeferredResponse();
      const data = new TeammateFixture(context);
      data.teammates.push(new Teammate("zoe", "Zoe", null, "claude-1", Harness.Provider, null, null, "t", "t"));
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()])
        .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "claude-1" ? reading.promise : models());
      await prepare();
      await render();
      await ready();
      await type("@Bob @Zoe hello");
      await ready();
      const before = holds();

      await submitBy(way);
      const during = [box().value, sent().length];
      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([before, during, sent()[0]?.mentionedTeammateIds]).toEqual([SendHold.ReadsModels, ["@Bob @Zoe hello", 0], ["bob", "zoe"]]);
    });

    it("sends nothing and gives the box back when the read says the model takes no images", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      answering("gpt-5");
      await prepare();
      await render();
      await pick([imageFile("image.png")]);
      await type("what is this?");

      await key("Enter");
      reading.resolve(models(false));
      await Wait.until(() => expect(alert()).toBe(Resources.modelImagesUnsupported));
      await Wait.until(() => expect(box().readOnly).toBe(false));

      expect([sent().length, box().value, holds(), unsentReasons()]).toEqual([0, "what is this?", SendHold.ImagesUnsupported, [Resources.modelImagesUnsupported]]);
    });

    it("leaves the message unsent in its chat when another chat is shown during the read, whose box takes text at once", async () => {
      const stored = new StoredDrafts(context);
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await key("Enter");

      fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect([box().value, box().readOnly]).toEqual(["", false]));
      reading.resolve(models());
      await ready();
      fixture.componentRef.setInput("conversationId", "c1");
      await Wait.until(() => expect(box().value).toBe("hello"));

      expect([sent().length, box().readOnly, stored.textOf("c1"), unsentReasons()]).toEqual([0, false, "hello", [Resources.heldMessageLeft]]);
    });

    it.each(["goes", "fails"])("sends only its own text, teammates and files when the chat's other tab writes a message during the read, and the send %s", async end => {
      const reading = new DeferredResponse();
      new TeammateFixture(context);
      new StoredDrafts(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      const first = fixture;
      document.body.append(root());
      await type("@Bob one");
      await pick([new File(["one"], "one.txt", { type: "text/plain" })]);
      await key("Enter");
      await render();
      const other = fixture;
      const before = box().value;
      await type("@Alice two");
      await pick([new File(["two"], "two.txt", { type: "text/plain" })]);
      fixture = first;
      await fixture.whenStable();
      const apart = [box().value, fileNames()];
      if (end === "fails")
        context.fail(MethodName.MessageSend, "Busy.");

      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await Wait.until(() => expect(box().readOnly).toBe(false));
      await other.whenStable();
      const shown = [first, other].map(t => {
        fixture = t;
        return [box().value, fileNames()];
      });
      const left = end === "goes" ? ["@Alice two", ["two.txt"]] : ["@Alice two\n\n@Bob one", ["two.txt", "one.txt"]];

      expect([before, apart, sent().map(t => [t.text, t.mentionedTeammateIds, t.attachments.map(u => u.name)]), shown])
        .toEqual(["", ["@Bob one", ["one.txt"]], [["@Bob one", ["bob"], ["one.txt"]]], [left, left]]);
    });

    it("gives the message to the chat's other tab when its own tab closes right after Enter, and sends nothing", async () => {
      const reading = new DeferredResponse();
      const stored = new StoredDrafts(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      const first = fixture;
      await type("hello");
      await render();
      const other = fixture;
      fixture = first;
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      first.destroy();
      fixture = other;
      await Wait.until(() => expect(box().value).toBe("hello"));
      reading.resolve(models());
      await ready();
      await Wait.until(() => expect(stored.textOf("c1")).toBe("hello"));

      expect([sent().length, box().value, box().readOnly, unsentReasons()]).toEqual([0, "hello", false, [Resources.heldMessageLeft]]);
    });

    it("gives the message back when the model list can't be read, and sends it once at the next Enter", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await key("Enter");

      reading.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
      await Wait.until(() => expect(box().readOnly).toBe(false));
      const back = [box().value, sent().length, holds(), unsentReasons()];
      await key("Enter");
      await Wait.until(() => expect(box().value).toBe(""));

      expect([back, sent().map(t => t.text), unsentReasons()]).toEqual([["hello", 0, "", [Resources.heldMessageModelsUnread]], ["hello"], []]);
    });

    it("gives the message back when the account chosen before Enter lacks the chosen model, and sends it with its default at the next Enter", async () => {
      const reading = new DeferredResponse();
      const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
        .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "a3" ? reading.promise : models());
      answering("gpt-5", "high");
      await prepare();
      await render();
      await ready();
      await chooseProvider();
      await click(item("Personal · This computer"));
      await type("hello");
      await key("Enter");
      const during = [box().readOnly, sent().length];

      reading.resolve(SampleData.catalog([new ProviderModel("gpt-6", "GPT-6", "", ["high"], true, null, true)]));
      await Wait.until(() => expect(box().readOnly).toBe(false));
      const back = [box().value, sent().length, holds(), unsentReasons()];
      await key("Enter");
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([during, back, chosen()?.providerId, chosen()?.model, sent()[0]?.requested]).toEqual([[true, 0], ["hello", 0, "", [Resources.heldMessageChanged]], "a3", null, null]);
    });

    it("gives the message back when a list that failed before fails again during the wait, and sends it at the next Enter", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).fail(MethodName.ProviderModelCatalog, "offline");
      await prepare();
      await render();
      await ready();
      context.answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await refreshModels();
      await type("hello");
      await key("Enter");
      const during = [box().readOnly, sent().length];

      reading.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
      await Wait.until(() => expect(box().readOnly).toBe(false));
      const back = [box().value, sent().length, holds(), unsentReasons()];
      await key("Enter");
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([during, back, sent()[0]?.text]).toEqual([[true, 0], ["hello", 0, "", [Resources.heldMessageModelsUnread]], "hello"]);
    });

    it("gives the message back when a teammate named again after a failed read can't be read again", async () => {
      const reading = new DeferredResponse();
      const data = new TeammateFixture(context);
      let isFailing = true;
      data.teammates.push(new Teammate("zoe", "Zoe", null, "claude-1", Harness.Provider, null, null, "t", "t"));
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()])
        .answer(MethodName.ProviderModelCatalog, t => {
          if (ProviderListModelsParams.fromJson(t).providerId !== "claude-1")
            return models();
          if (isFailing)
            throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
          return reading.promise;
        });
      await prepare();
      await render();
      await type("@Zoe hello");
      await ready();
      await type("hello");
      await ready();
      isFailing = false;
      await type("@Zoe hello");
      await Wait.until(() => expect(holds()).toBe(SendHold.ReadsModels));
      await key("Enter");
      const during = [box().readOnly, sent().length];

      reading.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
      await Wait.until(() => expect(box().readOnly).toBe(false));

      expect([during, box().value, sent().length, unsentReasons()]).toEqual([[true, 0], "@Zoe hello", 0, [Resources.heldMessageModelsUnread]]);
    });

    it("sends once the lists it waits for are read, when another teammate's list had failed before", async () => {
      const reading = new DeferredResponse();
      const data = new TeammateFixture(context);
      data.teammates.push(new Teammate("zoe", "Zoe", null, "claude-1", Harness.Provider, null, null, "t", "t"),
        new Teammate("max", "Max", null, "a3", Harness.Provider, null, null, "t", "t"));
      const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
      context.answer(MethodName.MessageSend, answered)
        .answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson(), providerOf("claude").toJson()])
        .answer(MethodName.ProviderModelCatalog, t => {
          const provider = ProviderListModelsParams.fromJson(t).providerId;
          if (provider === "claude-1")
            throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
          return provider === "a3" ? reading.promise : models();
        });
      await prepare();
      await render();
      await type("@Zoe hello");
      await ready();
      await type("@Zoe @Max hello");
      await Wait.until(() => expect(holds()).toBe(SendHold.ReadsModels));
      await key("Enter");
      const during = [box().readOnly, sent().length];

      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([during, sent()[0]?.mentionedTeammateIds]).toEqual([[true, 0], ["zoe", "max"]]);
    });

    it("gives the message back when another provider is chosen during the read, and sends it to that one at the next Enter", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()])
        .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).kind === "codex" ? reading.promise : models());
      await prepare();
      await render();
      await type("hello");
      await key("Enter");

      await click(picker());
      await click(Required.of(document.querySelector<HTMLElement>(".nol-teamrun-other-provider")));
      await Wait.until(() => expect(box().readOnly).toBe(false));
      reading.resolve(models());
      await ready();
      const back = [box().value, sent().length, unsentReasons()];
      await key("Enter");
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([back, chosen()?.providerId]).toEqual([["hello", 0, [Resources.heldMessageChanged]], "claude-1"]);
    });

    it("gives the message back when another teammate is chosen during the read, and sends it to that one at the next Enter", async () => {
      const reading = new DeferredResponse();
      new TeammateFixture(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await key("Enter");
      const during = box().readOnly;

      await click(picker());
      await click(item(Resources.chooseResponderLabel));
      await click(item("Bob"));
      await Wait.until(() => expect(box().readOnly).toBe(false));
      reading.resolve(models());
      await ready();
      const back = [box().value, sent().length, unsentReasons()];
      await key("Enter");
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([during, back, sent()[0]?.responderTeammateId]).toEqual([true, ["hello", 0, [Resources.heldMessageChanged]], "bob"]);
    });

    it.each(["arrives", "fails"])("keeps a message it held until a read of the chat's teammates that starts meanwhile ends, when that read %s after the models", async end => {
      const reading = new DeferredResponse();
      const members = new DeferredResponse();
      const data = new TeammateFixture(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await key("Enter");
      const reads = context.count(MethodName.ChatListMembers);
      context.answer(MethodName.ChatListMembers, () => members.promise);
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBeGreaterThan(reads));

      reading.resolve(models());
      await Wait.until(() => expect(holds()?.split(",").includes(SendHold.ReadsModels)).toBe(false));
      await fixture.whenStable();
      const between = [box().value, box().readOnly, sent().length, unsentReasons()];
      if (end === "arrives")
        members.resolve(data.members.map(t => t.toJson()));
      else
        members.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
      await Wait.until(() => expect(box().readOnly).toBe(false));

      expect(between).toEqual(["hello", true, 0, []]);
      expect([box().value, sent().map(t => t.text), unsentReasons()])
        .toEqual(end === "arrives" ? ["", ["hello"], []] : ["hello", [], [Resources.heldMessageTeammatesUnread]]);
    });

    it("sends a message it held once, at the end of the first read of the chat's teammates, when those reads keep starting again", async () => {
      const reading = new DeferredResponse();
      const members = [new DeferredResponse(), new DeferredResponse(), new DeferredResponse()];
      const data = new TeammateFixture(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await key("Enter");
      const reads = context.count(MethodName.ChatListMembers);
      const again = async (count: number): Promise<void> => {
        context.emit(EventName.StateInvalidated, null);
        await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBe(reads + count));
      };
      context.answer(MethodName.ChatListMembers, () => Required.of(members[context.count(MethodName.ChatListMembers) - reads - 1]).promise);
      await again(1);
      reading.resolve(models());
      await Wait.until(() => expect(holds()?.split(",").includes(SendHold.ReadsModels)).toBe(false));
      context.emit(EventName.StateInvalidated, null);
      const held = [box().readOnly, sent().length];

      const list = data.members.map(t => t.toJson());
      members[0]?.resolve(list);
      await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBe(reads + 2));
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await Wait.until(() => expect(box().value).toBe(""));
      members[1]?.resolve(list);
      await again(3);
      members[2]?.resolve(list);
      await ready();

      expect([held, sent().map(t => t.text), unsentReasons()]).toEqual([[true, 0], ["hello"], []]);
    });

    it.each([new ChatMember("c1", "alice", "t", null, false, "read-only"), new ChatMember("c1", "alice", "t", null, false, null, new ChatMemberSettings("gpt-5-mini", null))])(
      "gives a message back as changed, not as unread, when the read of the chat's teammates it waits for brings other choices: $mode, $settings.model", async member => {
        const reading = new DeferredResponse();
        const members = new DeferredResponse();
        new TeammateFixture(context);
        context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
        await prepare();
        await render();
        await type("hello");
        await key("Enter");
        const reads = context.count(MethodName.ChatListMembers);
        context.answer(MethodName.ChatListMembers, () => members.promise);
        context.emit(EventName.StateInvalidated, null);
        await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBeGreaterThan(reads));
        reading.resolve(models());
        await Wait.until(() => expect(holds()?.split(",").includes(SendHold.ReadsModels)).toBe(false));
        await fixture.whenStable();
        const between = [box().readOnly, unsentReasons()];

        members.resolve([member.toJson()]);
        await Wait.until(() => expect(box().readOnly).toBe(false));

        expect([between, box().value, sent().length, unsentReasons()]).toEqual([[true, []], "hello", 0, [Resources.heldMessageChanged]]);
      });

    it("waits for the newer read of the chat's teammates when it overtakes the one it waited for, and sends once", async () => {
      const reading = new DeferredResponse();
      const members = [new DeferredResponse(), new DeferredResponse()];
      const data = new TeammateFixture(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      const store = await prepare();
      await render();
      await type("hello");
      await key("Enter");
      const reads = context.count(MethodName.ChatListMembers);
      context.answer(MethodName.ChatListMembers, () => Required.of(members[context.count(MethodName.ChatListMembers) - reads - 1]).promise);
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBe(reads + 1));
      reading.resolve(models());
      await Wait.until(() => expect(holds()?.split(",").includes(SendHold.ReadsModels)).toBe(false));
      await fixture.whenStable();
      const other = store.send("@Bob hi", "c1", [], ["bob"], "alice");
      await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBe(reads + 2));

      const list = data.members.map(t => t.toJson());
      members[0]?.resolve(list);
      await fixture.whenStable();
      const between = [box().value, box().readOnly, sent().map(t => t.text), unsentReasons()];
      members[1]?.resolve(list);
      await other;
      await Wait.until(() => expect(box().readOnly).toBe(false));

      expect(between).toEqual(["hello", true, ["@Bob hi"], []]);
      expect([box().value, sent().map(t => t.text), unsentReasons()]).toEqual(["", ["@Bob hi", "hello"], []]);
    });

    it.each([false, true])("sends a message it held once when a chat beside it is selected during the read, with the teammates read again meanwhile: %s", async isAgain => {
      const reading = new DeferredResponse();
      listTwoChats(new TeammateFixture(context).members);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      const store = await prepare();
      await render();
      await type("hello");
      await key("Enter");
      await store.selectConversation("c2");
      if (isAgain) {
        const reads = context.count(MethodName.ChatListMembers);
        context.emit(EventName.StateInvalidated, null);
        await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBe(reads + 2));
      }
      await Wait.until(() => expect(store.areMembersKnown("c2")).toBe(true));
      const held = [box().value, box().readOnly, sent().length];

      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await Wait.until(() => expect(box().value).toBe(""));

      expect([held, sent().map(t => [t.chatId, t.text]), unsentReasons()]).toEqual([["hello", true, 0], [["c1", "hello"]], []]);
    });

    it("sends a message held in a chat that isn't the selected one once the models are read", async () => {
      const reading = new DeferredResponse();
      listTwoChats(new TeammateFixture(context).members);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      const store = await prepare();
      await store.selectConversation("c2");
      await render();
      await type("hello");
      await key("Enter");
      const held = [store.holdsMembers("c1"), box().readOnly, sent().length];

      reading.resolve(models());
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([held, sent()[0]?.chatId, unsentReasons()]).toEqual([[false, true, 0], "c1", []]);
    });

    it("gives a message back as unread when a chat beside it is selected and its own teammates can't be read again", async () => {
      const reading = new DeferredResponse();
      listTwoChats(new TeammateFixture(context).members);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      const store = await prepare();
      await render();
      await type("hello");
      await key("Enter");
      await store.selectConversation("c2");
      context.answer(MethodName.ChatListMembers, t => {
        if (ChatIdParams.fromJson(t).chatId === "c1")
          throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
        return [];
      });
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(store.areMembersKnown("c1")).toBe(false));
      const held = [box().value, box().readOnly];

      reading.resolve(models());
      await Wait.until(() => expect(box().readOnly).toBe(false));

      expect([held, box().value, sent().length, unsentReasons()]).toEqual([["hello", true], "hello", 0, [Resources.heldMessageTeammatesUnread]]);
    });

    it("says nothing of a held message whose chat is deleted during the read, and never sends it", async () => {
      const reading = new DeferredResponse();
      new TeammateFixture(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await key("Enter");
      const held = box().readOnly;

      context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
      fixture.destroy();
      reading.resolve(models());
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

      expect([held, sent().length, unsentReasons()]).toEqual([true, 0, []]);
    });

    it.each(["shows another chat", "closes the chat"])("gives a message back once, and never sends it, when the person %s while the chat's teammates are read again", async way => {
      const reading = new DeferredResponse();
      const members = new DeferredResponse();
      const data = new TeammateFixture(context);
      const stored = new StoredDrafts(context);
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, () => reading.promise);
      await prepare();
      await render();
      await type("hello");
      await key("Enter");
      const reads = context.count(MethodName.ChatListMembers);
      context.answer(MethodName.ChatListMembers, () => members.promise);
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBeGreaterThan(reads));
      reading.resolve(models());
      await Wait.until(() => expect(holds()?.split(",").includes(SendHold.ReadsModels)).toBe(false));

      if (way === "closes the chat")
        fixture.destroy();
      else
        fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect(unsentReasons()).toEqual([Resources.heldMessageLeft]));
      members.resolve(data.members.map(t => t.toJson()));
      await Wait.until(() => expect(stored.textOf("c1")).toBe("hello"));
      await Wait.until(() => expect(ChatStoreService.of(context).areMembersKnown("c1")).toBe(true));

      expect([sent().length, unsentReasons()]).toEqual([0, [Resources.heldMessageLeft]]);
    });

    it.each(["the teammate who answers", "the one teammate it names"])("keeps the message until the next Enter when the read shows that %s may work without asking", async who => {
      const reading = new DeferredResponse();
      const data = new TeammateFixture(context);
      const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
      const catalog = SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false, modes, "auto");
      data.teammates = [new Teammate("bob", "Bob", null, "a3", Harness.Provider, null, null, "t", "t", null, "full-access"), data.alice];
      data.members.push(new ChatMember("c1", "bob", "t", null, false));
      context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
        .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "a3" ? reading.promise : catalog);
      await prepare();
      if (who === "the teammate who answers")
        await answerBy("bob");
      await render();
      const text = who === "the one teammate it names" ? "@Bob hello" : "hello";
      await type(text);
      await Wait.until(() => expect(holds()).toBe(SendHold.ReadsModels));
      await key("Enter");
      const during = [risky(), box().readOnly];

      reading.resolve(catalog);
      await Wait.until(() => expect(risky()?.textContent?.trim()).toBe(Resources.unrestrictedModeGlyph));
      await Wait.until(() => expect(box().readOnly).toBe(false));
      const back = [box().value, sent().length, unsentReasons()];
      await key("Enter");
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([during, back, sent()[0]?.text]).toEqual([[null, true], [text, 0, [Resources.heldMessageChanged]], text]);
    });

    describe("while its chat is read", () => {
      const page = (): JsonValue => SampleData.page([SampleData.userMessage], false, false).toJson();
      const open = async (chat: DeferredResponse, list: DeferredResponse): Promise<void> => {
        context.answer(MethodName.MessageSend, answered).answer(MethodName.MessagePage, () => chat.promise).answer(MethodName.ProviderModelCatalog, () => list.promise);
        configure();
        const store = ChatStoreService.of(context);
        await Wait.until(() => expect(store.loaded()).toBe(true));
        void store.selectConversation("c1");
        await render();
        await type("hello");
      };
      const state = (): (string | boolean | null | undefined)[] => [holds(), sendButton()?.disabled];

      it.each(["Enter", "a click on Send"])("keeps Send on once the models are read, and sends once the chat is read too, for %s in between", async way => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        await open(chat, list);
        const both = state();

        list.resolve(models());
        await ready();
        const between = state();
        await submitBy(way);
        const held = [box().value, box().readOnly, sent().length];
        chat.resolve(page());
        await Wait.until(() => expect(sent()).toHaveLength(1));
        await Wait.until(() => expect(box().value).toBe(""));

        expect([both, between, held]).toEqual([[`${SendHold.ReadsChat},${SendHold.ReadsModels}`, false], [SendHold.ReadsChat, false], ["hello", true, 0]]);
        expect([sent().map(t => t.text), state()]).toEqual([["hello"], [SendHold.Empty, true]]);
      });

      it.each(["Enter", "a click on Send"])("keeps Send on once the chat is read, and sends once the models are read too, for %s before either", async way => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        await open(chat, list);

        await submitBy(way);
        chat.resolve(page());
        await Wait.until(() => expect(holds()).toBe(`${SendHold.Preparing},${SendHold.ReadsModels}`));
        const held = [box().value, sent().length];
        list.resolve(models());
        await Wait.until(() => expect(sent()).toHaveLength(1));
        await Wait.until(() => expect(box().value).toBe(""));

        expect([held, sent().map(t => t.text)]).toEqual([["hello", 0], ["hello"]]);
      });

      it("gives a message it held back when a reply in the chat is stopped before the chat is read", async () => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        await open(chat, list);
        list.resolve(models());
        await ready();
        context.emit(EventName.MessageUpdated, SampleData.reply.toJson());
        await fixture.whenStable();
        await key("Enter");
        const held = [box().readOnly, holds()?.split(",").includes(SendHold.ReadsChat)];

        context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson());
        await Wait.until(() => expect(box().readOnly).toBe(false));

        expect([held, box().value, sent().length, context.count(MethodName.WaitingMessageAdd)]).toEqual([[true, true], "hello", 0, 0]);
        expect(unsentReasons()).toEqual([Resources.heldMessageStopped]);
      });

      it.each([{ read: SendHold.ReadsChat, way: "Enter" }, { read: SendHold.ReadsChat, way: "a click on Send" },
        { read: SendHold.ReadsModels, way: "Enter" }, { read: SendHold.ReadsModels, way: "a click on Send" }])(
        "keeps Send off while TeamRun acts beside $read, and never sends what $way asked for meanwhile", async ({ read, way }) => {
          const chat = new DeferredResponse();
          const list = new DeferredResponse();
          const acting = new DeferredResponse();
          new TeammateFixture(context);
          context.answer(MethodName.ChatAddMember, () => acting.promise);
          await open(chat, list);
          if (read === SendHold.ReadsChat)
            list.resolve(models());
          else
            chat.resolve(page());
          await Wait.until(() => expect(holds()).toBe(read));

          const adding = ChatStoreService.of(context).addMember("c1", "bob");
          await fixture.whenStable();
          const during = holds()?.split(",").toSorted();
          const isOff = sendButton()?.disabled;
          await submitBy(way);
          const kept = [box().value, box().readOnly];
          acting.resolve(new ChatMember("c1", "bob", "t", null, false).toJson());
          await adding;
          chat.resolve(page());
          list.resolve(models());
          await Wait.until(() => expect(state()).toEqual(["", false]));

          expect([during, isOff, kept]).toEqual([[SendHold.Acting, read].toSorted(), true, ["hello", false]]);
          expect([box().value, sent().length]).toEqual(["hello", 0]);
        });

      const people = ["the chosen teammate", "a teammate the message names"];
      const levels = [new ProviderMode("ask", "Ask", null, false, false, false, true), new ProviderMode("auto", "Default", null, false, false, true),
        new ProviderMode("read-only", "Read Only", null, false, true), new ProviderMode("full-access", "Full Access", null, true)];
      const listed = (): JsonValue => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true),
        new ProviderModel("gpt-5-mini", "GPT-5 mini", "", ["high"], false, null, true)], true, false, null, false, levels, "auto");
      const hold = async (who: string, own: string | null, chat: DeferredResponse, list: DeferredResponse, members: DeferredResponse, plansFirst: boolean = false): Promise<void> => {
        const data = new TeammateFixture(context);
        data.teammates.push(new Teammate("zoe", "Zoe", null, "a1", Harness.Provider, null, null, "t", "t", null, own));
        context.answer(MethodName.ChatListMembers, () => members.promise);
        if (who === "the chosen teammate")
          context.answer(MethodName.ChatList, () => [SampleData.conversation.withResponder(new ChatResponder("zoe")).withPlanFirst(plansFirst).toJson()]);
        await open(chat, list);
        if (who !== "the chosen teammate")
          await type("@Zoe hello");
        await fixture.whenStable();
      };
      const zoe = (mode: string | null, settings: ChatMemberSettings | null = null, follows: boolean = false): JsonValue =>
        [new ChatMember("c1", "alice", "t", null, false).toJson(),
          new ChatMember("c1", "zoe", "t", null, false, mode, settings, null, null, [], [], null, follows).toJson()];

      it.each(people.flatMap(who => [{ who, name: "model", mode: null, settings: new ChatMemberSettings("gpt-5-mini", null) },
        { who, name: "effort", mode: null, settings: new ChatMemberSettings(null, "high") },
        { who, name: "speed", mode: null, settings: new ChatMemberSettings(null, null, "fast") }, { who, name: "narrower permissions", mode: "read-only", settings: null }]))(
        "sends a message it held once, with the $name that $who has in the chat, when the chat's first load brings them", async ({ who, mode, settings }) => {
          const chat = new DeferredResponse();
          const list = new DeferredResponse();
          const members = new DeferredResponse();
          await hold(who, "auto", chat, list, members);
          list.resolve(listed());
          chat.resolve(page());
          await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
          await key("Enter");
          const held = [box().readOnly, sent().length];

          members.resolve(zoe(mode, settings));
          await Wait.until(() => expect(sent()).toHaveLength(1));
          await Wait.until(() => expect(box().value).toBe(""));
          await ready();

          expect([held, sent().length, sent()[0]?.requested, sent()[0]?.providerId]).toEqual([[true, 0], 1, null, null]);
          expect([sent()[0]?.responderTeammateId, sent()[0]?.mentionedTeammateIds].flat()).toContain("zoe");
        });

      it.each(people.flatMap(who => [{ who, own: "read-only", mode: "full-access", follows: false, marked: true },
        { who, own: "auto", mode: "full-access", follows: false, marked: true }, { who, own: "read-only", mode: "auto", follows: false, marked: false },
        { who, own: "ask", mode: "auto", follows: false, marked: false }, { who, own: "read-only", mode: null, follows: true, marked: false }]))(
        "gives a message it held back when the first load lets $who, shown as $own, work as $mode (the provider's default: $follows), and sends it at the next Enter",
        async ({ who, own, mode, follows, marked }) => {
          const chat = new DeferredResponse();
          const list = new DeferredResponse();
          const members = new DeferredResponse();
          await hold(who, own, chat, list, members);
          const text = box().value;
          list.resolve(listed());
          chat.resolve(page());
          await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
          const before = risky();
          await key("Enter");

          members.resolve(zoe(mode, null, follows));
          await Wait.until(() => expect(box().readOnly).toBe(false));
          await ready();
          const back = [box().value, sent().length, !Object.isNull(risky()), unsentReasons()];
          await key("Enter");
          await Wait.until(() => expect(sent()).toHaveLength(1));

          expect([before, back]).toEqual([null, [text, 0, marked, [Resources.heldMessageChanged]]]);
        });

      it.each(people.flatMap(who => ["the chat's teammates", "the chat's messages"].map(what => ({ who, what }))))(
        "gives a message it held for $who back when $what can't be read", async ({ who, what }) => {
          const chat = new DeferredResponse();
          const list = new DeferredResponse();
          const members = new DeferredResponse();
          await hold(who, null, chat, list, members);
          const text = box().value;
          list.resolve(listed());
          await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
          await key("Enter");
          const held = box().readOnly;

          if (what === "the chat's teammates") {
            chat.resolve(page());
            members.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
          }
          else
            chat.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
          await Wait.until(() => expect(box().readOnly).toBe(false));

          expect([held, box().value, sent().length, unsentReasons()]).toEqual([true, text, 0, [Resources.heldMessageTeammatesUnread]]);
        });

      it("sends a message it held when a chat beside it is selected before the first load has read the teammates", async () => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        const members = new DeferredResponse();
        listTwoChats([]);
        await hold("a teammate the message names", null, chat, list, members);
        list.resolve(listed());
        await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
        await key("Enter");
        const held = box().readOnly;

        context.answer(MethodName.MessagePage, page)
          .answer(MethodName.ChatListMembers, t => ChatIdParams.fromJson(t).chatId === "c1" ? zoe(null) : []);
        await ChatStoreService.of(context).selectConversation("c2");
        chat.resolve(page());
        await Wait.until(() => expect(sent()).toHaveLength(1));
        await Wait.until(() => expect(box().readOnly).toBe(false));

        expect([held, box().value, sent().length, unsentReasons()]).toEqual([true, String.empty, 1, []]);
      });

      it("gives a message it held back as left when a chat beside it is selected and its own messages can't be read", async () => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        const members = new DeferredResponse();
        listTwoChats([]);
        await hold("a teammate the message names", null, chat, list, members);
        list.resolve(listed());
        await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
        await key("Enter");
        const held = box().readOnly;

        context.answer(MethodName.MessagePage, page).answer(MethodName.ChatListMembers, () => []);
        await ChatStoreService.of(context).selectConversation("c2");
        chat.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
        await Wait.until(() => expect(box().readOnly).toBe(false));

        expect([held, box().value, sent().length, unsentReasons()]).toEqual([true, "@Zoe hello", 0, [Resources.heldMessageLeft]]);
      });

      it.each(people)("gives a message it held back when another model is chosen for %s after the first load", async who => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        const members = new DeferredResponse();
        await hold(who, null, chat, list, members);
        const text = box().value;
        await key("Enter");
        chat.resolve(page());
        members.resolve(zoe(null, new ChatMemberSettings("gpt-5-mini", null)));
        await Wait.until(() => expect(holds()).toBe(`${SendHold.Preparing},${SendHold.ReadsModels}`));
        const held = [box().readOnly, sent().length];

        const chosen = new ChatMemberSettings("gpt-5", null);
        context.answer(MethodName.ChatSetMemberSettings, () => new ChatMember("c1", "zoe", "t", null, false, null, chosen).toJson())
          .answer(MethodName.ChatListMembers, () => zoe(null, chosen));
        await ChatStoreService.of(context).setMemberSettings("c1", "zoe", chosen);
        await Wait.until(() => expect(box().readOnly).toBe(false));
        list.resolve(listed());
        await ready();

        expect([held, box().value, sent().length, unsentReasons()]).toEqual([[true, 0], text, 0, [Resources.heldMessageChanged]]);
      });

      it("waits for the chat's teammates when its waiting messages can't be read, then warns of one who works without asking", async () => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        const members = new DeferredResponse();
        const waiting = new DeferredResponse();
        const data = new TeammateFixture(context);
        data.teammates.push(new Teammate("zoe", "Zoe", null, "a1", Harness.Provider, null, null, "t", "t"));
        context.answer(MethodName.ChatListMembers, () => members.promise).answer(MethodName.WaitingMessageList, () => waiting.promise);
        await open(chat, list);
        await type("@Zoe hello");
        list.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false, null, false, modes, "auto"));
        chat.resolve(page());
        await Wait.until(() => expect(context.count(MethodName.WaitingMessageList)).toBe(1));
        await key("Enter");

        waiting.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
        await ready();
        const between = [box().readOnly, holds()?.split(",").includes(SendHold.ReadsChat), sent().length];
        members.resolve(zoe("full-access"));
        await Wait.until(() => expect(box().readOnly).toBe(false));

        expect([between, box().value, sent().length, risky()?.textContent?.trim()])
          .toEqual([[true, true, 0], "@Zoe hello", 0, Resources.unrestrictedModeGlyph]);
      });

      const settle = async (): Promise<boolean> => {
        const store = ChatStoreService.of(context);
        for (let turn = 0; turn < 1_000 && store.isLoadingChat("c1"); turn++)
          await Promise.resolve();
        return !store.isLoadingChat("c1");
      };

      it.each(people.flatMap(who => [{ who, what: "bring wider permissions" }, { who, what: "fail" }]))(
        "gives a message it held for $who back when the chat's reads $what before the window's next redraw", async ({ who, what }) => {
          const chat = new DeferredResponse();
          const list = new DeferredResponse();
          const members = new DeferredResponse();
          await hold(who, "ask", chat, list, members);
          const text = box().value;
          list.resolve(listed());
          chat.resolve(page());
          await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
          await Wait.until(() => expect(context.count(MethodName.ChatListMembers)).toBe(1));

          box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
          const redraws = holds();
          if (what === "fail")
            members.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
          else
            members.resolve(zoe("auto"));
          const isSettled = await settle();
          const isRedrawn = holds() !== redraws;
          await ready();
          await Wait.until(() => expect(holds()).toBe(""));

          expect([isSettled, isRedrawn, box().value, box().readOnly, sent().length]).toEqual([true, false, text, false, 0]);
        });

      it.each(people.flatMap(who => [{ who, outcome: "gives it back when that read fails", sends: 1 }, { who, outcome: "sends it when that read succeeds", sends: 2 }]))(
        "holds a message for $who while the chat's teammates are read again after a send, and $outcome", async ({ who, sends }) => {
          const data = new TeammateFixture(context);
          data.teammates.push(new Teammate("zoe", "Zoe", null, "a1", Harness.Provider, null, null, "t", "t", null, "ask"));
          data.members.push(new ChatMember("c1", "zoe", "t", null, false));
          const members = new DeferredResponse();
          context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderModelCatalog, listed);
          const store = await prepare();
          if (who === "the chosen teammate")
            await answerBy("zoe");
          await render();
          await ready();
          await type(who === "the chosen teammate" ? "again" : "@Zoe again");
          const text = box().value;
          context.answer(MethodName.ChatListMembers, () => members.promise);
          const first = store.send("@Zoe hello", "c1", [], ["zoe"], "alice");
          await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
          await key("Enter");
          const held = [box().readOnly, sent().length];

          if (sends === 1)
            members.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
          else
            members.resolve(zoe(null));
          await first;
          await Wait.until(() => expect(box().readOnly).toBe(false));
          await Wait.until(() => expect(sent()).toHaveLength(sends));

          expect([held, box().value]).toEqual([[true, 1], sends === 1 ? text : ""]);
        });

      it.each(people)("sends a message it held for %s when the first load brings wider permissions to a chat that plans first", async who => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        const members = new DeferredResponse();
        listPlanFirst(() => true);
        await hold(who, "ask", chat, list, members, true);
        list.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)], true, false, null, false,
          [...levels, new ProviderMode("plan", "Plan", null, false, true)], "auto", false, "plan"));
        chat.resolve(page());
        await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
        await key("Enter");
        const held = [box().readOnly, sent().length];

        members.resolve(zoe("full-access"));
        await Wait.until(() => expect(sent()).toHaveLength(1));

        expect(held).toEqual([true, 0]);
      });

      it.each(people)("sends a message it held for %s when the first load brings permissions the provider no longer offers", async who => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        const members = new DeferredResponse();
        await hold(who, "ask", chat, list, members);
        list.resolve(listed());
        chat.resolve(page());
        await Wait.until(() => expect(holds()).toBe(SendHold.ReadsChat));
        await key("Enter");
        const held = [box().readOnly, sent().length];

        members.resolve(zoe("retired"));
        await Wait.until(() => expect(sent()).toHaveLength(1));

        expect(held).toEqual([true, 0]);
      });

      it.each(people)("sends a message it held for %s when only the chat's waiting messages can't be read", async who => {
        const chat = new DeferredResponse();
        const list = new DeferredResponse();
        const members = new DeferredResponse();
        const waiting = new DeferredResponse();
        await hold(who, "ask", chat, list, members);
        context.answer(MethodName.WaitingMessageList, () => waiting.promise);
        list.resolve(listed());
        chat.resolve(page());
        await Wait.until(() => expect(context.count(MethodName.WaitingMessageList)).toBe(1));
        await key("Enter");
        const held = [box().readOnly, sent().length];

        members.resolve(zoe(null));
        waiting.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
        await Wait.until(() => expect(sent()).toHaveLength(1));

        expect(held).toEqual([true, 0]);
      });

      it("doesn't hold back a message to a chat that is already read while another chat is read", async () => {
        const other = new DeferredResponse();
        context.answer(MethodName.MessageSend, answered)
          .answer(MethodName.ChatList, () => [SampleData.conversation.toJson(), new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp).toJson()]);
        const store = await prepare();
        await render();
        await ready();
        await type("hello");
        context.answer(MethodName.MessagePage, () => other.promise);

        const opening = store.selectConversation("c2");
        await fixture.whenStable();
        const during = [store.isLoadingChat("c1"), store.isLoadingChat("c2"), ...state()];
        other.resolve(SampleData.page([], false, false).toJson());
        await opening;

        expect([during, store.isLoadingChat("c2")]).toEqual([[false, true, "", false], false]);
      });
    });

    it("names what holds Send back while TeamRun acts and while the box is empty, and nothing once it can send", async () => {
      const acting = new DeferredResponse();
      const data = new TeammateFixture(context);
      context.answer(MethodName.ChatAddMember, () => acting.promise);
      const store = await prepare();
      await render();
      await ready();
      const empty = holds();
      await type("hello");
      const free = [holds(), sendButton()?.disabled];

      const adding = store.addMember("c1", "bob");
      await fixture.whenStable();
      const during = [holds(), sendButton()?.disabled];
      const member = new ChatMember("c1", "bob", "t", null, false);
      data.members.push(member);
      acting.resolve(member.toJson());
      await adding;
      await fixture.whenStable();

      expect([empty, free, during, holds()]).toEqual([SendHold.Empty, ["", false], [SendHold.Acting, true], ""]);
      expect(Object.values(SendHold)).toEqual(["Preparing", "ReadsDraft", "ReadsChat", "Acting", "NoKind", "GoesOn", "NoTeammate", "AsksMode", "ReadsModels", "ImagesUnsupported", "SignedOut", "TeammateStopped", "Empty"]);
    });
  });

  it("sends nothing for an Enter held down since before the message box had the focus", async () => {
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await render();
    await type("Thanks");
    await key("Enter", { repeat: true });
    const held = [sent().length, box().value];
    await key("Enter");
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect(held).toEqual([0, "Thanks"]);
  });

  it("keeps its text and mentions while a send runs, with Backspace by a mention and Enter or Tab on the list changing nothing", async () => {
    new TeammateFixture(context);
    const answer = new DeferredResponse();
    context.answer(MethodName.MessageSend, () => answer.promise);
    await prepare();
    await render();
    await type("Thanks @Ali");
    await Wait.until(() => expect(names()).toContain("Alice"));
    await key("Enter");
    const mentioned = box().value.trimEnd();
    await type(`${box().value}and @Bo`);
    await Wait.until(() => expect(names()).toContain("Bob"));
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    await fixture.whenStable();
    const held = box().value;

    expect([box().readOnly, root().querySelectorAll(".nol-mention-chip").length, names().includes("Bob")]).toEqual([true, 1, true]);
    await key("Enter");
    await key("Tab");
    box().setSelectionRange(mentioned.length, mentioned.length);
    await key("Backspace");
    box().setSelectionRange(mentioned.indexOf("@"), mentioned.indexOf("@"));
    await key("Delete");
    expect([box().value, root().querySelectorAll(".nol-mention-chip").length, sent().length]).toEqual([held, 1, 1]);
    answer.resolve(answered());
    await Wait.until(() => expect(box().value).toBe(""));
  });

  it("continues with the last mentioned teammate only after a successful send, and sends to its own conversation while another is selected", async () => {
    const data = new TeammateFixture(context);
    const reply = (): JsonValue => {
      if (!data.members.some(t => t.teammateId === "bob"))
        data.members.push(new ChatMember("c1", "bob", "t", null, false));
      return answered();
    };
    data.members.push(new ChatMember("c2", "alice", "t", null, false));
    context.answer(MethodName.MessageSend, reply).answer(MethodName.ChatList, () =>
      [SampleData.conversation.toJson(), new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp).toJson()]);
    const store = await prepare();
    await render();
    const sendText = async (text: string, count: number): Promise<void> => {
      await type(text);
      await send();
      await Wait.until(() => expect(sent()).toHaveLength(count));
      await fixture.whenStable();
    };

    await sendText("@Alice and @Bob, please review", 1);
    expect(sent()[0]?.mentionedTeammateIds).toEqual(["alice", "bob"]);
    await Wait.until(() => expect(answerer()).toBe("bob"));
    expect(summary()).toContain("Bob");

    context.fail(MethodName.MessageSend, "Disconnected");
    await sendText("@Alice, once more", 2);
    await Wait.until(() => expect(context.noticeText()).toBe("Disconnected"));
    expect(answerer()).toBe("bob");
    expect(box().value).toBe("@Alice, once more");

    context.answer(MethodName.MessageSend, reply);
    await store.selectConversation("c2");
    await fixture.whenStable();
    expect(answerer()).toBe("bob");
    await sendText("@Alice, back to you", 3);
    expect(sent()[2]?.chatId).toBe("c1");
    expect(sent()[2]?.responderTeammateId).toBe("bob");
    await Wait.until(() => expect(answerer()).toBe("alice"));
    expect(context.allParametersOf(MethodName.ChatResponderSet).map(t => ChatResponderParams.fromJson(t).chatId)).not.toContain("c2");
  });

  it("offers no disabled provider, and keeps a chosen member whose provider is disabled", async () => {
    const off = new Provider("a2", "codex", "Off", "D:/off", AuthStatus.LoggedIn, null, null, null, null, "t", false);
    const data = new TeammateFixture(context);
    data.teammates.push(new Teammate("carol", "Carol", null, "a2", Harness.Provider, null, null, "t", "t"));
    data.members.push(new ChatMember("c1", "carol", "t", null, false));
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), off.toJson()]);
    await prepare();
    await answerBy("carol");
    await render();

    expect([summary()?.includes("Carol"), buttonLabel()?.startsWith(Resources.formatMention("Carol"))]).toEqual([true, true]);
    await chooseProvider();
    expect(labels()).toContain("Work · This computer");
    expect(labels()).not.toContain("Off · This computer");
  });

  it("offers Add provider in the provider menu while every provider of the teammate's kind is off, and opens its dialog with a folder to choose", async () => {
    context.answer(MethodName.ProviderList, () => [SampleData.provider.withEnabled(false).toJson(), providerOf("claude").toJson()]);
    await prepare();
    await render();

    await chooseProvider();
    await click(Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-add-provider")));
    await Wait.until(() => expect(document.querySelector(".nol-teamrun-provider-name")).not.toBeNull());
    const title = document.querySelector(".nol-dialog-title")?.textContent;
    Required.of(document.querySelector<HTMLInputElement>(".nol-teamrun-existing-folder input[type=radio]")).click();
    await fixture.whenStable();
    Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-choose-folder")).click();
    await Wait.until(() => expect(context.folderChoices).toBe(1));
    await click(Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-cancel")));

    await Wait.until(() => expect(document.querySelector(".nol-dialog-title")).toBeNull());
    expect(title).toBe(Resources.addProviderLabel);
  });

  it("names the teammate's provider as disabled in the button's tooltip and on the picker's provider row", async () => {
    const off = new Provider("a2", "codex", "Off", "D:/off", AuthStatus.LoggedIn, null, null, null, null, "t", false);
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), off.toJson()]);
    answering("gpt-5", null, "a2");
    await prepare();
    await render();

    expect(summary()).toBe(Resources.formatPicker(Resources.formatDisabledProviderOption("Alice · gpt-5 · Codex · Off · This computer")));
    await ready();
    await choose();
    expect(providerRowLabel()).toBe(Resources.formatDisabledProviderOption("Off · Codex"));
  });

  it.each([
    { title: "deleted", providers: [SampleData.provider], why: "Its provider was deleted", account: undefined },
    { title: "turned off", providers: [SampleData.provider, providerOf("claude").withEnabled(false)], why: "Work is turned off", account: Resources.formatDisabledProviderOption("Claude Code · Work · This computer") },
    { title: "of a kind TeamRun doesn't know", providers: [SampleData.provider, providerOf("gone")], why: "TeamRun doesn't know Work's kind of provider", account: "gone · Work · This computer" }
  ])("keeps a message in the box while the provider of the chosen teammate is $title, and sends it once another teammate is chosen", async ({ providers, why, account }) => {
    const data = new TeammateFixture(context);
    const zoe = new Teammate("zoe", "Zoe", null, providers.at(1)?.id ?? "missing", Harness.Provider, null, null, "t", "t");
    data.teammates.push(zoe);
    data.members.push(new ChatMember("c1", "zoe", "t", null, false));
    context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => providers.map(t => t.toJson()));
    await prepare();
    await answerBy("zoe");
    await render();
    await type("Any news?");
    await Wait.until(() => expect(holds()).toBe(SendHold.TeammateStopped));
    await key("Enter");
    const held = [reason(), accountInSummary(), summary()?.includes("Zoe"), sendButton()?.disabled,
      box().value, sent().length, answerer()];

    await choose(Resources.chooseResponderLabel, "Alice");
    await Wait.until(() => expect(holds()).toBe(""));
    await key("Enter");
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect(held).toEqual([Resources.formatTeammateCannotAnswer("Zoe", why), account, true, true, "Any news?", 0, "zoe"]);
    expect([sent()[0]?.text, sent()[0]?.responderTeammateId, sent()[0]?.requested ?? null]).toEqual(["Any news?", "alice", null]);
  });

  it.each([
    { title: "sends a picture to", takes: true, held: "", said: undefined },
    { title: "holds a picture for", takes: false, held: SendHold.ImagesUnsupported, said: Resources.modelImagesUnsupported }
  ])("$title a chosen teammate marked signed out by what its own model takes, while its model list doesn't say the same", async ({ takes, held, said }) => {
    const data = new TeammateFixture(context);
    const loggedOut = providerOf("claude").withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null);
    data.teammates.push(new Teammate("zoe", "Zoe", null, loggedOut.id, Harness.Provider, null, null, "t", "t"));
    data.members = [new ChatMember("c1", "zoe", "t", null, false)];
    context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), loggedOut.toJson()])
      .answer(MethodName.ProviderCheck, () => loggedOut.toJson())
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("model", "Model", "", null, true, null, takes)]));
    await prepare();
    await answerBy("zoe");
    await render();
    await ready();

    await pick([imageFile("image.png")]);
    await Wait.changed(() => expect(previews().map(t => t.alt)).toEqual(["image.png"]));
    await Wait.until(() => expect([holds(), alert(), reason()]).toEqual([held, said, undefined]));
    await type("what is this?");
    await key("Enter");
    if (takes)
      await Wait.until(() => expect(sent()).toHaveLength(1));

    expect(sent().map(t => [t.responderTeammateId, t.attachments.length])).toEqual(takes ? [["zoe", 1]] : []);
  });

  it.each([
    { title: "deleted", providers: [SampleData.provider] },
    { title: "turned off", providers: [SampleData.provider, providerOf("claude").withEnabled(false)] }
  ])("says nothing about a picture while the provider of the chat's only teammate is $title, and still resets that teammate's session", async ({ providers }) => {
    const data = new TeammateFixture(context);
    data.teammates.push(new Teammate("zoe", "Zoe", null, providers.at(1)?.id ?? "missing", Harness.Provider, null, null, "t", "t"));
    data.members = [new ChatMember("c1", "zoe", "t", null, false)];
    context.answer(MethodName.ChatSessionReset, () => SampleData.userMessage.toJson()).answer(MethodName.ProviderList, () => providers.map(t => t.toJson()));
    await prepare();
    await answerBy("zoe");
    await render();
    await pick([imageFile("image.png")]);
    await Wait.changed(() => expect(previews().map(t => t.alt)).toEqual(["image.png"]));
    await type("what is this?");
    const held = [holds(), root().textContent?.includes(Resources.modelImagesUnsupported)];

    await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-remove")));
    await type("/reset");
    const resets = holds();
    await key("Enter");
    await Wait.until(() => expect(SessionResets.teammatesOf(context)).toEqual(["zoe"]));

    expect([held, resets, sent()]).toEqual([[SendHold.TeammateStopped, false], "", []]);
  });

  it.each([
    { title: "turned off, on another kind of provider", isOff: true, kind: "codex" },
    { title: "turned off, on another account of its kind", isOff: true, kind: "claude" },
    { title: "signed out, on another kind of provider", isOff: false, kind: "codex" },
    { title: "signed out, on another account of its kind", isOff: false, kind: "claude" }
  ])("sends to a teammate that goes on while its own account is $title", async ({ isOff, kind }) => {
    const data = new TeammateFixture(context);
    const signedIn = providerOf("claude");
    const own = isOff ? signedIn.withEnabled(false) : signedIn.withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null);
    const next = new Provider("next", kind, "Next", "D:/next", AuthStatus.LoggedIn, null, null, null, null, "t");
    data.teammates.push(new Teammate("zoe", "Zoe", null, own.id, Harness.Provider, null, null, "t", "t", null, null, null, [], true, [new TeammateFallback(next.id)]));
    data.members = [new ChatMember("c1", "zoe", "t", null, false)];
    context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider, own, next].map(t => t.toJson()))
      .answer(MethodName.ProviderCheck, () => own.toJson())
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog([new ProviderModel("model", "Model", "", null, true, null, true)],
        ProviderListModelsParams.fromJson(t).providerId !== own.id));
    await prepare();
    await answerBy("zoe");
    await render();
    await type("Any news?");
    await Wait.until(() => expect([holds(), reason(), accountInSummary()]).toEqual(["", undefined, `${kind === "codex" ? "Codex" : "Claude Code"} · Next · This computer`]));
    await key("Enter");
    await Wait.until(() => expect(sent()).toHaveLength(1));

    const asked = context.requests.filter(t => t.method === "teamrun.providerModelCatalog").map(t => ProviderListModelsParams.fromJson(t.parameters).providerId);
    expect([sent()[0]?.text, sent()[0]?.responderTeammateId, isOff && asked.includes(own.id)]).toEqual(["Any news?", "zoe", false]);
  });

  it("sends a kept message to the chosen teammate once its provider is signed in again, never to another", async () => {
    const data = new TeammateFixture(context);
    const loggedOut = providerOf("claude").withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null);
    data.teammates.push(new Teammate("zoe", "Zoe", null, loggedOut.id, Harness.Provider, null, null, "t", "t"));
    data.members.push(new ChatMember("c1", "zoe", "t", null, false));
    const list = (signedIn: boolean): JsonValue => SampleData.catalog([new ProviderModel("model", "Model", "", null, true, null, true)], signedIn);
    context.answer(MethodName.MessageSend, answered).answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), loggedOut.toJson()])
      .answer(MethodName.ProviderCheck, () => loggedOut.toJson())
      .answer(MethodName.ProviderModelCatalog, t => list(ProviderListModelsParams.fromJson(t).providerId !== loggedOut.id));
    await prepare();
    await answerBy("zoe");
    await render();
    await type("Any news?");
    await Wait.until(() => expect(holds()).toBe(SendHold.SignedOut));
    await key("Enter");
    const held = [box().value, sent().length, summary()?.includes("Zoe")];

    context.answer(MethodName.ProviderModelCatalog, () => list(true));
    context.emit(EventName.ProviderUpdated, providerOf("claude").toJson());
    await Wait.until(() => expect(holds()).toBe(""));
    await key("Enter");
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([held, sent()[0]?.text, sent()[0]?.responderTeammateId]).toEqual([["Any news?", 0, true], "Any news?", "zoe"]);
  });

  it("follows each chat's kept choice when its composer moves from one chat to another and back", async () => {
    new TeammateFixture(context).members = [new ChatMember("c1", "bob", "t", null, false), new ChatMember("c2", "alice", "t", null, false)];
    context.answer(MethodName.ChatList, () => [
      SampleData.conversation.withResponder(new ChatResponder("bob")).toJson(),
      new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp, false, null, new ChatResponder("alice")).toJson()
    ]);
    await prepare();
    await render();
    await ready();
    const move = async (conversationId: string): Promise<void> => {
      fixture.componentRef.setInput("conversationId", conversationId);
      await fixture.whenStable();
      await ready();
    };

    expect(summary()).toContain("Bob");
    await move("c2");
    expect(summary()).toContain("Alice");
    await move("c1");
    expect(summary()).toContain("Bob");
    expect(summary()).not.toContain("Alice");
    expect(context.count(MethodName.ChatResponderSet)).toBe(0);
  });

  it("opens a chat answered by its teammate while the chat's members still load, writing nothing over the teammate", async () => {
    const data = new TeammateFixture(context);
    const members = new DeferredResponse();
    context.answer(MethodName.ChatListMembers, t => ChatIdParams.fromJson(t).chatId === "c1" ? members.promise : [])
      .answer(MethodName.ChatList, () => [SampleData.conversation.withResponder(new ChatResponder("alice")).toJson()]);
    configure();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    const selected = store.selectConversation("c1");
    await render();
    await ready();

    expect(summary()).toContain("Alice");
    expect(store.membersOf("c1")).toEqual([]);
    expect(context.count(MethodName.ChatResponderSet)).toBe(0);
    members.resolve(data.members.map(t => t.toJson()));
    await selected;
    await fixture.whenStable();
    expect([store.conversation("c1")?.responder?.teammateId, context.count(MethodName.ChatResponderSet)]).toEqual(["alice", 0]);
  });

  it("never writes a choice the person didn't make over a teammate of the chat, and sets that teammate's mode when the person picks one", async () => {
    new TeammateFixture(context);
    withModes();
    context.answer(MethodName.ChatList, () => [SampleData.conversation.withResponder(new ChatResponder("alice")).toJson()]);
    const store = await prepare();
    await render();
    await ready();

    expect(summary()).toContain("Alice");
    await chooseMode("Read Only");
    await Wait.until(() => expect(memberModes()).toEqual([["c1", "alice", "read-only"]]));
    expect(context.count(MethodName.ChatResponderSet)).toBe(0);
    expect(store.conversation("c1")?.responder?.teammateId).toBe("alice");
  });

  it("attaches nothing when a pick gives no file list", async () => {
    await prepare();
    await render();
    const input = Required.of(root().querySelector<HTMLInputElement>('input[type="file"]'));
    const files = vi.spyOn(input, "files", "get").mockReturnValue(null);

    input.dispatchEvent(new Event("change"));
    await fixture.whenStable();

    expect([files.mock.calls.length, rows().length, input.value]).toEqual([1, 0, ""]);
  });

  it("refuses images only while no one in the chat takes them, and uses each model's effort levels", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("text", "Text only", "", ["low"], true, null, false),
      new ProviderModel("image", "Image capable", "", ["high"], false, null, true),
      new ProviderModel("gpt-5", "GPT-5", "", ["high"], false, null, false)
    ]));
    await prepare();
    await render();

    await pick([imageFile("image.png")]);
    await Wait.until(() => expect(alert()).toBe(Resources.modelImagesUnsupported));
    await Wait.changed(() => expect(previews().map(t => t.alt)).toEqual(["image.png"]));
    expect([sendButton()?.disabled, holds()]).toEqual([true, SendHold.ImagesUnsupported]);
    expect(note()).toBeUndefined();
    for (const written of ["@Bob please look", "@Offline please look", "@Alice please look"]) {
      await type(written);
      expect(alert(), written).toBe(Resources.modelImagesUnsupported);
    }
    await type("please look");

    await choose("Image capable");
    expect(alert()).toBeUndefined();
    expect(note()).toBeUndefined();
    await Wait.until(() => expect(sendButton()?.disabled).toBe(false));
    await choose();
    expect(labels()).toContain("High");
    expect(labels()).not.toContain("Low");
    await click(item("High"));
    expect(summary()).toContain("Image capable · High");
    expect(sent()).toEqual([]);
  });

  it("takes an image that a teammate in the chat takes, names each recipient that won't see it, and sends it", async () => {
    const data = new TeammateFixture(context);
    data.teammates.push(new Teammate("carol", "Carol", null, "a1", Harness.Provider, "unlisted", null, "t", "t"),
      new Teammate("dave", "Dave", null, "a1", Harness.Provider, "text", null, "t", "t"));
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("text", "Text only", "", ["low"], true, null, false),
      new ProviderModel("gpt-5", "GPT-5", "", ["high"], false, null, true)
    ]));
    context.answer(MethodName.MessageSend, () => answered());
    await prepare();
    await answerBy("bob");
    await render();

    await pick([imageFile("image.png"), sized("notes.txt", 4, "text/plain")]);
    await Wait.until(() => expect(note()).toMatch(/^\S.* won't see the attached images: its model doesn't take images\.$/));
    expect(note()).not.toContain("Alice");
    expect(alert()).toBeUndefined();
    await type("@Alice @Bob @Carol please look");
    expect(note()).toBe(Resources.formatImagesNotSeen(["Bob"]));
    await type("@Alice @Offline please look");
    expect(note()).toBeUndefined();
    await type("@Bob @Dave please look");
    expect(note()).toBe("Bob, Dave won't see the attached images: their models don't take images.");
    expect(alert()).toBeUndefined();
    await type("@Alice please look");
    expect(note()).toBeUndefined();

    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]?.mentionedTeammateIds).toEqual(["alice"]);
    expect(sent()[0]?.attachments.map(t => t.name)).toEqual(["image.png", "notes.txt"]);
  });

  it("prepares files one at a time and keeps the draft when a later preparation fails", async () => {
    const first = new DeferredResponse();
    let uploads = 0;
    let preparing = 0;
    let mostAtOnce = 0;
    context.answer(MethodName.AttachmentPrepare, t => {
      const input = AttachmentInput.fromJson(t);
      if (Object.isNull(input.path))
        return new MessageAttachment(input.name, input.mediaType, 1, `D:/data/attachments/drafts/${input.name}`).toJson();
      uploads++;
      preparing++;
      mostAtOnce = Math.max(mostAtOnce, preparing);
      const answer = uploads === 1 ? first.promise : Promise.reject(new Error("Preparation failed"));
      return answer.finally(() => preparing--);
    });
    await prepare();
    await render();
    await pick(Array.from({ length: 10 }, (_, index) => sized(`${index}.bin`, 100 * 1024 * 1024)));
    expect(rows()).toHaveLength(10);

    await ready();
    Required.of(root().querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));
    await Wait.until(() => expect(uploads).toBe(1));
    first.resolve(new MessageAttachment("0.bin", "application/octet-stream", 1, "D:/data/attachments/drafts/first.bin").toJson());

    await Wait.until(() => expect(context.count(MethodName.AttachmentDiscard)).toBe(11));
    await fixture.whenStable();
    expect(uploads).toBe(2);
    expect(mostAtOnce).toBe(1);
    expect(sent()).toEqual([]);
    expect(rows()).toHaveLength(10);
    expect(alert()).toContain("could not be read");
  });

  it("says the attachments folder is reached through a link TeamRun doesn't follow when Core refuses a file for that, and keeps the draft", async () => {
    context.answer(MethodName.AttachmentPrepare, t => {
      const input = AttachmentInput.fromJson(t);
      if (Object.isNull(input.path))
        return new MessageAttachment(input.name, input.mediaType, 1, `D:/data/attachments/drafts/${input.name}`).toJson();
      throw new RefusedError("Refused.", ErrorCode.InvalidParams, input.name, ProtocolResources.attachmentLinkRefusal);
    });
    await prepare();
    await render();
    await pick([sized("a.txt", 1)]);

    await ready();
    Required.of(root().querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));

    await Wait.until(() => expect(alert()).toBe(Resources.attachmentLinkRefused));
    expect(sent()).toEqual([]);
    expect(rows()).toHaveLength(1);
  });

  it("keeps the generic line for a refused file whose refusal names no link, even with the same code", async () => {
    context.answer(MethodName.AttachmentPrepare, t => {
      const input = AttachmentInput.fromJson(t);
      if (Object.isNull(input.path))
        return new MessageAttachment(input.name, input.mediaType, 1, `D:/data/attachments/drafts/${input.name}`).toJson();
      throw new RefusedError(Resources.attachmentLinkRefused, ErrorCode.InvalidParams, input.name);
    });
    await prepare();
    await render();
    await pick([sized("a.txt", 1)]);

    await ready();
    Required.of(root().querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));

    await Wait.until(() => expect(alert()).toBe(Resources.attachmentReadFailed));
    expect(sent()).toEqual([]);
    expect(rows()).toHaveLength(1);
  });

  it("leaves a file pasted while a send prepares its files to the box, which is read-only then, as it refuses a drag, attaching nothing", async () => {
    const held = new DeferredResponse();
    context.answer(MethodName.AttachmentPrepare, t => {
      const input = AttachmentInput.fromJson(t);
      return Object.isNull(input.path) ? new MessageAttachment(input.name, input.mediaType, 1, `D:/data/attachments/drafts/${input.name}`).toJson() : held.promise;
    });
    await prepare();
    await render();
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    await pick([file]);
    await ready();
    Required.of(root().querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));
    await Wait.until(() => expect(box().readOnly).toBe(true));

    const paste = pasteOf([new File(["a"], "other.txt", { type: "text/plain" })]);
    box().dispatchEvent(paste);
    await fixture.whenStable();
    const during = [paste.defaultPrevented, box().readOnly, rows().length, alert()];
    held.resolve(new MessageAttachment("notes.txt", "text/plain", 1, "D:/data/attachments/drafts/sent-notes.txt").toJson());
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([during, sent()[0]?.attachments.map(t => t.name)]).toEqual([[false, true, 1, undefined], ["notes.txt"]]);
  });

  it("attaches a paste of text too long for one detail as a plain-text file rather than typing it, and lets a shorter paste type", async () => {
    await prepare();
    await render();
    const long = new DataTransfer();
    long.setData(Resources.pastedTextMediaType, "x".repeat(262_145));
    const short = new DataTransfer();
    short.setData(Resources.pastedTextMediaType, "x".repeat(262_144));

    const large = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: long });
    box().dispatchEvent(large);
    const small = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: short });
    box().dispatchEvent(small);
    await fixture.whenStable();

    expect([large.defaultPrevented, small.defaultPrevented]).toEqual([true, false]);
    expect(rows()).toHaveLength(1);
    expect(root().querySelector('button[aria-label="Remove attachment: pasted.txt"]')).not.toBeNull();
    expect(box().value).toBe("");
  });

  it("types the text of a paste whose picture only shows that text, as Excel copies cells, and attaches a picture or file that stands for itself", async () => {
    await prepare();
    await render();
    const pasted: [boolean, number][] = [];
    for (const [name, text] of [["image.png", "Name\tHours\r\nAna\t8\r\n"], ["image.png", " \n"], ["image.png", "image.png"], ["image.png", "/home/ana/image.png"],
      ["report.png", "report.png"], ["notes.txt", "Notes"]] as const) {
      const transfer = transferOf([new File(["a"], name, { type: name.endsWith(".png") ? "image/png" : "text/plain" })]);
      transfer.setData(Resources.pastedTextMediaType, text);
      const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer });
      box().dispatchEvent(paste);
      await fixture.whenStable();
      pasted.push([paste.defaultPrevented, rows().length]);
    }

    expect(pasted).toEqual([[false, 0], [true, 1], [true, 2], [true, 3], [true, 4], [true, 5]]);
  });

  it("attaches every file of a paste of several, one named image.png among them, beside the names or paths file managers write", async () => {
    await prepare();
    await render();
    const files = [new File(["a"], "image.png", { type: "image/png" }), new File(["b"], "notes.txt", { type: "text/plain" })];

    for (const text of ["image.png\nnotes.txt", "/home/ana/image.png\n/home/ana/notes.txt"]) {
      const transfer = transferOf(files);
      transfer.setData(Resources.pastedTextMediaType, text);
      box().dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }));
      await fixture.whenStable();
    }

    expect(rows()).toHaveLength(4);
  });

  it("takes files chosen, pasted and dropped, keeps them when sending fails, then sends a message of files alone", async () => {
    context.fail(MethodName.MessageSend, "Disconnected");
    await prepare();
    await render();
    const form = Required.of(root().querySelector("form"));
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    const transfer = new DataTransfer();
    transfer.items.add(file);

    await pick([file, file]);
    const paste = pasteOf([file]);
    box().dispatchEvent(paste);
    const empty = new Event("paste", { bubbles: true, cancelable: true });
    box().dispatchEvent(empty);
    const over = new DragEvent("dragover", { dataTransfer: transfer, bubbles: true, cancelable: true });
    form.dispatchEvent(over);
    await fixture.whenStable();
    expect(root().querySelector(".nol-teamrun-composer-card")?.classList).toContain("nol-teamrun-composer-dropping");
    form.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
    await fixture.whenStable();
    expect(root().querySelector(".nol-teamrun-composer-card")?.classList).not.toContain("nol-teamrun-composer-dropping");
    const plain = new DragEvent("dragover", { bubbles: true, cancelable: true });
    form.dispatchEvent(plain);
    form.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true }));
    const drop = new DragEvent("drop", { dataTransfer: transfer, bubbles: true, cancelable: true });
    form.dispatchEvent(drop);
    await fixture.whenStable();

    expect([paste.defaultPrevented, empty.defaultPrevented, over.defaultPrevented, plain.defaultPrevented, drop.defaultPrevented])
      .toEqual([true, false, true, false, true]);
    expect(rows()).toHaveLength(4);
    await click(Required.of(root().querySelector<HTMLButtonElement>('button[aria-label="Remove attachment: notes.txt"]')));
    expect(rows()).toHaveLength(3);
    await ready();
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await Wait.until(() => expect(context.noticeText()).toBe("Disconnected"));
    await fixture.whenStable();
    expect(sent()).toHaveLength(1);
    expect(rows()).toHaveLength(3);
    expect(sent()[0]?.text).toBe("");
    expect(sent()[0]?.attachments.map(t => t.data)).toEqual([null, null, null]);
    expect(sent()[0]?.attachments[0]?.path).toBe("D:/data/attachments/drafts/notes.txt");
    expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.AttachmentPrepare))
      .map(t => AttachmentInput.fromJson(t.parameters)).map(t => [t.data, t.grant]))
      .toEqual([[null, "grant-1"], [null, "grant-2"], [null, "grant-3"], [null, null], [null, null], [null, null]]);
    expect(context.count(MethodName.AttachmentDiscard)).toBe(6);

    context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, []).toJson());
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await Wait.until(() => expect(sent()).toHaveLength(2));
    await Wait.until(() => expect(rows()).toHaveLength(0));
  });

  it("refuses files beyond the limits and keeps what is already attached", async () => {
    await prepare();
    await render();
    await pick([new File(["a"], "notes.txt")]);

    await pick([sized("large.bin", 101 * 1024 * 1024)]);
    expect(alert()).toBe("Attach up to 10 files: 10 MiB per image and 100 MiB per file.");
    await pick([sized("large.png", 11 * 1024 * 1024, "image/png")]);
    expect(alert()).toContain("10 MiB per image");
    await pick(Array.from({ length: 10 }, (_, index) => new File(["a"], `${index}.txt`)));
    expect(alert()).toContain("Attach up to 10 files");

    expect(rows()).toHaveLength(1);
    await pick([new File(["a"], "small.png", { type: "image/png" })]);
    expect(alert()).toBeUndefined();
    expect(rows()).toHaveLength(2);
  });

  it("keeps a picked image the page can't decode as a file row without a preview, and sends it", async () => {
    const failed = vi.spyOn(ComposerAttachment.prototype, "previewFailed");
    context.answer(MethodName.MessageSend, () => answered());
    await prepare();
    await render();

    await pick([new File(["fixture"], "broken.png", { type: "image/png" })]);
    await Wait.changed(() => expect(failed).toHaveBeenCalledOnce());
    await fixture.whenStable();
    expect([rows().length, previews().length, alert()]).toEqual([1, 0, undefined]);
    expect(rows()[0]?.textContent).toContain("broken.png");

    await type("look");
    await send();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]?.attachments.map(t => [t.name, t.mediaType])).toEqual([["broken.png", "image/png"]]);
  });

  it("keeps the text when the runtime part refuses the send", async () => {
    context.fail(MethodName.MessageSend, "Disconnected");
    await prepare();
    await render();

    await type("Keep this draft");
    await ready();
    await key("Enter");

    await Wait.until(() => expect(context.noticeText()).toBe("Disconnected"));
    expect(box().value).toBe("Keep this draft");
    expect(context.keptDocuments).toEqual([]);
  });

  it("waits for the providers, sends to its conversation on Enter while idle, and stays open for the next message while its reply runs", async () => {
    context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson())
      .answer(MethodName.RunningRepliesStop, () => [SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson()]);
    const kinds = new DeferredResponse();
    context.answer(MethodName.ProviderKindList, () => kinds.promise);
    configure();
    await render();
    expect(picker().disabled).toBe(true);
    expect([summary(), getComputedStyle(picker()).visibility]).toEqual([Resources.formatPicker(String.empty), "hidden"]);
    await type("  ship it  ");
    expect(sendButton()?.disabled).toBe(true);

    kinds.resolve([SampleData.codex.toJson(), SampleData.claude.toJson()]);
    await Wait.until(() => expect(picker().disabled).toBe(false));
    await ready();
    await key("Enter", { shiftKey: true });
    await key("Enter", { isComposing: true });
    expect(sent()).toEqual([]);
    await key("Enter");

    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]?.chatId).toBe("c1");
    expect(sent()[0]?.text).toBe("ship it");
    expect(sent()[0]?.responderTeammateId).toBe("alice");
    await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).not.toBeNull());
    expect(context.keptDocuments).toEqual([{ name: Resources.conversationDocumentName, instance: "c1" }]);
    expect(getComputedStyle(Required.of(root().querySelector(".nol-teamrun-composer-card"))).opacity).toBe("1");
    expect([box().readOnly, box().value]).toEqual([false, ""]);
    expect(sendButton()).toBeNull();
    await pick([new File(["a"], "late.txt")]);
    expect(rows()).toHaveLength(1);
    await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop")));
    await Wait.until(() => expect(sendButton()).not.toBeNull());
    expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
  });

  it("disables Stop while its cancel runs, and takes an answer without the reply, which ended before the Stop arrived, as done", async () => {
    const cancel = new DeferredResponse();
    context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson())
      .answer(MethodName.RunningRepliesStop, async () => {
        await cancel.promise;
        return [];
      });
    await prepare();
    await render();
    await type("ship it");
    await send();
    const stop = (): HTMLButtonElement => Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop"));
    await Wait.until(() => expect(stop()).not.toBeNull());

    await click(stop());
    expect(stop().disabled).toBe(true);
    await click(stop());
    expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
    cancel.resolve(null);
    await Wait.until(() => expect(stop().disabled).toBe(false));
    expect(context.noticeText()).toBeNull();

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).toBeNull());
    expect(context.noticeText()).toBeNull();
  });

  describe("a send that waits for the disk", () => {
    const stop = (): HTMLButtonElement | null => root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop");
    const takenBack = new RuntimeRequestException(FailureCode.Internal, "The message was stopped before it was sent.");

    it.each([
      { name: "the button", press: (): Promise<void> => click(Required.of(stop())) },
      { name: "Escape", press: async (): Promise<void> => {
        box().addEventListener("keydown", t => fixture.componentInstance.stopOnEscape(t), { once: true });
        await key("Escape");
      } }
    ])("offers Stop once it takes a second, and takes the message back into the box with $name, saying nothing", async ({ press }) => {
      const clock = new FakeClock(0);
      TestBed.configureTestingModule({ providers: [{ provide: ClockService, useValue: clock }] });
      const sending = new DeferredResponse();
      context.answer(MethodName.MessageSend, () => sending.promise).answer(MethodName.ChatCancel, () => {
        sending.reject(takenBack);
        return [];
      });
      await prepare();
      await render();
      await type("ship it");
      await send();
      await Wait.until(() => expect(sent()).toHaveLength(1));
      clock.advance(Resources.slowSendMilliseconds - 1);
      await fixture.whenStable();
      const early = stop();
      clock.advance(1);
      await Wait.until(() => expect(stop()?.disabled).toBe(false));

      await press();
      await Wait.until(() => expect(stop()).toBeNull());
      await Wait.until(() => expect(sendButton()?.disabled).toBe(false));

      expect([early, box().value, context.noticeText(), context.count(MethodName.RunningRepliesStop)]).toEqual([null, "ship it", null, 0]);
      expect(context.parametersOf(MethodName.ChatCancel)).toEqual({ chatId: "c1", unsentOnly: true, sendId: expect.any(String) });
    });

    it("sends another chat's message while one waits for the disk, from the other chat's own box", async () => {
      const waiting = new DeferredResponse();
      context.answer(MethodName.MessageSend, t => MessageSendParams.fromJson(t).chatId === "c1" ? waiting.promise : answered());
      listAnsweredBy("alice", "alice");
      const store = await prepare();
      const first = store.send("ship it", "c1", [], [], "alice");
      await render("c2");
      await ready();
      await type("and this");

      const during = [store.isActingIn("c1"), store.isActingIn("c2"), store.isBusy(), holds(), sendButton()?.disabled];
      await send();
      await Wait.until(() => expect(sent().map(t => t.chatId)).toEqual(["c1", "c2"]));
      waiting.resolve(answered());

      expect([during, await first]).toEqual([[true, false, true, "", false], true]);
    });

    it("sends from a box that moved to another chat while the first chat's message waits, and holds it until its own message went", async () => {
      const [first, second] = [new DeferredResponse(), new DeferredResponse()];
      context.answer(MethodName.MessageSend, t => MessageSendParams.fromJson(t).chatId === "c1" ? first.promise : second.promise);
      listAnsweredBy("alice", "alice");
      await prepare();
      await render();
      await type("ship it");
      await send();
      await Wait.until(() => expect(sent()).toHaveLength(1));

      fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect([box().value, box().readOnly]).toEqual(["", false]));
      await ready();
      await type("and this");
      const free = sendButton()?.disabled;
      await send();
      await Wait.until(() => expect(sent().map(t => t.chatId)).toEqual(["c1", "c2"]));
      first.resolve(answered());
      await Wait.until(() => expect(ChatStoreService.of(context).isActingIn("c1")).toBe(false));
      await fixture.whenStable();
      const held = box().readOnly;
      second.resolve(answered());
      await Wait.until(() => expect(box().readOnly).toBe(false));

      expect([free, held, box().value]).toEqual([false, true, ""]);
    });

    it("asks the chat's own teammate when its box moves to another chat while the message's file is prepared", async () => {
      const preparation = new DeferredResponse();
      new TeammateFixture(context);
      listAnsweredBy("alice", "bob");
      context.answer(MethodName.AttachmentPrepare, () => preparation.promise).answer(MethodName.MessageSend, answered);
      await prepare();
      await render();
      await ready();
      await Wait.until(() => expect(summary()).toContain("Alice"));
      await type("ship it");
      await pick([new File(["a"], "mine.txt", { type: "text/plain" })]);
      await send();
      await Wait.until(() => expect(context.count(MethodName.AttachmentPrepare)).toBe(1));

      fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect(summary()).toContain("Bob"));
      preparation.resolve(new MessageAttachment("mine.txt", "text/plain", 1, "D:/data/attachments/prepared/mine.txt").toJson());
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect(sent().map(t => [t.chatId, t.responderTeammateId, t.text, t.attachments.length])).toEqual([["c1", "alice", "ship it", 1]]);
    });

    it("offers no Stop for a send that ends within a second", async () => {
      const clock = new FakeClock(0);
      TestBed.configureTestingModule({ providers: [{ provide: ClockService, useValue: clock }] });
      context.answer(MethodName.MessageSend, answered);
      await prepare();
      await render();
      await type("ship it");
      await send();
      await Wait.until(() => expect(box().value).toBe(""));
      clock.advance(Resources.slowSendMilliseconds);
      await fixture.whenStable();

      expect(stop()).toBeNull();
    });
  });

  it("says why a cancel failed and offers Stop again", async () => {
    context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson())
      .fail(MethodName.RunningRepliesStop, "Disconnected");
    await prepare();
    await render();
    await type("ship it");
    await send();
    const stop = (): HTMLButtonElement => Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop"));
    await Wait.until(() => expect(stop()).not.toBeNull());

    await click(stop());

    await Wait.until(() => expect(context.noticeText()).toBe("Disconnected"));
    expect(stop().disabled).toBe(false);
    expect(box().readOnly).toBe(false);
  });

  it.each([
    { name: "its turn", status: MessageStatus.Pending },
    { name: "an answer", status: MessageStatus.AwaitingApproval }
  ])("offers no Stop and leaves Escape alone while its only open reply waits for $name, and offers Stop once it runs", async waiting => {
    const open = SampleData.withStatus(SampleData.reply, waiting.status);
    context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [open]).toJson())
      .answer(MethodName.RunningRepliesStop, () => []);
    await prepare();
    await render();
    await type("ship it");
    await send();
    await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-deliver")).not.toBeNull());
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    box().addEventListener("keydown", t => fixture.componentInstance.stopOnEscape(t), { once: true });
    box().dispatchEvent(escape);
    const whileWaiting = [root().querySelector(".nol-teamrun-composer-stop"), escape.defaultPrevented, context.count(MethodName.RunningRepliesStop)];

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Running).toJson());

    await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).not.toBeNull());
    expect(whileWaiting).toEqual([null, false, 0]);
  });

  describe("while its reply runs", () => {
    const present = <T>(value: T | null | undefined): T => {
      if (Object.isNullOrUndefined(value))
        throw new PartReadError("Not found.");
      return value;
    };
    const deliver = (): HTMLElement | null => root().querySelector<HTMLElement>(".nol-teamrun-composer-deliver");
    const main = (): HTMLButtonElement => present(deliver()?.querySelector<HTMLButtonElement>(".nol-split-text-button-main"));
    const arrow = (): HTMLButtonElement => present(deliver()?.querySelector<HTMLButtonElement>(".nol-split-text-button-arrow"));
    const offered = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>("button.nol-teamrun-deliver")];
    const added = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageAdd))
      .map(t => WaitingMessageAddParams.fromJson(t.parameters)).map(t => `${t.delivery}:${t.message.chatId}:${t.message.text}`);
    const edited = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageEdit))
      .map(t => WaitingMessageEditParams.fromJson(t.parameters)).map(t => `${t.id}:${t.message.text}:${t.message.attachments.length}`);
    const editingNote = (): string | undefined => root().querySelector(".nol-teamrun-composer-editing")?.textContent?.trim();
    const waiting = (id: string, text: string, attachments: readonly AttachmentInput[] = []): WaitingMessage =>
      new WaitingMessage(id, MessageDelivery.Queue, new MessageSendParams("c1", text, SampleData.provenance.requested, "a1", attachments), SampleData.timestamp);
    const listed = (...messages: readonly WaitingMessage[]): Promise<void> => {
      context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", messages).toJson());
      return fixture.whenStable();
    };
    const write = async (text: string, options: KeyboardEventInit = {}): Promise<void> => {
      await type(text);
      await key("Enter", options);
    };
    const escape = async (): Promise<void> => {
      box().addEventListener("keydown", t => fixture.componentInstance.stopOnEscape(t), { once: true });
      await key("Escape");
    };
    const running = async (): Promise<void> => {
      context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson())
        .answer(MethodName.WaitingMessageAdd, t => {
          const params = WaitingMessageAddParams.fromJson(t);
          return new WaitingMessage(`w${context.count(MethodName.WaitingMessageAdd)}`, params.delivery, params.message, SampleData.timestamp).toJson();
        })
        .answer(MethodName.WaitingMessageEdit, () => null)
        .answer(MethodName.RunningRepliesStop, () => [SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson()]);
      await prepare();
      await render();
      await type("ship it");
      await send();
      await Wait.until(() => expect(deliver()).not.toBeNull());
    };

    it.each([
      new DeliveryKeyCase("Steer", MessageDelivery.Steer, {}),
      new DeliveryKeyCase("Queue", MessageDelivery.Queue, { altKey: true }),
      new DeliveryKeyCase("Stop and send", MessageDelivery.StopAndSend, { ctrlKey: true })
    ])("sends a message that names the teammate of an Organization chat to that teammate as $way", async ({ delivery, options }) => {
      const chat = new Chat("c1", null, "Organization · Alice", SampleData.timestamp, SampleData.timestamp, false, null,
        new ChatResponder("alice"), false, null, false, [], false, false, null,
        new OrganizationChat("mine", "alice"));
      new TeammateFixture(context);
      context.answer(MethodName.ChatList, () => [chat.toJson()]);
      await running();
      await write("@Alice hi", options);
      await Wait.until(() => expect(added()).toEqual([`${delivery}:c1:@Alice hi`]));
      const { message } = WaitingMessageAddParams.fromJson(Required.of(context.allParametersOf(MethodName.WaitingMessageAdd)[0]));

      expect([message.responderTeammateId, message.mentionedTeammateIds, message.requested]).toEqual(["alice", [], null]);
      expect(context.shownNotices(Resources.messageNotSentNotice)).toEqual([]);
    });

    it("empties the box and shows the message as waiting, with no notice, when Send meets a reply the window doesn't know yet", async () => {
      context.answer(MethodName.MessageSend, t => {
        const kept = new WaitingMessage("w1", MessageDelivery.Queue, MessageSendParams.fromJson(t), SampleData.timestamp);
        context.emit(EventName.MessageCreated, SampleData.reply.toJson());
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", [kept]).toJson());
        return MessageSendOutcome.ofWaiting(kept).toJson();
      });
      await prepare();
      await render();
      const before = deliver();
      await type("ship it");
      await send();
      await Wait.until(() => expect(box().value).toBe(""));
      const shown = root().querySelector("nol-teamrun-waiting-messages")?.textContent;

      expect([before, sent().length, added(), context.shownNotices(Resources.messageNotSentNotice), context.noticeText()]).toEqual([null, 1, [], [], null]);
      expect(shown).toContain("ship it");
      expect(ChatStoreService.of(context).waitingOf("c1").map(t => t.id)).toEqual(["w1"]);
    });

    describe("and the models of a teammate the message names still being read", () => {
      const catalog = SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["high"], true, null, true)]);
      let reading: DeferredResponse;
      const stopButton = (): HTMLButtonElement => Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop"));

      beforeEach(async () => {
        reading = new DeferredResponse();
        new TeammateFixture(context).teammates.push(new Teammate("zoe", "Zoe", null, "claude-1", Harness.Provider, null, null, "t", "t"));
        context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()])
          .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "claude-1" ? reading.promise : catalog)
          .answer(MethodName.MessageCancel, () => SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson());
        await running();
      });

      const stops = [
        { name: "Stop", stop: (): Promise<unknown> => click(stopButton()) },
        { name: "Escape", stop: (): Promise<unknown> => escape() },
        { name: "the reply's own Stop", stop: (): Promise<unknown> => ChatStoreService.of(context).cancel(SampleData.reply.id) }
      ];
      const ways = [{ way: "Steer", options: {} }, { way: "Queue", options: { altKey: true } }, { way: "Stop and send", options: { ctrlKey: true } }];

      it.each(stops.flatMap(t => ways.map(u => ({ ...t, ...u }))))(
        "gives the message back and never sends it after $name, when it was to go as $way", async ({ stop, options }) => {
          await write("@Zoe look again", options);
          const during = box().readOnly;
          await stop();
          await Wait.until(() => expect(box().readOnly).toBe(false));
          const back = [box().value, holds()?.split(",").includes(SendHold.ReadsModels)];
          reading.resolve(catalog);
          await Wait.until(() => expect(holds()).toBe(""));

          expect([during, back, box().value, added(), sent().length]).toEqual([true, ["@Zoe look again", true], "@Zoe look again", [], 1]);
          expect(context.shownNotices(Resources.messageNotSentNotice).map(t => t.text)).toEqual([Resources.heldMessageStopped]);
        });

      it("still sends a message written after Stop was chosen, once the replies have stopped and the models are read", async () => {
        const stopping = new DeferredResponse();
        context.answer(MethodName.RunningRepliesStop, () => stopping.promise);
        await click(stopButton());
        await write("@Zoe look again");
        stopping.resolve([SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson()]);
        await Wait.until(() => expect(deliver()).toBeNull());
        const during = [box().readOnly, sent().length];
        reading.resolve(catalog);
        await Wait.until(() => expect(sent()).toHaveLength(2));

        expect([during, sent()[1]?.text, added()]).toEqual([[true, 1], "@Zoe look again", []]);
      });

      it.each(["Stop", "Escape"])("gives back a message that waits for the keyring while an earlier stop still runs, for %s, and never sends it", async way => {
        const stopping = new DeferredResponse();
        context.answer(MethodName.RunningRepliesStop, () => stopping.promise);
        await click(stopButton());
        await write("@Zoe look again");
        await escape();
        const before = [stopButton().disabled, box().readOnly];
        context.emit(EventName.ModelListWaitsChanged, [new ModelListSource("claude-1", null).toJson()]);
        await fixture.whenStable();
        const during = stopButton().disabled;

        await (way === "Stop" ? click(stopButton()) : escape());
        await Wait.until(() => expect(box().readOnly).toBe(false));
        const back = [box().value, stopButton().disabled];
        stopping.resolve([SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson()]);
        reading.resolve(catalog);
        await Wait.until(() => expect(holds()).toBe(""));

        expect([before, during, back]).toEqual([[true, true], false, ["@Zoe look again", true]]);
        expect([box().value, sent().length, added(), context.shownNotices(Resources.messageNotSentNotice)]).toEqual(["@Zoe look again", 1, [], []]);
      });

      it("keeps Send off after Stop while TeamRun also acts otherwise, and never sends what Enter asked for meanwhile", async () => {
        const stopping = new DeferredResponse();
        const acting = new DeferredResponse();
        context.answer(MethodName.RunningRepliesStop, () => stopping.promise).answer(MethodName.ChatAddMember, () => acting.promise);
        await click(stopButton());
        const adding = ChatStoreService.of(context).addMember("c1", "zoe");
        await write("@Zoe look again");
        const during = [box().value, box().readOnly];
        stopping.resolve([SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled).toJson()]);
        acting.resolve(new ChatMember("c1", "zoe", "t", null, false).toJson());
        await adding;
        reading.resolve(catalog);
        await Wait.until(() => expect(holds()).toBe(""));

        expect([during, box().value, sent().length, added()]).toEqual([["@Zoe look again", false], "@Zoe look again", 1, []]);
      });

      it("steers once the models are read while the reply runs on", async () => {
        await write("@Zoe look again");
        reading.resolve(catalog);
        await Wait.until(() => expect(added()).toEqual(["Steer:c1:@Zoe look again"]));
        await Wait.until(() => expect(box().value).toBe(""));

        expect(sent().length).toBe(1);
      });
    });

    it("steers on Enter, queues on Alt+Enter, stops and sends on Ctrl+Enter or Cmd+Enter, keeps Shift+Enter for a new line, and follows the setting", async () => {
      await running();

      await write("look again");
      await write("then the docs", { altKey: true });
      await write("wrong file", { ctrlKey: true });
      await write("wrong again", { metaKey: true });
      await write("two lines", { shiftKey: true });
      expect(box().value).toBe("two lines");
      await write("ignored", { altKey: true, shiftKey: true });
      await write("stop for this", { altKey: true, ctrlKey: true });
      expect(added()).toEqual(["Steer:c1:look again", "Queue:c1:then the docs", "StopAndSend:c1:wrong file", "StopAndSend:c1:wrong again",
        "StopAndSend:c1:stop for this"]);

      context.changeSetting(Resources.whileReplyingSetting, MessageDelivery.Queue);
      await write("after it");
      expect(added().at(-1)).toBe("Queue:c1:after it");
      expect([sent().length, box().value]).toEqual([1, ""]);
    });

    it("takes Enter for a new line and Ctrl+Enter or Cmd+Enter for the setting's choice while the send key asks for it, and Ctrl+Shift+Enter to stop and send", async () => {
      context.changeSetting(Resources.sendKeySetting, SendKey.ModEnter);
      await running();

      await write("new line");
      expect(added()).toEqual([]);
      await write("look again", { ctrlKey: true });
      await write("now", { metaKey: true, shiftKey: true });
      await write("later", { altKey: true });
      expect(added()).toEqual(["Steer:c1:look again", "StopAndSend:c1:now", "Queue:c1:later"]);
    });

    it.each([new SendKeyCase("MacIntel", "Cmd"), new SendKeyCase("Win32", "Ctrl")])("offers each way to send beside Stop with its key on $platform, and sends by the one picked", async ({ platform, modifier }) => {
      vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
      await running();
      expect([main().textContent?.trim(), arrow().getAttribute("aria-label")])
        .toEqual([Resources.deliveryLabels[MessageDelivery.Steer], Resources.deliveryMenuLabel]);
      const stop = present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop"));
      expect(stop.nextElementSibling).toBe(deliver());
      const quiet = [main().getAttribute("aria-disabled"), arrow().getAttribute("aria-disabled"), stop.disabled];
      await click(arrow());
      const shut = document.querySelector("nol-menu");
      await click(main());
      expect([quiet, shut, added()]).toEqual([["true", "true", false], null, []]);

      await type("then the docs");
      TestBed.inject(FocusMonitor).focusVia(main(), "keyboard");
      const hint = Resources.formatDeliverHint(Resources.deliveryLabels[MessageDelivery.Steer], "Enter");
      await Wait.until(() => expect(tooltip()?.textContent?.trim()).toBe(hint));
      main().blur();
      await Wait.until(() => expect(tooltip()).toBeNull());
      await click(arrow());
      expect(offered().map(t => [t.dataset["delivery"], t.querySelector(".nol-menu-item-label")?.textContent?.trim(), t.querySelector(".nol-menu-item-shortcut")?.textContent?.trim()]))
        .toEqual([["Steer", "Steer", "Enter"], ["Queue", "Queue", "Alt+Enter"], ["StopAndSend", "Stop and send", `${modifier}+Enter`]]);
      expect(added()).toEqual([]);
      await click(present(offered().find(t => t.dataset["delivery"] === MessageDelivery.Queue)));
      await type("look again");
      await click(main());
      expect(added()).toEqual(["Queue:c1:then the docs", "Steer:c1:look again"]);

      context.changeSetting(Resources.sendKeySetting, SendKey.ModEnter);
      await fixture.whenStable();
      await type("next");
      await click(arrow());
      expect(offered().map(t => t.querySelector(".nol-menu-item-shortcut")?.textContent?.trim()))
        .toEqual([`${modifier}+Enter`, "Alt+Enter", `${modifier}+Shift+Enter`]);
      await click(arrow());
      context.changeSetting(Resources.whileReplyingSetting, MessageDelivery.StopAndSend);
      await fixture.whenStable();
      expect(main().textContent?.trim()).toBe(Resources.deliveryLabels[MessageDelivery.StopAndSend]);
      await click(arrow());
      expect(offered().map(t => t.querySelector(".nol-menu-item-shortcut")?.textContent?.trim()))
        .toEqual([undefined, "Alt+Enter", `${modifier}+Enter`]);
    });

    it("edits the last waiting message on Up in an empty field, saves it on Enter with its files, and cancels on Escape or Cancel without stopping the reply", async () => {
      await running();
      const files = [new AttachmentInput("notes.txt", "text/plain", "YQ==", null)];
      await key("ArrowUp");
      expect(editingNote()).toBeUndefined();
      await listed(waiting("w1", "first"), waiting("w2", "second", files));

      await type("draft");
      await key("ArrowUp");
      expect(editingNote()).toBeUndefined();
      await type("");
      for (const options of [{ shiftKey: true }, { altKey: true }, { ctrlKey: true }, { metaKey: true }])
        await key("ArrowUp", options);
      expect(editingNote()).toBeUndefined();

      await key("ArrowUp");
      expect([editingNote(), box().value, document.activeElement === box()]).toEqual([Resources.formatEditingNote(1), "second", true]);
      const save = present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-save-edit"));
      expect([save.textContent?.trim(), save.nextElementSibling, save.previousElementSibling?.classList.contains("nol-teamrun-composer-cancel-edit"),
        present(root().querySelector<HTMLElement>(".nol-teamrun-composer-bar")).hidden]).toEqual([Resources.saveEditLabel, null, true, true]);
      await type("");
      expect(save.disabled).toBe(false);
      await write("second, changed", { ctrlKey: true });
      expect(edited()).toEqual(["w2:second, changed:1"]);
      expect([editingNote(), box().value, added()]).toEqual([undefined, "", []]);

      await key("ArrowUp");
      await escape();
      expect([editingNote(), box().value]).toEqual([undefined, ""]);
      await key("ArrowUp");
      await click(present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-cancel-edit")));
      expect([editingNote(), box().value]).toEqual([undefined, ""]);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(0);
      await escape();
      expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
    });

    it.each(["first", "first, changed"])("clears the box when Enter saves a waiting message's edit as \"%s\" before the window has redrawn it", async text => {
      await running();
      await listed(waiting("w1", "first"));

      box().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
      if (text !== "first") {
        box().value = text;
        box().dispatchEvent(new Event("input", { bubbles: true }));
      }
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Wait.until(() => expect(edited()).toEqual([`w1:${text}:0`]));
      await fixture.whenStable();

      expect([box().value, editingNote(), added()]).toEqual(["", undefined, []]);
    });

    it("saves /reset or /logout typed in an edit as the waiting message's text with its files, by Save or Enter, and runs neither", async () => {
      await running();
      await listed(waiting("w1", "first", [new AttachmentInput("notes.txt", "text/plain", "YQ==", null)]));

      await key("ArrowUp");
      await type("/reset");
      await click(present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-save-edit")));
      await Wait.until(() => expect(edited()).toEqual(["w1:/reset:1"]));
      await key("ArrowUp");
      await write("/logout");
      await Wait.until(() => expect(edited()).toEqual(["w1:/reset:1", "w1:/logout:1"]));

      expect([SessionResets.teammatesOf(context), context.count(MethodName.ProviderSignOut), document.querySelector("nol-teamrun-confirm-dialog"), added()])
        .toEqual([[], 0, null, []]);
    });

    it.each(["Enter", "Save"])("still holds a panel back after a waiting message's edit is saved by %s, since nothing was sent", async way => {
      await running();
      await listed(waiting("w1", "first"));
      let now = 1_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => now);
      answerPanels();

      await key("ArrowUp");
      await type("first, changed");
      if (way === "Enter")
        await key("Enter");
      else
        await click(present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-save-edit")));
      await Wait.until(() => expect([edited(), box().value]).toEqual([["w1:first, changed:0"], ""]));
      askPanel("saved");
      now += Resources.typingSettleTime;
      askPanel("settled");

      expect(panelAnswers()).toEqual([["saved", PanelOutcome.Refused], ["settled", PanelOutcome.Done]]);
    });

    it("sends the answered flag with a message that waits, and keeps it through an edit while the quote stays", async () => {
      const flag = SampleFlags.of("f1", "Which branch?");
      const quote = `> ${flag.line}`;
      const message = (text: string): WaitingMessage => new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", text,
        SampleData.provenance.requested, "a1", [], [], null, null, false, [flag.id]), SampleData.timestamp);
      const answersOf = (method: MethodName): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(method))
        .map(t => method === MethodName.WaitingMessageAdd ? WaitingMessageAddParams.fromJson(t.parameters).message
          : WaitingMessageEditParams.fromJson(t.parameters).message).map(t => t.answeredFlagIds.join(","));
      await running();
      SampleFlags.emitIn(context, "c1", flag);
      await fixture.whenStable();

      await click(present(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .answer")));
      await write(`${quote}\n\nFrom main.`);
      await write(`${quote}\n\nAnother matter`);
      await listed(message(`${quote}\n\nFrom main.`));
      await key("ArrowUp");
      await write(`${quote}\n\nFrom the release branch.`);
      await key("ArrowUp");
      await write("Never mind.");

      expect([answersOf(MethodName.WaitingMessageAdd), answersOf(MethodName.WaitingMessageEdit), context.count(MethodName.PersonFlagDone)])
        .toEqual([["f1", ""], ["f1", ""], 0]);
    });

    it("names the teammate who raised a flag in a waiting message that goes to another one, also while the first answers the chat", async () => {
      new TeammateFixture(context);
      const flag = SampleFlags.of("f1", "Which branch?");
      await running();
      await write("@Alice over to you");
      await Wait.until(() => expect(buttonLabel()?.startsWith("@Alice ")).toBe(true));
      SampleFlags.emitIn(context, "c1", flag);
      await listed(new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", "From main.", SampleData.provenance.requested, "a1", [], [],
        "bob"), SampleData.timestamp));

      await key("ArrowUp");
      await click(present(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .answer")));

      expect(box().value).toBe(`> ${flag.line}\n\n@Alice\n\nFrom main.`);
    });

    it("forgets the flags of a waiting message once its edit is cancelled, so the same quote pasted later answers none", async () => {
      const flag = SampleFlags.of("f1", "Which branch?");
      const text = `> ${flag.line}\n\nFrom main.`;
      const answering = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageAdd))
        .map(t => WaitingMessageAddParams.fromJson(t.parameters).message.answeredFlagIds.join(","));
      await running();
      SampleFlags.emitIn(context, "c1", flag);
      await fixture.whenStable();
      await click(present(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .answer")));
      await write(text);
      await listed(new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", text, SampleData.provenance.requested, "a1", [], [], null,
        null, false, [flag.id]), SampleData.timestamp));

      await key("ArrowUp");
      const edited = box().value;
      await escape();
      await listed();
      await write(text);

      expect([edited, answering()]).toEqual([text, ["f1", ""]]);
    });

    it("forgets the flags of a waiting message whose unchanged edit is left with the chat, though its other tab stays open", async () => {
      const flag = SampleFlags.of("f1", "Which branch?");
      const text = `> ${flag.line}\n\nFrom main.`;
      const waitingOn = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageAdd))
        .map(t => WaitingMessageAddParams.fromJson(t.parameters).message.answeredFlagIds.join(","));
      await running();
      SampleFlags.emitIn(context, "c1", flag);
      await fixture.whenStable();
      await DraftBox.openAsync(fixture.debugElement.injector.get(ComposerDraftService));
      await click(present(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .answer")));
      await write(text);
      await listed(new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", text, SampleData.provenance.requested, "a1", [], [], null,
        null, false, [flag.id]), SampleData.timestamp));

      await key("ArrowUp");
      const edited = box().value;
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      fixture.componentRef.setInput("conversationId", "c1");
      await fixture.whenStable();
      await listed();
      await write(text);

      expect([edited, waitingOn()]).toEqual([text, ["f1", ""]]);
    });

    it("leaves a waiting message whose text the runtime clipped out of an edit on Up", async () => {
      await running();
      await listed(WaitingMessage.fromJson({ ...waiting("w1", "first").toJson(), clips: [{ path: "$.\"message\".\"text\"", length: 300_000 }] }));

      await key("ArrowUp");

      expect([editingNote(), box().value]).toEqual([undefined, ""]);
    });

    it("keeps an edit through an Escape that closes an input method's candidates, stopping nothing, and ends it on the next Escape", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      box().addEventListener("keydown", t => fixture.componentInstance.stopOnEscape(t), { once: true });

      await key("Escape", { isComposing: true });
      const composing = [editingNote(), box().value];
      await escape();

      expect([composing, [editingNote(), box().value], context.count(MethodName.RunningRepliesStop)])
        .toEqual([[Resources.editingWaitingNote, "first"], [undefined, ""], 0]);
    });

    it("puts the focus back in the box once Cancel edit ends an edit", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      const cancel = present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-cancel-edit"));
      cancel.focus();

      await click(cancel);

      expect([editingNote(), document.activeElement === box()]).toEqual([undefined, true]);
    });

    it("puts the focus in the box once Stop is pressed, so it never drops to the page as Stop turns off and goes", async () => {
      await running();
      await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).not.toBeNull());
      const stop = present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop"));
      stop.focus();

      await click(stop);

      expect([context.count(MethodName.RunningRepliesStop), document.activeElement === box()]).toEqual([1, true]);
    });

    it("leaves the reply running on an Escape with no element as its target", async () => {
      await running();
      await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).not.toBeNull());
      const escape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });

      fixture.componentInstance.stopOnEscape(escape);
      await fixture.whenStable();

      expect([escape.defaultPrevented, context.count(MethodName.RunningRepliesStop)]).toEqual([false, 0]);
    });

    it("types the text of cells pasted during an edit rather than refusing their picture", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      const transfer = transferOf([new File(["a"], "image.png", { type: "image/png" })]);
      transfer.setData(Resources.pastedTextMediaType, "Ana\t8");
      const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer });

      box().dispatchEvent(paste);
      await fixture.whenStable();

      expect([paste.defaultPrevented, root().querySelector(".nol-teamrun-composer-files-refused")]).toEqual([false, null]);
    });

    it("refuses a file pasted during an edit with a note, hides Add files, and saves the edit with the message's own files", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      const add = present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-add"));
      const paste = pasteOf([new File(["a"], "notes.txt", { type: "text/plain" })]);

      box().dispatchEvent(paste);
      await fixture.whenStable();
      const note = present(root().querySelector(".nol-teamrun-composer-files-refused"));
      const row = present(root().querySelector(".nol-teamrun-composer-editing")).getBoundingClientRect();
      const message = note.getBoundingClientRect();
      const field = box().getBoundingClientRect();
      const refused = [add.getClientRects().length === 0, note.textContent?.trim()];
      const transfer = new DataTransfer();
      transfer.items.add(new File(["a"], "notes.txt", { type: "text/plain" }));
      const over = new DragEvent("dragover", { dataTransfer: transfer, bubbles: true, cancelable: true });
      present(root().querySelector("form")).dispatchEvent(over);
      await fixture.whenStable();
      const highlighted = root().querySelector(".nol-teamrun-composer-card")?.classList.contains("nol-teamrun-composer-dropping");
      await write("first, changed");

      expect([message.top >= row.bottom, message.bottom <= field.top]).toEqual([true, true]);
      expect([...refused, rows().length, paste.defaultPrevented]).toEqual([true, Resources.editingFilesRefused, 0, true]);
      expect([over.defaultPrevented, highlighted]).toEqual([true, false]);
      expect([edited(), added()]).toEqual([["w1:first, changed:0"], []]);
    });

    describe.each([
      new ThemeLook("the fixture theme", FixtureTheme.theme, ThemeMode.Light),
      new ThemeLook("the fixture theme", FixtureTheme.theme, ThemeMode.Dark),
      new ThemeLook("the default theme", DefaultTheme.theme, ThemeMode.Light),
      new ThemeLook("the default theme", DefaultTheme.theme, ThemeMode.Dark)
    ])("in $look's $mode mode", ({ theme, mode }) => {
      beforeEach(() => AppearanceFixture.apply(theme, mode));

      afterEach(() => AppearanceFixture.reset());

      it("starts a file refusal's text where the edit note's text starts", async () => {
        await running();
        await listed(waiting("w1", "first"));
        await key("ArrowUp");
        const paste = pasteOf([new File(["a"], "notes.txt", { type: "text/plain" })]);

        box().dispatchEvent(paste);
        await fixture.whenStable();
        const textStart = (element: Element): number => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getBoundingClientRect().left;
        };
        const note = present(root().querySelector(".nol-teamrun-composer-files-refused"));
        const editing = present(root().querySelector(".nol-teamrun-composer-editing"));

        AppearanceFixture.expectPixels(textStart(note), textStart(editing));
      });
    });

    it("clears a file refusal when the next edit starts", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      const paste = pasteOf([new File(["a"], "notes.txt", { type: "text/plain" })]);
      box().dispatchEvent(paste);
      await fixture.whenStable();
      const refused = !Object.isNull(root().querySelector(".nol-teamrun-composer-files-refused"));

      await click(present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-cancel-edit")));
      await key("ArrowUp");

      expect([refused, editingNote(), root().querySelector(".nol-teamrun-composer-files-refused")]).toEqual([true, Resources.editingWaitingNote, null]);
    });

    it("keeps the other chat's text and files when an edit's save answers after a switch to it", async () => {
      await running();
      await listed(waiting("w1", "first"));
      const saving = new DeferredResponse();
      const other = new MessageAttachment("other.txt", "text/plain", 1, "D:/data/attachments/drafts/c2/other.txt");
      context.answer(MethodName.WaitingMessageEdit, () => saving.promise)
        .answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c2"
          ? SampleData.draftState(new Draft("c2", "for the other chat", [other], [], 2, SampleData.timestamp)) : SampleData.draftState(null));
      await key("ArrowUp");
      await write("first, changed");

      fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect([box().value, fileNames()]).toEqual(["for the other chat", ["other.txt"]]));
      const kept = context.keptDocuments.length;
      saving.resolve(null);
      await Wait.until(() => expect(context.keptDocuments).toHaveLength(kept + 1));
      await fixture.whenStable();

      expect([edited(), editingNote(), box().value, fileNames()]).toEqual([["w1:first, changed:0"], undefined, "for the other chat", ["other.txt"]]);
    });

    it("keeps an edit's text as its chat's unsent message when its save fails after a switch to another chat", async () => {
      await running();
      await listed(waiting("w1", "first"));
      const saving = new DeferredResponse();
      context.answer(MethodName.WaitingMessageEdit, () => saving.promise);
      const saves = (): string[][] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftSave))
        .map(t => DraftSaveParams.fromJson(t.parameters)).map(t => [t.chatId, t.text]);
      await key("ArrowUp");
      await write("first, changed");

      fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect(editingNote()).toBeUndefined());
      saving.reject(new Error("Disconnected"));
      await Wait.until(() => expect(saves()).toEqual([["c1", "first, changed"]]));

      expect([edited(), box().value]).toEqual([["w1:first, changed:0"], ""]);
    });

    it("keeps an edit's text as its chat's unsent message when its save fails while the next chat's unsent message is still being read", async () => {
      await running();
      await listed(waiting("w1", "first"));
      const saving = new DeferredResponse();
      const reading = new DeferredResponse();
      context.answer(MethodName.WaitingMessageEdit, () => saving.promise)
        .answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c2" ? reading.promise : SampleData.draftState(null));
      const reads = (): number => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftRead)
        && ChatIdParams.fromJson(t.parameters).chatId === "c2").length;
      const saves = (): string[][] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftSave))
        .map(t => DraftSaveParams.fromJson(t.parameters)).map(t => [t.chatId, t.text]);
      await key("ArrowUp");
      await write("first, changed");

      fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect(reads()).toBe(1));
      saving.reject(new Error("Disconnected"));
      await Wait.until(() => expect(saves()).toEqual([["c1", "first, changed"]]));
      reading.resolve(SampleData.draftState(null));
      await Wait.until(() => expect(box().value).toBe(""));

      expect([edited(), editingNote()]).toEqual([["w1:first, changed:0"], undefined]);
    });

    it("saves an edited answer to a question for the teammate that asked, without choosing the teammate its text names", async () => {
      new TeammateFixture(context);
      await running();
      await listed(new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", "Ask @Bob first", SampleData.provenance.requested, "a1", [], [],
        "alice", null, false, [], false, true), SampleData.timestamp));
      await key("ArrowUp");

      await write("Ask @Bob later");

      await Wait.until(() => expect(edited()).toEqual(["w1:Ask @Bob later:0"]));
      await Wait.until(() => expect(editingNote()).toBeUndefined());
      const message = WaitingMessageEditParams.fromJson(context.parametersOf(MethodName.WaitingMessageEdit)).message;
      expect([message.mentionedTeammateIds, message.responderTeammateId, message.answersQuestion]).toEqual([[], "alice", true]);
      expect(context.count(MethodName.ChatResponderSet)).toBe(0);
    });

    describe("Answer on a flag while the answer to a question is edited", () => {
      const branch = SampleFlags.of("f1", "Which branch?", "bob");
      const release = SampleFlags.suggesting("f2", "Release today?", "Yes, release it.", "bob");
      const question = new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", "The web", SampleData.provenance.requested, "a1", [], [],
        "alice", null, false, [], false, true), SampleData.timestamp);
      const answer = async (flag: PersonFlag): Promise<void> => {
        const row = [...root().querySelectorAll("nol-teamrun-person-flags .row")].find(t => t.querySelector(".line")?.textContent?.trim() === flag.line);
        await click(Required.of(row?.querySelector<HTMLButtonElement>(".answer")));
        await fixture.whenStable();
      };
      const edit = async (...flags: readonly PersonFlag[]): Promise<void> => {
        new TeammateFixture(context);
        listAnsweredBy("alice", "alice");
        await running();
        SampleFlags.emitIn(context, "c1", ...flags);
        await listed(question);
        await key("ArrowUp");
      };
      const saved = (): MessageSendParams => WaitingMessageEditParams.fromJson(context.parametersOf(MethodName.WaitingMessageEdit)).message;

      it("leaves the edited answer for the teammate that asked, and puts the flag's answer in the box as the next message", async () => {
        await edit(branch);

        await answer(branch);
        await answer(branch);
        const editing = box().value;
        await write("The web, please");
        await Wait.until(() => expect(editingNote()).toBeUndefined());
        await fixture.whenStable();
        const next = box().value;
        await key("Enter");

        await Wait.until(() => expect(added()).toHaveLength(1));
        const message = WaitingMessageAddParams.fromJson(context.parametersOf(MethodName.WaitingMessageAdd)).message;
        expect([editing, saved().text, saved().responderTeammateId, saved().answeredFlagIds]).toEqual(["The web", "The web, please", "alice", []]);
        expect([next, message.mentionedTeammateIds, message.answeredFlagIds]).toEqual(["> Which branch?\n\n@Bob\n\n", ["bob"], ["f1"]]);
      });

      it.each([
        new DraftCase("cancelled", null),
        new DraftCase("saved", "The web, please")
      ])("saves which flag the next message answers once the edit is $when", async ({ kept }) => {
        const stored = new StoredDrafts(context);
        await edit(branch);
        await answer(branch);

        await (Object.isNull(kept) ? escape() : write(kept));
        await Wait.until(() => expect(editingNote()).toBeUndefined());
        await fixture.whenStable();
        await Promise.all([...context.saves].map(t => t()));

        expect([stored.textOf("c1"), stored.flagsOf("c1").map(t => t.id)]).toEqual(["> Which branch?\n\n@Bob\n\n", ["f1"]]);
      });

      it("puts the quotes of two flags answered during the edit above one answer to both", async () => {
        const notes = SampleFlags.of("f3", "Which notes?", "bob");
        await edit(branch, notes);

        await click(Required.of(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .more")));
        await answer(branch);
        await answer(notes);
        await escape();
        await fixture.whenStable();
        const kept = box().value;
        await key("Enter");

        await Wait.until(() => expect(added()).toHaveLength(1));
        const message = WaitingMessageAddParams.fromJson(context.parametersOf(MethodName.WaitingMessageAdd)).message;
        expect([kept, message.mentionedTeammateIds, message.answeredFlagIds]).toEqual(["> Which branch?\n\n> Which notes?\n\n@Bob\n\n", ["bob"], ["f1", "f3"]]);
      });

      it("keeps the answers of several flags, a suggested one too, below each other once the edit is cancelled", async () => {
        await edit(branch, release);

        await click(Required.of(root().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .more")));
        await answer(branch);
        await answer(release);
        await escape();
        await fixture.whenStable();
        const kept = box().value;
        await key("Enter");

        await Wait.until(() => expect(added()).toHaveLength(1));
        const message = WaitingMessageAddParams.fromJson(context.parametersOf(MethodName.WaitingMessageAdd)).message;
        expect([kept, message.mentionedTeammateIds, message.answeredFlagIds])
          .toEqual(["> Which branch?\n\n@Bob\n\n> Release today?\n\nYes, release it.", ["bob"], ["f1", "f2"]]);
        expect(context.count(MethodName.WaitingMessageEdit)).toBe(0);
      });
    });

    it("saves an edit with the teammates its new text mentions, not the ones the message first named", async () => {
      new TeammateFixture(context);
      await running();
      await listed(new WaitingMessage("w1", MessageDelivery.Queue,
        new MessageSendParams("c1", "@Bob check X", SampleData.provenance.requested, "a1", [], ["bob"]), SampleData.timestamp));
      await key("ArrowUp");

      await write("@Alice check X");

      await Wait.until(() => expect(edited()).toEqual(["w1:@Alice check X:0"]));
      const params = WaitingMessageEditParams.fromJson(context.parametersOf(MethodName.WaitingMessageEdit));
      expect(params.message.mentionedTeammateIds).toEqual(["alice"]);
    });

    it("keeps an edit open when its save fails, so the next Enter tries the edit again and sends no new message", async () => {
      await running();
      await listed(waiting("w1", "first"));
      context.fail(MethodName.WaitingMessageEdit, "Disconnected");
      await key("ArrowUp");

      await write("first, changed");
      await Wait.until(() => expect(context.noticeText()).not.toBeNull());
      const failed = [editingNote(), box().value];
      context.answer(MethodName.WaitingMessageEdit, () => null);
      await key("Enter");

      expect(failed).toEqual([Resources.editingWaitingNote, "first, changed"]);
      await Wait.until(() => expect(editingNote()).toBeUndefined());
      expect([edited(), added(), box().value]).toEqual([["w1:first, changed:0", "w1:first, changed:0"], [], ""]);
    });

    it("ends editing once its message no longer waits, and keeps the text to send as a new message", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      expect(editingNote()).toBe(Resources.editingWaitingNote);
      await type("first, changed");

      await listed();
      expect([editingNote(), box().value, main().textContent?.trim()])
        .toEqual([undefined, "first, changed", Resources.deliveryLabels[MessageDelivery.Steer]]);
      await key("Enter");
      expect([edited(), added()]).toEqual([[], ["Steer:c1:first, changed"]]);
    });

    it("closes an edit whose text wasn't changed once its message is sent, and puts nothing in the field", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");

      await listed();

      expect([editingNote(), box().value, edited(), context.noticeText()]).toEqual([undefined, "", [], null]);
    });

    it.each([
      { when: "before the click on Save", code: ErrorCode.NotFound, ids: ["w1"], isListed: false, text: "first, changed" },
      { when: "between the click and the answer, and leaves the list before it", code: ErrorCode.NotFound, ids: ["w1"], isListed: false,
        text: "first, changed" },
      { when: "while it is still listed as being sent", code: ErrorCode.Conflict, ids: ["w1", ProtocolResources.messageSentRefusal], isListed: true,
        text: "first, changed" },
      { when: "while it is still listed as being sent, its text unchanged", code: ErrorCode.Conflict, ids: ["w1", ProtocolResources.messageSentRefusal],
        isListed: true, text: "first" }
    ])("closes an edit without an error when its message is sent $when, and keeps changed text once", async ({ when, code, ids, isListed, text }) => {
      const answer = new DeferredResponse();
      const stored = new StoredDrafts(context);
      stored.store("c1", "");
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      await type(text);
      context.answer(MethodName.WaitingMessageEdit, () => answer.promise);

      await key("Enter");
      await Wait.until(() => expect(context.count(MethodName.WaitingMessageEdit)).toBe(1));
      if (isListed)
        await listed(waiting("w1", "first").withGoing());
      else if (when.startsWith("between"))
        await listed();
      answer.reject(new RefusedError("TeamRun is sending this message right now.", code, ...ids));
      const left = text === "first" ? "" : text;
      await Wait.until(() => expect([editingNote(), box().value]).toEqual([undefined, left]));
      await listed();

      expect([editingNote(), box().value, added(), context.noticeText()]).toEqual([undefined, left, [], null]);
    });

    it.each(Object.values(EditOutcome))("ends an edit unless its save failed, and keeps its text unless it was saved: %s", async outcome => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      if (outcome === EditOutcome.Sent)
        context.refuse(MethodName.WaitingMessageEdit, ErrorCode.Conflict, "Being sent.", "w1", ProtocolResources.messageSentRefusal);
      if (outcome === EditOutcome.Failed)
        context.fail(MethodName.WaitingMessageEdit, "Disconnected");

      await write("first, changed");

      const isFailed = outcome === EditOutcome.Failed;
      const left = [isFailed ? Resources.editingWaitingNote : undefined, outcome === EditOutcome.Saved ? "" : "first, changed", isFailed];
      await Wait.until(() => expect([editingNote(), box().value, context.noticeText() !== null]).toEqual(left));
    });

    it.each([
      { way: "Save", text: "first, changed" },
      { way: "Enter", text: "first, changed" },
      { way: "Save", text: "first" },
      { way: "Enter", text: "first" }
    ])("sends no second message when $way comes right as the edited message leaves the list, its text now: $text", async ({ way, text }) => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      await type(text);
      const before = sent().length;

      context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", []).toJson());
      const shown = editingNote();
      if (way === "Save")
        present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-save-edit")).click();
      else
        box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await fixture.whenStable();

      expect(shown).toBe(Resources.editingWaitingNote);
      expect([sent().length - before, added(), edited(), editingNote(), box().value]).toEqual([0, [], [], undefined, text === "first" ? "" : text]);
    });

    it("keeps an open edit while its message is being sent, doesn't open one then, and edits it again once the reply refuses it", async () => {
      await running();
      await listed(waiting("w1", "first").withGoing());
      await key("ArrowUp");
      const going = editingNote();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      await type("first, changed");
      context.refuse(MethodName.WaitingMessageEdit, ErrorCode.Conflict, "Being sent.", "w1", ProtocolResources.messageSentRefusal);
      await listed(waiting("w1", "first").withGoing());
      const open = [editingNote(), box().value];
      await key("Enter");
      await Wait.until(() => expect(editingNote()).toBeUndefined());
      const closed = box().value;
      await listed(waiting("w1", "first"));
      await type("");
      await key("ArrowUp");

      expect([going, open, closed]).toEqual([undefined, [Resources.editingWaitingNote, "first, changed"], "first, changed"]);
      expect([editingNote(), box().value]).toEqual([Resources.editingWaitingNote, "first"]);
    });

    it("keeps the text of an edit whose message no longer waits as the chat's unsent message, below one a save finds meanwhile", async () => {
      const stored = new StoredDrafts(context);
      stored.store("c1", "old");
      stored.refusesReads = true;
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      await type("first, changed");

      stored.refusesReads = false;
      await listed();
      await Promise.all([...context.saves].map(t => t()));
      await fixture.whenStable();

      expect([editingNote(), box().value, stored.textOf("c1")]).toEqual([undefined, "old\n\nfirst, changed", "old\n\nfirst, changed"]);
    });

    it("ends an edit when the composer shows another chat, and keeps what it changed as its chat's unsent message, which goes as a new one", async () => {
      const stored = new StoredDrafts(context);
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      await type("first, changed");

      fixture.componentRef.setInput("conversationId", "c2");
      await Wait.until(() => expect(box().value).toBe(""));
      fixture.componentRef.setInput("conversationId", "c1");
      await Wait.until(() => expect(box().value).not.toBe(""));
      const back = [editingNote(), box().value, stored.textOf("c1")];
      await write("then the docs");

      expect(back).toEqual([undefined, "first, changed", "first, changed"]);
      expect([edited(), added()]).toEqual([[], ["Steer:c1:then the docs"]]);
    });

    it("shows the other window's draft a save refused as stale finds once an edit ends, and leaves the edit and the waiting message's text as they were", async () => {
      const held = new DeferredResponse();
      await running();
      await listed(waiting("w1", "first"));
      context.answer(MethodName.DraftSave, () => held.promise.then(() => {
        throw new RefusedError("The draft changed.", ErrorCode.Conflict, "c1");
      })).answer(MethodName.DraftRead, () => SampleData.draftState(new Draft("c1", "from the other window", [], [], 4, SampleData.timestamp)));
      await type("an aside");
      const saving = [...context.saves].at(-1)?.();
      await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
      await type("");
      await key("ArrowUp");
      await type("first, changed");
      const edit = editingNote();

      held.resolve(null);
      await saving;
      await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(2));
      await fixture.whenStable();
      const during = box().value;
      await escape();

      expect([edit, during, editingNote(), edited(), box().value]).toEqual([Resources.editingWaitingNote, "first, changed", undefined, [], "from the other window"]);
    });

    it("ends an edit whose words changed when the window closes, keeps them as the unsent message, and leaves the waiting message as it was", async () => {
      const stored = new StoredDrafts(context);
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      await type("first, changed");

      await Promise.all([...context.saves].map(t => t()));
      await fixture.whenStable();

      expect([editingNote(), box().value, stored.textOf("c1"), edited()]).toEqual([undefined, "first, changed", "first, changed", []]);
    });

    it("registers a waiting message's edit as unsaved text while its words differ, and releases it when it is emptied, cancelled or saved", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      const started = context.unsavedTexts.size;
      await type("first, changed");
      const changed = context.unsavedTexts.size;
      await type("first");
      const typedBack = context.unsavedTexts.size;
      await type("first, changed again");
      const again = context.unsavedTexts.size;
      await type("");
      const emptied = context.unsavedTexts.size;
      await type("first, changed at last");
      await escape();
      const cancelled = context.unsavedTexts.size;

      await key("ArrowUp");
      await write("first, saved");
      await fixture.whenStable();

      expect([started, changed, typedBack, again, emptied, cancelled, edited(), context.unsavedTexts.size]).toEqual([0, 1, 0, 1, 0, 0, ["w1:first, saved:0"], 0]);
    });

    it("waits at closing for an edit that is being saved, and keeps its words as the unsent message when that save fails", async () => {
      const stored = new StoredDrafts(context);
      const saving = new DeferredResponse();
      await running();
      await listed(waiting("w1", "first"));
      context.answer(MethodName.WaitingMessageEdit, () => saving.promise.then(() => {
        throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
      }));
      await key("ArrowUp");
      await type("first, changed");
      await key("Enter");
      await Wait.until(() => expect(edited()).toHaveLength(1));

      const closing = Promise.all([...context.saves].map(t => t()));
      saving.resolve(null);
      await closing;
      await fixture.whenStable();

      expect([editingNote(), box().value, stored.textOf("c1")]).toEqual([undefined, "first, changed", "first, changed"]);
    });

    it.each([new DraftCase("fails", "first, changed"), new DraftCase("succeeds", null)])("keeps the words of an edit whose tab closed while it was saved and the window began to close once, when that save $when", async ({ when, kept }) => {
      const stored = new StoredDrafts(context);
      const saving = new DeferredResponse();
      await running();
      await listed(waiting("w1", "first"));
      context.answer(MethodName.WaitingMessageEdit, () => saving.promise.then(() => {
        if (when === "fails")
          throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
        return null;
      }));
      await key("ArrowUp");
      await type("first, changed");
      await key("Enter");
      await Wait.until(() => expect(edited()).toHaveLength(1));

      fixture.destroy();
      const closing = Promise.all([...context.saves].map(t => t()));
      saving.resolve(null);
      await closing;

      expect([stored.textOf("c1"), context.count(MethodName.DraftSave)]).toEqual([kept, Object.isNull(kept) ? 0 : 1]);
    });

    it("ends an edit when the composer takes a rewound message, so Enter sends the rewound text as a new message", async () => {
      await running();
      await listed(waiting("w1", "first"));
      context.answer(MethodName.ChatRewind, () => new ChatRewindResult(SampleData.conversation, [], null).toJson());
      await key("ArrowUp");
      await type("first, changed");

      await ChatStoreService.of(context).rewind(SampleData.userMessage, false);
      ChatStoreService.of(context).offerRewoundDraft(SampleData.userMessage);
      await Wait.until(() => expect(document.querySelector(".nol-teamrun-confirm")).not.toBeNull());
      document.querySelector<HTMLButtonElement>(".nol-teamrun-confirm")?.click();
      await fixture.whenStable();
      const rewound = box().value;
      const taken = editingNote();
      await key("Enter");

      expect([taken, rewound === "first, changed", rewound.length > 0]).toEqual([undefined, false, true]);
      expect(edited()).toEqual([]);
      expect([...added().map(t => t.split(":").slice(2).join(":")), ...sent().slice(1).map(t => t.text)]).toEqual([rewound]);
    });

    it("keeps an edit and its words when the question about a rewound message is closed", async () => {
      await running();
      await listed(waiting("w1", "first"));
      context.answer(MethodName.ChatRewind, () => new ChatRewindResult(SampleData.conversation, [], null).toJson());
      await key("ArrowUp");
      await type("first, changed");

      await ChatStoreService.of(context).rewind(SampleData.userMessage, false);
      ChatStoreService.of(context).offerRewoundDraft(SampleData.userMessage);
      await Wait.until(() => expect(document.querySelector(".nol-teamrun-cancel")).not.toBeNull());
      document.querySelector<HTMLButtonElement>(".nol-teamrun-cancel")?.click();
      await fixture.whenStable();

      expect([Object.isUndefined(editingNote()), box().value, edited()]).toEqual([false, "first, changed", []]);
    });

    it("keeps the text of an edit out of the chat's unsent message while it is open and after Escape, and adds a changed one when its tab closes", async () => {
      await running();
      await listed(waiting("w1", "And run the linter after that"));
      const saves = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftSave))
        .map(t => DraftSaveParams.fromJson(t.parameters).text);

      await key("ArrowUp");
      await type("And run the linter after that too");
      await fixture.whenStable();
      await escape();
      await key("ArrowUp");
      fixture.destroy();
      await Promise.all([...context.saves].map(t => t()));
      const unchanged = saves();
      await render();
      await key("ArrowUp");
      await type("And run the linter after that, then the tests");
      fixture.destroy();
      await Wait.until(() => expect(saves()).toHaveLength(1));

      expect([unchanged, saves()]).toEqual([[], ["And run the linter after that, then the tests"]]);
      expect(context.count(MethodName.RunningRepliesStop)).toBe(0);
    });

    it("cancels an edit without stopping the reply on Escape from Cancel or Save once Save's tooltip is closed, and stops the reply from the split button",
      async () => {
        await running();
        await listed(waiting("w1", "first"));
        const escapeOn = async (target: HTMLElement): Promise<void> => {
          target.addEventListener("keydown", t => fixture.componentInstance.stopOnEscape(t), { once: true });
          target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
          await fixture.whenStable();
        };
        const state = (): unknown[] => [editingNote(), box().value, context.count(MethodName.RunningRepliesStop)];

        await key("ArrowUp");
        const cancel = present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-cancel-edit"));
        cancel.focus();
        await escapeOn(cancel);
        const fromCancel = state();
        await key("ArrowUp");
        const save = present(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-save-edit"));
        TestBed.inject(FocusMonitor).focusVia(save, "keyboard");
        await Wait.until(() => expect(document.querySelector("nol-tooltip")).not.toBeNull());
        await escapeOn(save);
        const underTooltip = state();
        await escapeOn(save);
        const fromMain = state();
        await escapeOn(main());

        expect(fromCancel).toEqual([undefined, "", 0]);
        expect(underTooltip).toEqual([Resources.editingWaitingNote, "first", 0]);
        expect(fromMain).toEqual([undefined, "", 0]);
        expect(context.count(MethodName.RunningRepliesStop)).toBe(1);
      });

    it("offers Edit on a waiting message only while the field is empty, and puts the picked one in the field", async () => {
      await running();
      await listed(waiting("w1", "first"), waiting("w2", "second"));
      const edit = (): HTMLButtonElement => present(document.querySelector<HTMLButtonElement>(".nol-teamrun-waiting-edit"));
      const menuOf = async (row: number): Promise<void> => click(present(root().querySelectorAll<HTMLButtonElement>(".nol-teamrun-waiting-menu")[row]));

      await type("draft");
      await menuOf(0);
      expect(edit().getAttribute("aria-disabled")).toBe("true");
      await menuOf(0);
      await type("");
      await menuOf(0);
      await click(edit());
      expect([editingNote(), box().value]).toEqual([Resources.editingWaitingNote, "first"]);
      await key("Enter");
      expect(edited()).toEqual(["w1:first:0"]);

      await pick([new File(["a"], "late.txt")]);
      await key("ArrowUp");
      expect(editingNote()).toBeUndefined();
      await menuOf(0);
      expect(edit().getAttribute("aria-disabled")).toBe("true");
    });

    it("lines the editing note and its Cancel up with the field's text, above it", async () => {
      await running();
      await listed(waiting("w1", "first"));
      await key("ArrowUp");
      const note = present(root().querySelector<HTMLElement>(".nol-teamrun-composer-editing")).getBoundingClientRect();
      const field = box().getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(box()).paddingInlineStart);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      expect((note.left - field.left - inset) / rem).toBeCloseTo(0, 1);
      expect(note.bottom).toBeLessThanOrEqual(field.top + 0.5);
    });

    describe("under forced colours and at 200% zoom", () => {
      const settle = (): Promise<void> => fixture.whenStable();
      const lastMenu = (): HTMLElement => present([...document.querySelectorAll<HTMLElement>("nol-menu")].at(-1));
      const shut = async (trigger: HTMLElement): Promise<void> => {
        if (!Object.isNull(document.querySelector("nol-menu")))
          await click(trigger);
        await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      };
      const busy = async (): Promise<void> => {
        await running();
        await listed(waiting("w1", "look again"), waiting("w2", "", [new AttachmentInput("notes.txt", "text/plain", "YQ==", null)]),
          new WaitingMessage("w3", MessageDelivery.Steer, new MessageSendParams("c1", "then the docs", SampleData.provenance.requested, "a1"), SampleData.timestamp,
            "The provider refused it."));
        await Wait.until(() => expect(root().querySelectorAll(".nol-teamrun-waiting-row")).toHaveLength(3));
        await type("and the tests");
      };
      const waitingMenu = (): HTMLButtonElement => present(root().querySelector<HTMLButtonElement>(".nol-teamrun-waiting-menu"));

      it("keeps Stop, the ways to send, the waiting messages and both their menus visible under forced colours, with their states and focus rings", async () => {
        await busy();
        expect(await AccessibilityFixture.expectVisibleForcedAsync(root())).toBeGreaterThan(0);
        await click(arrow());
        await AccessibilityFixture.expectVisibleForcedAsync(lastMenu());
        await shut(arrow());
        await click(waitingMenu());
        await AccessibilityFixture.expectVisibleForcedAsync(lastMenu());
        await shut(waitingMenu());
      });

      it("neither cuts, crosses nor loses Stop, the ways to send, the waiting messages or their menus at 200% zoom", async () => {
        await busy();
        await AccessibilityFixture.expectFitsZoomedAsync(root(), settle, [".nol-teamrun-context-text-only"]);
        for (const trigger of [arrow, waitingMenu])
          await AccessibilityFixture.zoomedAsync(async () => {
            await click(trigger());
            await AccessibilityFixture.expectFitsZoomedAsync(lastMenu(), settle);
            await shut(trigger());
          });
      });
    });
  });

  it("sends only on Ctrl+Enter or Cmd+Enter while the send key setting asks for it, and on Enter again once it changes back", async () => {
    context.answer(MethodName.MessageSend, () => answered()).changeSetting(Resources.sendKeySetting, SendKey.ModEnter);
    await prepare();
    await render();
    await ready();

    await type("first");
    await key("Enter");
    expect(sent()).toEqual([]);
    await key("Enter", { ctrlKey: true });
    await Wait.until(() => expect(sent()).toHaveLength(1));
    await type("second");
    await key("Enter", { metaKey: true });
    await Wait.until(() => expect(sent()).toHaveLength(2));
    context.changeSetting(Resources.sendKeySetting, SendKey.Enter);
    await type("third");
    await key("Enter");

    await Wait.until(() => expect(sent().map(t => t.text)).toEqual(["first", "second", "third"]));
  });

  it("takes focus from the Focus the composer command for its own conversation, and stops offering it when it leaves", async () => {
    await prepare();
    await render();
    const targets = CommandTargetsService.of(context);
    expect([targets.canFocusComposer("c1"), targets.canFocusComposer("c2")]).toEqual([true, false]);

    targets.focusComposer("c1");
    expect(document.activeElement).toBe(box());
    fixture.componentRef.setInput("conversationId", "c2");
    await fixture.whenStable();
    expect([targets.canFocusComposer("c1"), targets.canFocusComposer("c2")]).toEqual([false, true]);
    fixture.destroy();

    expect(targets.canFocusComposer("c2")).toBe(false);
  });

  it("tells a panel request the person is typing while its box has the window's focus with text in it", async () => {
    await prepare();
    await render();
    const targets = CommandTargetsService.of(context);
    const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const states: boolean[] = [targets.isTypingInAnyChat()];

    box().focus();
    states.push(targets.isTypingInAnyChat());
    await type("Ask");
    states.push(targets.isTypingInAnyChat());
    hasFocus.mockReturnValue(false);
    states.push(targets.isTypingInAnyChat());
    hasFocus.mockReturnValue(true);
    box().blur();
    states.push(targets.isTypingInAnyChat());

    expect(states).toEqual([false, false, true, false, false]);
  });

  it("lets a panel open at once after a message is sent, and holds it back for a key pressed after that or text in its box", async () => {
    let now = 1_000_000;
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await render();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    answerPanels();
    const press = (key: string): boolean => box().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    box().focus();
    press("o");
    await type("Open the page");
    askPanel("written");

    press("Enter");
    await Wait.until(() => expect([sent().map(t => t.text), box().value]).toEqual([["Open the page"], ""]));
    askPanel("sent");
    press("a");
    now += Resources.typingSettleTime - 1;
    askPanel("pressed after");
    now += 1;
    askPanel("settled");
    await type("And");
    askPanel("written again");

    expect(panelAnswers()).toEqual([
      ["written", PanelOutcome.Refused], ["sent", PanelOutcome.Done], ["pressed after", PanelOutcome.Refused], ["settled", PanelOutcome.Done],
      ["written again", PanelOutcome.Refused]]);
  });

  it("opens no picker when a failed reply asks to choose a model while it has no provider", async () => {
    context.answer(MethodName.ProviderKindList, () => []);
    await prepare();
    await render();
    CommandTargetsService.of(context).openComposerSettings("c1");
    await fixture.whenStable();
    expect(items()).toEqual([]);
  });

  it("opens the picker at Refresh models, first in its keyboard order, when a failed reply asks to choose a model, with nothing else in it focused first, the models under it, and the arrow keys going on from it", async () => {
    await prepare();
    await render();
    await ready();
    const reached: Element[] = [];
    const track = (event: FocusEvent): void => {
      if (event.target instanceof Element && !Object.isNull(event.target.closest(".nol-teamrun-composer-models")))
        reached.push(event.target);
    };
    document.addEventListener("focusin", track);
    try {
      CommandTargetsService.of(context).openComposerSettings("c1");
      await fixture.whenStable();
      expect(refreshes()).toBe(1);
      expect(labels()).toContain("gpt-5");
      await Wait.until(() => expect(document.activeElement).toBe(refresh()));
      const first = [...reached];
      await userEvent.keyboard("{ArrowDown}");
      await fixture.whenStable();

      expect([first, document.activeElement === refresh(), Required.of(refresh().closest("nol-menu")).contains(document.activeElement)])
        .toEqual([[refresh()], false, true]);
    }
    finally {
      document.removeEventListener("focusin", track);
    }
    await close();
  });

  it("tells New chat its chat is fresh only while nothing is sent and it holds no text, mention or attachment", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson()).answer(MethodName.MessageSend, answered);
    const store = await prepare();
    await render();
    const targets = CommandTargetsService.of(context);
    await Wait.until(() => expect(store.isHistoryLoaded("c1")).toBe(true));
    const states: boolean[] = [targets.isFresh("c1")];

    await type("Ask");
    states.push(targets.isFresh("c1"));
    await type(" ");
    states.push(targets.isFresh("c1"));
    await type("@Ali");
    await Wait.until(() => expect(names()).toContain("Alice"));
    await key("Enter");
    const chips = root().querySelectorAll(".nol-mention-chip").length;
    states.push(targets.isFresh("c1"));
    await type("");
    await pick([sized("notes.txt", 4, "text/plain")]);
    states.push(targets.isFresh("c1"));
    await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-remove")));
    states.push(targets.isFresh("c1"));
    await type("Ask");
    await send();
    await Wait.until(() => expect(box().value).toBe(""));

    expect([chips, [...states, targets.isFresh("c1")]]).toEqual([1, [true, false, true, false, false, true, false]]);
  });

  it("offers the default model every level a listed model offers when the provider says its unlisted default takes them, as Copilot's Auto, with a remembered one checked", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("claude-opus", "Claude Opus", "", ["high", "max"], false, null, true),
      new ProviderModel("gpt-5-mini", "GPT-5 mini", "", ["low", "medium"], false, null, true)], true, false, null, false, [], null, true));
    answering(null, "medium");
    await prepare();
    await render();
    await ready();

    await choose();
    expect(rowsOf("efforts").map(labelOf)).toEqual(["Low", "Medium", "High", "Max"]);
    expect(rowsOf("efforts").filter(t => t.getAttribute("aria-checked") === "true").map(labelOf)).toEqual(["Medium"]);
    await close();
  });

  it("tags no level of a local model, checks Thinking off while none is chosen, and tags another provider's default", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gemma", "Gemma", "", ["off", "on"], true, null, true, null, { off: "Thinking off", on: "Thinking on" }, [], null, null, null, "off"),
      new ProviderModel("muse", "Muse", "", ["low", "medium", "high", "xhigh"], false, null, true, null, { xhigh: "Extra high" }),
      new ProviderModel("gpt-5", "GPT-5", "", ["low", "high"], false, null, true, "high")
    ]));
    answeringInChat(new ChatMemberSettings("gpt-5", "low"));
    await prepare();
    await render();
    const checked = (): string[] => rowsOf("efforts").filter(t => t.getAttribute("aria-checked") === "true").map(labelOf);
    const tags = (): (string | null)[] => rowsOf("efforts").map(t => t.querySelector(".nol-menu-item-tag")?.textContent?.trim() ?? null);
    const seen: unknown[] = [];

    for (const name of ["Gemma", "Muse", "GPT-5"]) {
      await choose(name);
      await ready();
      await choose();
      seen.push([chosen()?.effort ?? null, rowsOf("efforts").map(labelOf), checked(), tags()]);
      await close();
    }

    expect(seen).toEqual([[null, ["Thinking off", "Thinking on"], ["Thinking off"], [null, null]],
      [null, ["Low", "Medium", "High", "Extra high"], [], [null, null, null, null]],
      [null, ["Low", "High"], ["High"], [null, Resources.recommendedEffortTag]]]);
  });

  it("checks the effort the provider's configuration sets while none is chosen, as an unlisted row when the model doesn't list it, and tags the model's own default", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", ["low", "high", "xhigh"], true, null, true, "high", { xhigh: "Extra high" }, [], null, null, null, "xhigh",
        { xhigh: "Runs for hours." }),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", ["low", "medium"], false, null, true, "medium", { xhigh: "Extra high" }, [], null, null, null, "xhigh")
    ]));
    answeringInChat(new ChatMemberSettings("gpt-5-mini", "low"));
    await prepare();
    await render();
    const labels = (): string[] => rowsOf("efforts").map(labelOf);
    const checked = (): string[] => rowsOf("efforts").filter(t => t.getAttribute("aria-checked") === "true").map(labelOf);
    const tags = (): (string | null)[] => rowsOf("efforts").map(t => t.querySelector(".nol-menu-item-tag")?.textContent?.trim() ?? null);

    await choose("GPT-5");
    await ready();
    await choose();
    expect([chosen()?.effort ?? null, buttonLabel()]).toEqual([null, "@Alice · GPT-5 · Extra high"]);
    expect([labels(), checked(), tags()]).toEqual([["Low", "High", "Extra high"], ["Extra high"], [null, Resources.recommendedEffortTag, null]]);
    expect(rowsOf("efforts").map(t => t.querySelector(".nol-menu-item-description")?.textContent?.trim() ?? null)).toEqual([null, null, "Runs for hours."]);
    await close();

    await choose("GPT-5 Mini");
    await ready();
    await choose();
    expect([chosen()?.effort ?? null, buttonLabel()]).toEqual([null, "@Alice · GPT-5 Mini · Extra high"]);
    expect([labels(), checked(), tags()])
      .toEqual([[Resources.formatUnlisted("Extra high"), "Low", "Medium"], [Resources.formatUnlisted("Extra high")], [null, null, Resources.recommendedEffortTag]]);
    await close();
  });

  it("offers no levels for the default model of a provider that marks no default and doesn't say its default takes the listed ones", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5-mini", "GPT-5 mini", "", ["low", "medium"], false, null, true),
      new ProviderModel("gpt-5.5", "GPT-5.5", "", ["medium", "high"], false, null, true)]));
    answering(null, "medium");
    await prepare();
    await render();
    await ready();

    await choose();
    expect(rowsOf("efforts").map(labelOf)).toEqual([Resources.formatUnlisted("medium")]);
    await close();
  });

  it("keeps remembered choices the catalogs no longer offer, marked unavailable, checks the model's, and refreshes the models", async () => {
    answering("old-model", "max");
    await prepare();
    await render();
    await ready();
    expect(summary()).toContain("Alice · gpt-5, old-model not available · Max · Codex · Work · This computer");

    await choose();
    expect(rowsOf("models").filter(t => t.getAttribute("aria-checked") === "true").map(labelOf)).toEqual(["old-model (not offered right now)"]);
    await close();
    await choose();
    expect(labels()).toContain("max (not offered right now)");
    await close();

    context.fail(MethodName.ProviderModelCatalog, "offline");
    await refreshModels();
    await ready();
    await choose();
    expect(labels()).toContain("Models could not be refreshed. Previously loaded choices are kept.");
    expect(labels()).toContain("gpt-5");
    expect(context.count(MethodName.ProviderModelCatalog)).toBe(2);
  });

  it("names a model whose id is a file path by its file name, listed or remembered, with a listed one's path in its tooltip", async () => {
    const path = "/models/Qwen3-4B-Q4_K_M.gguf";
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true),
      new ProviderModel(path, ProviderModel.nameOf(path), "", null, false, null, true)]));
    answering("/models/gone.gguf", null, SampleData.provider.id);
    await prepare();
    await render();
    await ready();
    expect(summary()).toContain("gone not available");

    await choose();
    const listed = Required.of(rowsOf("models").find(t => labelOf(t) === "Qwen3-4B-Q4_K_M"));
    expect(rowsOf("models").map(labelOf)).toContain("gone (not offered right now)");
    await userEvent.hover(listed);
    await Wait.until(() => expect(tooltip()?.textContent?.trim()).toBe(path));
    await userEvent.unhover(listed);
    await close();
  });

  it("drops a model list that answers after the provider changed", async () => {
    const codexModels = new DeferredResponse();
    context.answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).kind === "codex" ? codexModels.promise
      : SampleData.catalog([new ProviderModel("sonnet", "Sonnet", "", [], true, null, true)]))
      .answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()]);
    await prepare();
    await render();

    await click(picker());
    await click(item("Work · Claude Code"));
    codexModels.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)]));

    await choose();
    expect(labels()).toContain("Sonnet");
    expect(labels()).not.toContain("GPT-5");
  });

  it("offers each enabled provider of another kind on the picker's first level, and answers with it in one choice", async () => {
    context.answer(MethodName.ProviderModelCatalog, t => SampleData.catalog(ProviderListModelsParams.fromJson(t).kind === "claude"
      ? [new ProviderModel("sonnet", "Sonnet", "", [], true, null, true)] : [new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)]))
      .answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()]);
    await prepare();
    await render();

    await choose();
    const others = [...document.querySelectorAll<HTMLElement>(".nol-teamrun-other-provider")];
    const offered = others.map(t => labelOf(t));
    await click(Required.of(others[0]));
    await choose();
    const after = [labels(), providerRowLabel(), document.querySelectorAll(".nol-teamrun-other-provider").length];
    await close();

    expect(offered).toEqual(["Work · Claude Code"]);
    expect(after[0]).toContain("Sonnet");
    expect(after.slice(1)).toEqual(["Work · Claude Code", 1]);
  });

  it("leaves a provider of another kind that needs a new sign-in or is disabled off the picker's first level, and offers one whose check hasn't run or couldn't tell", async () => {
    const other = (id: string, label: string, status: AuthStatus, enabled: boolean = true): Provider =>
      new Provider(id, "claude", label, `D:\\profiles\\${id}`, status, null, null, null, null, SampleData.timestamp, enabled);
    context.answer(MethodName.ProviderList, () => [SampleData.provider, providerOf("claude"), other("c2", "Lab", AuthStatus.LoggedOut), other("c3", "Old", AuthStatus.Expired),
      other("c4", "New", AuthStatus.Unknown), other("c5", "Odd", AuthStatus.Error), other("c6", "Off", AuthStatus.LoggedIn, false)].map(t => t.toJson()));
    await prepare();
    await render();

    await choose();
    const offered = [...document.querySelectorAll<HTMLElement>(".nol-teamrun-other-provider")].map(t => labelOf(t));
    await close();

    expect(offered).toEqual(["New · Claude Code", "Odd · Claude Code", "Work · Claude Code"]);
  });

  it("puts the other kinds' providers right under the provider row, uncut inside the menu, in the smallest window at 200% zoom", async () => {
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()]);
    await prepare();
    await render();

    await AccessibilityFixture.zoomedAsync(async () => {
      await choose();
      const menu = Required.of(document.querySelector<HTMLElement>(".cdk-overlay-container nol-menu")).getBoundingClientRect();
      const row = providerRow().getBoundingClientRect();
      const other = Required.of(document.querySelector<HTMLElement>(".nol-teamrun-other-provider"));
      const box = other.getBoundingClientRect();
      const label = Required.of(other.querySelector<HTMLElement>(".nol-menu-item-label"));
      const rowLabel = Required.of(providerRow().querySelector<HTMLElement>(".nol-menu-item-label")).getBoundingClientRect();
      const found = { below: box.top >= row.bottom - 0.5, next: box.top - row.bottom < row.height, inside: box.left >= menu.left - 0.5 && box.right <= menu.right + 0.5,
        onScreen: menu.left >= -0.5 && menu.right <= window.innerWidth + 0.5, uncut: label.scrollWidth <= label.clientWidth + 0.5,
        sameLeft: Math.abs(box.left - row.left) < 0.5, sameLabelStart: Math.abs(label.getBoundingClientRect().left - rowLabel.left) < 0.5, sameHeight: Math.abs(box.height - row.height) < 0.5 };
      await close();

      expect(found).toEqual({ below: true, next: true, inside: true, onScreen: true, uncut: true, sameLeft: true, sameLabelStart: true, sameHeight: true });
    });
  });

  it("reaches a provider of another kind by ArrowDown, switches to it on Enter, and gives focus back to the picker", async () => {
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()]);
    await prepare();
    await render();
    await ready();
    const press = async (name: string): Promise<void> => {
      await userEvent.keyboard(`{${name}}`);
      await fixture.whenStable();
    };
    const focused = (): string | undefined => document.activeElement?.querySelector(".nol-menu-item-label")?.textContent?.trim();

    picker().focus();
    await press("Enter");
    await Wait.until(() => expect(focused()).toBeDefined());
    for (let step = 0; step < 12 && focused() !== "Work · Claude Code"; step++)
      await press("ArrowDown");
    const reached = focused();
    await press("Enter");
    await Wait.until(() => expect(chosen()?.providerId).toBe("claude-1"));

    expect([reached, chosen()?.providerId, document.querySelectorAll("nol-menu").length, document.activeElement === picker()])
      .toEqual(["Work · Claude Code", "claude-1", 0, true]);
  });

  describe("while the teammate goes on with another account", () => {
    const claude = new Provider("a4", "claude", "Tuesday", "D:/tuesday", AuthStatus.LoggedIn, null, null, null, null, "t");
    const arrange = async (entry: TeammateFallback, settings: ChatMemberSettings | null = null,
      only: ProviderModel | null = null): Promise<ChatStoreService> => {
      people.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, "gpt-5", "high", "t", "t", null, null, null, [], true, [entry])];
      people.members = [new ChatMember("c1", "alice", "t", null, false, null, settings)];
      context.answer(MethodName.ProviderKindList, () => [SampleData.codex, SampleData.claude].map(t => ({ ...t.toJson(), reportsLimits: true })))
        .answer(MethodName.ProviderList, () => [SampleData.provider, personal, claude].map(t => t.toJson()))
        .answer(MethodName.PlanUsageList, () => [new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.Weekly, 100, null)],
          "2026-10-22T09:00:00.000Z", null, true).toJson()])
        .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog(ProviderListModelsParams.fromJson(t).kind === "claude"
          ? [new ProviderModel("opus", "Opus", "", ["low", "max"], true, null, true, "max")]
          : !Object.isNull(only) && ProviderListModelsParams.fromJson(t).providerId === "a3" ? [only]
          : [new ProviderModel("gpt-5", "GPT-5", "", ["low", "high"], true, null, true),
            new ProviderModel("gpt-mini", "GPT Mini", "", ["low", "high"], false, null, true)]));
      const store = await prepare();
      await render();
      await ready();
      return store;
    };

    it("shows and changes the model and effort the next reply uses on an account of the same provider", async () => {
      await arrange(new TeammateFallback("a3", "gpt-mini", "low"));
      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT Mini · Low"));

      await choose();
      const checked = items().filter(t => t.getAttribute("aria-checked") === "true").map(t => labelOf(t));
      await click(item("GPT-5"));

      expect(checked).toEqual(["GPT Mini", "Low"]);
      expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: { model: "gpt-5", effort: "high", speed: null } }]);
      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT-5 · High"));
    });

    it("shows, offers and sends by the next account's own models and defaults, not by those of the teammate's own account", async () => {
      await arrange(new TeammateFallback("a3"), null, new ProviderModel("gpt-mini", "GPT Mini", "", ["low", "medium"], true, null, true, "medium"));
      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT Mini · Medium"));

      await choose();
      const [models, efforts] = [".nol-teamrun-composer-models", ".nol-teamrun-composer-efforts"]
        .map(t => [...document.querySelectorAll<HTMLElement>(`${t} button[nol-menu-item]`)].map(u => labelOf(u)));
      await click(item("Low"));

      expect(models?.some(t => t?.includes("GPT-5") === true)).toBe(false);
      expect(efforts?.filter(t => ["Low", "Medium", "High"].includes(String(t)))).toEqual(["Low", "Medium"]);
      expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: { model: null, effort: "low", speed: null } }]);
      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT Mini · Low"));
    });

    it("keeps the entry's effort when the speed is changed though the chat's saved choice asks for the model's default effort", async () => {
      await arrange(new TeammateFallback("a3", "gpt-mini", "low"), new ChatMemberSettings("gpt-5", null, null, null, true),
        new ProviderModel("gpt-mini", "GPT Mini", "", ["low", "high"], true, null, true, "high", {}, [new ProviderSpeed("fast", "Fast")]));
      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT Mini · Low"));

      await choose("Fast");

      expect(chatSettings()).toEqual([{ chatId: "c1", teammateId: "alice", settings: { model: "gpt-mini", effort: "low", speed: "fast" } }]);
    });

    it("shows another provider's model and effort, and offers the teammate's list instead of choices that wouldn't count", async () => {
      await arrange(new TeammateFallback("a4", "opus", "max"), new ChatMemberSettings("gpt-mini", "low"));
      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · Opus · Max"));

      expect(summary()).toContain("Alice · Opus · Max · Claude Code · Tuesday");
      await choose();
      expect(document.querySelector(".nol-teamrun-composer-away")?.textContent?.trim()).toBe(Resources.formatSettingsFromSustain("Claude Code"));
      expect(document.querySelector(".nol-teamrun-composer-columns, .nol-teamrun-make-default, .nol-teamrun-use-own-settings")).toBeNull();
      await click(item(Resources.changeInTeammateLabel));

      await Wait.until(() => expect(document.activeElement?.matches(".nol-teamrun-fallback-model button")).toBe(true));
      expect(document.querySelector<HTMLInputElement>(".nol-teamrun-teammate-name input, input.nol-teamrun-teammate-name")?.value).toBe("Alice");
      expect(chatSettings()).toEqual([]);
    });

    it("names the default model and effort of another provider whose entry sets none", async () => {
      await arrange(new TeammateFallback("a4"));

      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · Opus · Max"));
    });

    it("shows the chat's own choice again once the teammate's own account has usage", async () => {
      await arrange(new TeammateFallback("a4", "opus", "max"), new ChatMemberSettings("gpt-mini", "low"));
      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · Opus · Max"));

      context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.Weekly, 10, null)],
        "2026-10-22T10:00:00.000Z").toJson());

      await Wait.until(() => expect(buttonLabel()).toBe("@Alice · GPT Mini · Low"));
    });
  });

  it("offers a teammate the providers of other kinds too", async () => {
    new TeammateFixture(context);
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()]);
    await prepare();
    await render();
    await ready();

    await choose();
    const others = [...document.querySelectorAll<HTMLButtonElement>(".nol-teamrun-other-provider")].map(t => [labelOf(t), t.getAttribute("aria-disabled")]);
    await close();

    expect(others).toEqual([["Work · Claude Code", null]]);
  });

  it("turns the model off with a reason for a provider that lists no models, and offers no effort levels of its own", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true);
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("copilot").toJson()])
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), copilot.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog(ProviderListModelsParams.fromJson(t).kind === "copilot" ? []
        : [new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)], true));
    answering(null, null, "copilot-1");
    await prepare();
    await render();

    await choose();
    expect(item(Resources.formatModelsNotListed("GitHub Copilot")).getAttribute("aria-disabled")).toBe("true");
    expect(labels()).toContain(Resources.formatProviderDefault("GitHub Copilot", null));
    await close();
    await choose();
    expect(document.querySelector(".nol-teamrun-composer-efforts")).toBeNull();
    await close();

    await choose("Work · Codex");
    await choose();
    expect(labels()).not.toContain(Resources.formatModelsNotListed("Codex"));
    await close();
    await choose();
    expect(document.querySelector(".nol-teamrun-composer-efforts")).toBeNull();
  });

  it("says Copilot's model list came back empty first under the Model label, with Refresh models on the label's line, and lists again on Refresh", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true, false, "Auto");
    let calls = 0;
    context.answer(MethodName.ProviderList, () => [providerOf("copilot").toJson()])
      .answer(MethodName.ProviderKindList, () => [copilot.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => ++calls === 1 ? SampleData.catalog([], true, true)
        : SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)]));
    answering(null, null, "copilot-1");
    await prepare();
    await render();

    const empty = `${Resources.formatModelsCameBackEmpty("GitHub Copilot")} ${Resources.formatCopilotPlanChange("D:\\profiles\\copilot")}`;
    await choose();
    const menu = Required.of(document.querySelector(".nol-teamrun-composer-models"));
    const reason = item(empty).getBoundingClientRect();
    const label = Required.of(menu.querySelector(".nol-menu-label")).getBoundingClientRect();
    const action = refresh().getBoundingClientRect();
    expect(empty).toContain("copilot login in a terminal with COPILOT_HOME set to D:\\profiles\\copilot, then");
    expect(item(empty).getAttribute("aria-disabled")).toBe("true");
    expect([refreshes(), labels().includes(Resources.refreshModelsLabel)]).toEqual([1, false]);
    expect([Required.of(Required.of(menu.querySelector(".nol-menu-label")).textContent).trim(), menu.querySelector("button[nol-menu-item]")])
      .toEqual([Resources.modelLabel, item(empty)]);
    expect(action.top + action.height / 2).toBeGreaterThan(label.top);
    expect(action.top + action.height / 2).toBeLessThan(Math.min(label.bottom, reason.top));
    expect(action.left).toBeGreaterThan(label.left);
    expect(labels()).not.toContain(Resources.modelCatalogUnavailable);
    await click(refresh());
    await close();

    await choose();
    expect(calls).toBe(2);
    expect(labels()).toContain("GPT-5");
    expect(labels()).not.toContain(empty);
    expect(refreshes()).toBe(1);
  });

  it("says Antigravity's models aren't listed yet before the provider's first reply, with Refresh, and lists them on Refresh", async () => {
    const antigravity = new ProviderKind("antigravity", "Antigravity", true, true);
    let calls = 0;
    context.answer(MethodName.ProviderList, () => [providerOf("antigravity", "g1").toJson()])
      .answer(MethodName.ProviderKindList, () => [antigravity.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => ++calls === 1 ? SampleData.catalog([], true, false, null, true)
        : SampleData.catalog([new ProviderModel("gemini-pro", "Gemini Pro", "", [], true, null, true)]));
    answering(null, null, "g1");
    await prepare();
    await render();

    await choose();
    expect(item(Resources.formatModelsAwaitFirstReply("Antigravity")).getAttribute("aria-disabled")).toBe("true");
    expect(refreshes()).toBe(1);
    expect(labels()).not.toContain(Resources.formatModelsNotListed("Antigravity"));
    await click(refresh());
    await close();

    await choose();
    expect(calls).toBe(2);
    expect(labels()).toContain("Gemini Pro");
    expect(labels()).not.toContain(Resources.formatModelsAwaitFirstReply("Antigravity"));
  });

  it("lists Antigravity's models without Refresh once a reply on its provider ends, and not after a reply on another provider or provider", async () => {
    const antigravity = new ProviderKind("antigravity", "Antigravity", true, true);
    let calls = 0;
    context.answer(MethodName.ProviderList, () => [providerOf("antigravity", "g1").toJson()])
      .answer(MethodName.ProviderKindList, () => [antigravity.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => ++calls === 1 ? SampleData.catalog([], true, false, null, true)
        : SampleData.catalog([new ProviderModel("gemini-pro", "Gemini Pro", "", [], true, null, true)]));
    answering(null, null, "g1");
    await prepare();
    await render();
    const end = (id: string, provenance: Provenance): void => {
      const reply = new Message(id, "c1", 3, MessageAuthor.Provider, "m1", MessageStatus.Running, [], provenance, SampleData.timestamp, SampleData.timestamp, null);
      context.emit(EventName.MessageCreated, reply.toJson());
      context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());
    };
    const on = (kind: string, providerId: string | null): Provenance => new Provenance(providerId, new RequestedSettings(kind, null, null),
      new ObservedSettings(kind, null, null, "1.3.0"), "s1", false);
    await choose();
    expect(labels()).toContain(Resources.formatModelsAwaitFirstReply("Antigravity"));
    await close();

    end("m3", on("codex", "a1"));
    end("m4", on("antigravity", "g2"));
    await fixture.whenStable();
    expect(calls).toBe(1);
    end("m5", on("antigravity", "g1"));
    await Wait.until(() => expect(calls).toBe(2));

    await choose();
    expect(labels()).toContain("Gemini Pro");
    expect(labels()).not.toContain(Resources.formatModelsAwaitFirstReply("Antigravity"));
    expect(refreshes()).toBe(1);
  });

  it("names a teammate's model on the picker's button as the provider's catalog does once the composer loads that catalog again, not by its id", async () => {
    let calls = 0;
    new TeammateFixture(context);
    context.answer(MethodName.ProviderModelCatalog, () => ++calls === 1 ? SampleData.catalog([])
      : SampleData.catalog([new ProviderModel("gpt-5", "GPT-5 Astra", "", ["high"], true, null, true)]));
    await prepare();
    await render();

    await Wait.until(() => expect(buttonLabel()?.startsWith(["@Alice", "gpt-5"].join(Resources.titleSeparator))).toBe(true));
    await refreshModels();
    await Wait.until(() => expect(calls).toBe(2));
    await ready();

    expect(buttonLabel()?.startsWith(["@Alice", "GPT-5 Astra"].join(Resources.titleSeparator))).toBe(true);
  });

  it("says Copilot Free includes only Auto, right above Auto, and drops the note when Refresh lists models", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true, false, "Auto");
    let calls = 0;
    context.answer(MethodName.ProviderList, () => [providerOf("copilot").toJson()])
      .answer(MethodName.ProviderKindList, () => [copilot.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => ++calls === 1 ? SampleData.catalog([], true, false, "Copilot Free")
        : SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)]));
    answering(null, null, "copilot-1");
    await prepare();
    await render();

    const free = `${Resources.formatPlanIncludesOnly("Copilot Free", "Auto")} ${Resources.formatCopilotPlanChange("D:\\profiles\\copilot")}`;
    await choose();
    const note = item(free);
    const auto = item(Resources.formatProviderDefault("GitHub Copilot", "Auto"));
    expect(free).toContain("copilot login in a terminal with COPILOT_HOME set to D:\\profiles\\copilot, then");
    expect(note.getAttribute("aria-disabled")).toBe("true");
    expect(auto.getAttribute("aria-disabled")).not.toBe("true");
    expect(labels().indexOf(Resources.formatProviderDefault("GitHub Copilot", "Auto"))).toBe(labels().indexOf(free) + 1);
    expect(Math.abs(auto.getBoundingClientRect().top - note.getBoundingClientRect().bottom)).toBeLessThan(0.5);
    expect(Math.abs(auto.getBoundingClientRect().left - note.getBoundingClientRect().left)).toBeLessThan(0.5);
    expect(labels()).not.toContain(Resources.formatModelsNotListed("GitHub Copilot"));
    expect(labels()).not.toContain(Resources.formatModelsCameBackEmpty("GitHub Copilot"));
    expect(refreshes()).toBe(1);
    await click(refresh());
    await close();

    await choose();
    expect(calls).toBe(2);
    expect(labels()).toContain("GPT-5");
    expect(labels()).not.toContain(free);
  });

  it("names a Copilot provider's own folder in its plan-change hint, so the sign-in it asks for renews that provider's", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true, false, "Auto");
    const work = new Provider("c1", "copilot", "Work", "D:/copilot-work", AuthStatus.LoggedIn, null, null, null, null, "t");
    context.answer(MethodName.ProviderList, () => [work.toJson()])
      .answer(MethodName.ProviderKindList, () => [copilot.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([], true, false, "Copilot Free"));
    answering(null, null, work.id);
    await prepare();
    await render();

    const free = `${Resources.formatPlanIncludesOnly("Copilot Free", "Auto")} ${Resources.formatCopilotPlanChange(work.profileDir)}`;
    await choose();
    expect(item(free).getAttribute("aria-disabled")).toBe("true");
    expect(free).toContain("copilot login in a terminal with COPILOT_HOME set to D:/copilot-work, then");
  });

  it("names a set model the plan doesn't offer as Auto with that model not available, a listed one by its name, and with no list the set model", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true, false, "Auto");
    const work = new Provider("c1", "copilot", "Work", "D:/copilot-work", AuthStatus.LoggedIn, null, null, null, null, "t");
    const home = new Provider("c2", "copilot", "Home", "D:/copilot-home", AuthStatus.LoggedIn, null, null, null, null, "t");
    const other = new Provider("c3", "copilot", "Other", "D:/copilot-other", AuthStatus.LoggedIn, null, null, null, null, "t");
    context.answer(MethodName.ProviderList, () => [work.toJson(), home.toJson(), other.toJson()])
      .answer(MethodName.ProviderKindList, () => [copilot.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => {
        const providerId = ProviderListModelsParams.fromJson(t).providerId;
        return providerId === work.id ? SampleData.catalog([], true, false, "Copilot Free")
          : SampleData.catalog(providerId === home.id ? [new ProviderModel("kimi-k3", "Kimi K3", "", [], false, null, true)] : []);
      });
    people.teammates = [work, home, other].map(t => new Teammate(t.id, t.label, null, t.id, Harness.Provider, "kimi-k3", "max", "t", "t"));
    people.members = [work, home, other].map(t => new ChatMember("c1", t.id, "t", null, false));
    await prepare();
    await answerBy(work.id);
    await render();
    await ready();

    expect(summary()).toContain("Auto, kimi-k3 not available · Max");
    await answerBy(home.id);
    await fixture.whenStable();
    await ready();
    expect(summary()).toContain("Kimi K3 · Max");
    await answerBy(other.id);
    await fixture.whenStable();
    await ready();
    expect(summary()).toContain("kimi-k3 · Max");
    expect(summary()).not.toContain("not available");
  });

  it("names the default model row after its provider and the model the provider names, and the settings after that model", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true, false, "Auto");
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("copilot").toJson()])
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), copilot.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog(ProviderListModelsParams.fromJson(t).kind === "copilot" ? []
        : [new ProviderModel("gpt-5", "GPT-5", "", [], false, null, true)], true));
    answering(null, "max", "copilot-1");
    await prepare();
    await render();
    await ready();

    expect(summary()).toContain("Auto · Max");
    await choose();
    expect(labels()).toContain(Resources.formatProviderDefault("GitHub Copilot", "Auto"));
    expect(labels()).not.toContain(Resources.providerDefaultModel);
    await close();

    await choose("Work · Codex");
    await ready();
    expect(summary()).not.toContain("Auto");
    await choose();
    expect(labels()).toContain(Resources.formatProviderDefault("Codex", null));
    expect(labels()).not.toContain(Resources.formatProviderDefault("GitHub Copilot", "Auto"));
  });

  it("drops an effort level the provider lacks when it moves to another provider of a provider that lists no models", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true);
    const work = new Provider("c1", "copilot", "Work", "D:/copilot-work", AuthStatus.LoggedIn, null, null, null, null, "t");
    const home = new Provider("c2", "copilot", "Home", "D:/copilot-home", AuthStatus.LoggedIn, null, null, null, null, "t");
    context.answer(MethodName.ProviderList, () => [work.toJson(), home.toJson()])
      .answer(MethodName.ProviderKindList, () => [copilot.toJson()])
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([]));
    answering(null, "ultra", "c1");
    await prepare();
    await render();
    await ready();
    expect(summary()).toContain("Ultra");

    await chooseProvider("Home · This computer");
    await ready();

    expect(summary()).toContain("Home · This computer");
    expect(summary()).not.toContain("Ultra");
  });

  it("completes and resolves mentions next to emoji and combining characters", async () => {
    const data = new TeammateFixture(context);
    data.teammates.push(new Teammate("zoe", "Zoë", null, "a1", Harness.Provider, null, null, "t", "t"));
    context.answer(MethodName.MessageSend, answered);
    await prepare();
    await render();

    await type("hi 👋 @zoe\u0308");
    await Wait.until(() => expect(names()).toEqual(["Zoë"]));
    await key("Enter");
    expect(box().value).toBe("hi 👋 @Zoë ");
    await type("👋@Al");
    await fixture.whenStable();
    expect(names()).toEqual([]);

    await type("👋@Alice, @Zoe\u0308🎉 and @Bob\u200d please");
    await send();

    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]?.mentionedTeammateIds).toEqual(["alice", "zoe", "bob"]);
  });

  it("offers a new tab, Copy Image and Download in an attached image's context menu, puts the image's bytes on the clipboard, and says so when it can't", async () => {
    await prepare();
    await render();
    const writer = clipboard();
    await pick([imageFile("shot.png"), new File(["a"], "notes.txt")]);
    await Wait.changed(() => expect(previews()).toHaveLength(1));

    expect([frames().length, Required.of(frames()[0]).tabIndex, Required.of(frames()[0]).getAttribute("aria-label")]).toEqual([1, 0, "shot.png"]);
    await openImageMenu(Required.of(frames()[0]));
    expect(labels()).toEqual(["Open in a new tab", "Copy Image", "Download Image"]);
    let written = nextWrite();
    await click(item("Copy Image"));
    await Wait.settled(written, "the copy's write to the clipboard");
    expect(writer.images).toHaveLength(1);
    expect([...Required.of(writer.images[0])]).toEqual([...Uint8Array.from(atob(pixels()), t => t.charCodeAt(0))]);
    expect(alert()).toBeUndefined();

    written = nextWrite(() => Promise.resolve(false));
    await openImageMenu(Required.of(frames()[0]));
    await click(item("Copy Image"));
    await Wait.settled(written, "the copy's write to the clipboard");
    await Wait.until(() => expect(alert()).toBe(Resources.imageCopyFailed));
    expect(writer.images).toHaveLength(2);
  });

  it("offers an attached image's open and Download, but no Copy Image, while the window can't copy images", async () => {
    TestBed.configureTestingModule({ providers: [{ provide: ClipboardWriter, useValue: null }] });
    await prepare();
    await render();
    await pick([imageFile("shot.png")]);
    await Wait.changed(() => expect(previews()).toHaveLength(1));

    expect(Required.of(frames()[0]).tabIndex).toBe(0);
    await openImageMenu(Required.of(frames()[0]));
    expect(labels()).toEqual(["Open in a new tab", "Download Image"]);
  });

  it("opens an attached image in the viewer's popup on a click, stepping through the attached images, and returns to it when the popup closes", async () => {
    await prepare();
    await render();
    await pick([imageFile("first.png"), new File(["a"], "notes.txt"), imageFile("second.png", 4)]);
    await Wait.changed(() => expect(previews()).toHaveLength(2));
    const viewer = (): HTMLElement | null => document.querySelector<HTMLElement>("nol-teamrun-image-viewer");
    const shownName = (): string | undefined => viewer()?.querySelector(".nol-teamrun-image-viewer-name")?.textContent?.trim();

    await click(Required.of(frames()[0]));
    await Wait.until(() => expect(shownName()).toBe("first.png"));
    expect(context.openedDocuments).toEqual([]);
    await click(Required.of(Required.of(viewer()).querySelector<HTMLButtonElement>(".nol-teamrun-image-next")));
    await Wait.until(() => expect(shownName()).toBe("second.png"));
    expect(Required.of(Required.of(viewer()).querySelector<HTMLButtonElement>(".nol-teamrun-image-next")).disabled).toBe(true);

    await click(Required.of(Required.of(viewer()).querySelector<HTMLButtonElement>(".nol-teamrun-image-close")));
    await Wait.until(() => expect(viewer()).toBeNull());
    expect(document.activeElement).toBe(frames()[0]);
  });

  it("opens an attached image in a tab on a click when the setting says so, and offers the popup in its menu instead", async () => {
    context.changeSetting(Resources.imageOpenModeSetting, ImageOpenMode.Tab);
    await prepare();
    await render();
    await pick([imageFile("shot.png")]);
    await Wait.changed(() => expect(previews()).toHaveLength(1));
    const viewer = (): HTMLElement | null => document.querySelector<HTMLElement>("nol-teamrun-image-viewer");

    await click(Required.of(frames()[0]));
    expect(context.openedDocuments.map(t => [t.name, t.title])).toEqual([[Resources.imageDocumentName, "shot.png"]]);
    expect(viewer()).toBeNull();

    await openImageMenu(Required.of(frames()[0]));
    expect(labels()).toEqual(["Open modal", "Copy Image", "Download Image"]);
    await click(item("Open modal"));
    await Wait.until(() => expect(viewer()?.querySelector(".nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("shot.png"));
    await click(Required.of(Required.of(viewer()).querySelector<HTMLButtonElement>(".nol-teamrun-image-close")));
    await Wait.until(() => expect(viewer()).toBeNull());
    expect([context.openedDocuments.length, document.activeElement]).toEqual([1, frames()[0]]);
  });

  it("hides the image's tooltip when its menu opens the popup, so the first Escape closes the popup", async () => {
    context.changeSetting(Resources.imageOpenModeSetting, ImageOpenMode.Tab);
    await prepare();
    await render();
    await pick([imageFile("shot.png")]);
    await Wait.changed(() => expect(previews()).toHaveLength(1));
    const viewer = (): HTMLElement | null => document.querySelector<HTMLElement>("nol-teamrun-image-viewer");

    const frame = Required.of(frames()[0]);
    try {
      await userEvent.hover(frame);
      await Wait.until(() => expect(document.querySelector("nol-tooltip")?.textContent?.trim()).toBe("shot.png"));
      await openImageMenu(frame);
      await click(item("Open modal"));
      await Wait.until(() => expect(viewer()?.querySelector(".nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("shot.png"));
      expect(document.querySelector("nol-tooltip")).toBeNull();
      Required.of(document.activeElement).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await Wait.until(() => expect(viewer()).toBeNull());
      expect(document.activeElement).toBe(frame);
    }
    finally {
      await userEvent.unhover(frame);
    }
  });

  it("opens each attached image in its own tab from its menu, even beside another image of the same name", async () => {
    await prepare();
    await render();
    await pick([imageFile("shot.png"), imageFile("shot.png", 4)]);
    await Wait.changed(() => expect(previews()).toHaveLength(2));
    const viewer = ImageViewerService.of(context);

    for (const frame of frames()) {
      await openImageMenu(frame);
      await click(item("Open in a new tab"));
    }

    const opened = context.openedDocuments.map(t => viewer.find(t.instance));
    expect(opened.map(t => [t?.name, t?.conversationId, t?.data])).toEqual([["shot.png", "c1", pixels()], ["shot.png", "c1", pixels(4)]]);
    expect(new Set(opened.map(t => t?.key)).size).toBe(2);
    expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull();
  });

  it("downloads an attached image from its menu, and clears a failed copy or download only when the same action next succeeds", async () => {
    await prepare();
    await render();
    const writer = clipboard();
    await pick([imageFile("shot.png")]);
    await Wait.changed(() => expect(previews()).toHaveLength(1));
    const run = async (label: string): Promise<void> => {
      await openImageMenu(Required.of(frames()[0]));
      await click(item(label));
    };

    await run("Download Image");
    await Wait.until(() => expect(context.savedFiles.map(t => t.name)).toEqual(["shot.png"]));
    expect(alert()).toBeUndefined();

    context.saveOutcome = FileSaveOutcome.Failed;
    await run("Download Image");
    await Wait.until(() => expect(alert()).toBe(Resources.imageSaveFailed));
    let written = nextWrite();
    await run("Copy Image");
    await Wait.settled(written, "the copy's write to the clipboard");
    expect(writer.images).toHaveLength(1);
    expect(alert()).toBe(Resources.imageSaveFailed);

    written = nextWrite(() => Promise.resolve(false));
    await run("Copy Image");
    await Wait.settled(written, "the copy's write to the clipboard");
    await Wait.until(() => expect(alert()).toBe(Resources.imageCopyFailed));
    context.saveOutcome = FileSaveOutcome.Saved;
    await run("Download Image");
    await Wait.until(() => expect(context.savedFiles).toHaveLength(3));
    expect(alert()).toBe(Resources.imageCopyFailed);

    written = nextWrite();
    await run("Copy Image");
    await Wait.settled(written, "the copy's write to the clipboard");
    await Wait.until(() => expect(alert()).toBeUndefined());
  });

  it("holds an attached image's Copy Image while a copy runs, and copies once", async () => {
    await prepare();
    await render();
    const writer = clipboard();
    const answers: ((value: boolean) => void)[] = [];
    const written = nextWrite(() => new Promise<boolean>(resolve => answers.push(resolve)));
    await pick([imageFile("first.png"), imageFile("second.png")]);
    await Wait.changed(() => expect(previews()).toHaveLength(2));

    await openImageMenu(Required.of(frames()[0]));
    await click(item("Copy Image"));
    await Wait.settled(written, "the copy's write to the clipboard");
    expect(answers).toHaveLength(1);
    await openImageMenu(Required.of(frames()[1]));
    expect(item("Copy Image").getAttribute("aria-disabled") === "true").toBe(true);
    await click(item("Copy Image"));
    expect([writer.images.length, alert()]).toEqual([1, undefined]);

    Required.of(answers[0])(true);
    await Wait.until(() => expect(ImageViewerService.of(context).copying()).toBe(false));
    await openImageMenu(Required.of(frames()[1]));
    expect(item("Copy Image").getAttribute("aria-disabled") === "true").toBe(false);
  });

  describe("the unsent message", () => {
    const drafted = (conversationId: string, text: string, attachments: readonly MessageAttachment[] = [], missing: readonly string[] = [],
      revision: number = 2): JsonValue => SampleData.draftState(new Draft(conversationId, text, attachments, missing, revision, SampleData.timestamp));
    const saves = (): DraftSaveParams[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftSave))
      .map(t => DraftSaveParams.fromJson(t.parameters));
    const notes = new MessageAttachment("notes.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/notes.txt");
    const saveStep = (): (() => Promise<void>) => Required.of([...context.saves].at(-1));
    const picture = new MessageAttachment("picture.png", "image/png", 5, "D:/data/attachments/drafts/c1/picture.png");
    const photo = new MessageAttachment("photo.png", "image/png", 5, "D:/data/attachments/drafts/c1/photo.png");
    const shareBack = (attachment: MessageAttachment, data: string = pixels()): JsonValue => context.share(Resources.formatDataUrl(attachment.mediaType, data));
    const reads = (): AttachmentReadParams[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.AttachmentShare))
      .map(t => AttachmentReadParams.fromJson(t.parameters));
    const released = (dispose: MockInstance<() => void>): (string | null)[][] =>
      dispose.mock.contexts.map(t => attachmentOf(t)).map(t => [t.name, t.previewUrl()]);

    beforeEach(() => context.answer(MethodName.MessageSend, answered));

    it("saves what is typed, the latest text once, with the files beside it", async () => {
      await prepare();
      await render();
      await pick([new File(["a"], "notes.txt", { type: "text/plain" })]);

      await type("hel");
      await type("hello");
      await saveStep()();

      expect(saves().map(t => t.text)).toEqual(["hello"]);
      expect(saves()[0]?.chatId).toBe("c1");
      expect(saves()[0]?.attachments.map(t => t.name)).toEqual(["notes.txt"]);
    });

    it("drops the unsent message of its chat once another window deletes it, so the save as its forgotten tab closes writes nothing", async () => {
      await prepare();
      await render();
      context.emit(EventName.ChatDeleted, new ChatIdParams("c3").toJson());
      await type("hello");
      context.emit(EventName.ChatDeleted, new ChatIdParams("c2").toJson());
      await saveStep()();

      await type("hello again");
      context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
      await saveStep()();

      expect(saves().map(t => t.text)).toEqual(["hello"]);
      expect(context.noticeText()).toBeNull();
      expect(context.forgottenDocuments.map(t => t.instance)).toEqual(["c3", "c2", "c1"]);
    });

    it("ends a save under way when its chat is deleted with no error, and doesn't save it again", async () => {
      const held = new DeferredResponse();
      context.answer(MethodName.DraftSave, () => held.promise.then(() => {
        throw new RefusedError("Conversation c1 was not found.", ErrorCode.NotFound, "c1");
      }));
      await prepare();
      await render();
      await type("hello");
      const saving = saveStep()();
      await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));

      context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
      held.resolve(null);
      await saving;
      await saveStep()();

      expect(context.count(MethodName.DraftSave)).toBe(1);
      expect(context.noticeText()).toBeNull();
    });

    it("brings back a conversation's unsent text and files when it opens, and sends the files by their stored paths", async () => {
      context.answer(MethodName.DraftRead, () => drafted("c1", "where were we", [notes]));
      await prepare();
      await render();

      expect(box().value).toBe("where were we");
      expect([...rows()].map(t => t.textContent)).toEqual([expect.stringContaining("notes.txt")]);
      await send();

      expect(AttachmentInput.fromJson(Required.of(context.parametersOf(MethodName.AttachmentPrepare))).path).toBe(notes.path);
      expect(sent()[0]?.text).toBe("where were we");
      await Wait.until(() => expect(context.parametersOf(MethodName.DraftDiscard)).toMatchObject({ chatId: "c1", revision: 2 }));
      expect(box().value).toBe("");
    });

    it("reads its chat's unsent message again when another window saved a newer one, says nothing, and saves what was typed here below that one", async () => {
      const more = new MessageAttachment("more.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/more.txt");
      context.answer(MethodName.DraftRead, () => drafted("c1", "where were we", [notes]));
      await prepare();
      await render();
      context.answer(MethodName.DraftRead, () => drafted("c1", "where we are now", [notes, more], [], 4)).answer(MethodName.DraftSave, t => {
        const params = DraftSaveParams.fromJson(t);
        if (params.revision !== 4)
          throw new RefusedError("The draft changed.", ErrorCode.Conflict, "c1");
        return SampleData.savedDraft(params, 5).toJson();
      });

      await type("where were we?");
      await saveStep()();
      await Wait.until(() => expect(box().value).toBe("where we are now\n\nwhere were we?"));

      expect([...rows()].map(t => t.textContent)).toEqual([expect.stringContaining("notes.txt"), expect.stringContaining("more.txt")]);
      expect(context.shownNotices()).toEqual([]);
      expect(saves().map(t => [t.text, t.revision])).toEqual([["where were we?", 2], ["where we are now\n\nwhere were we?", 4]]);
    });

    describe("sent while it saves", () => {
      const prepares = (): (boolean | string | null)[][] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.AttachmentPrepare))
        .map(t => AttachmentInput.fromJson(t.parameters)).map(t => [!Object.isNull(t.grant), t.path]);

      it("waits for the save under way and sends a new file once, by the path that save stored", async () => {
        const held = new DeferredResponse();
        context.answer(MethodName.DraftSave, t => held.promise.then(() => SampleData.savedDraft(DraftSaveParams.fromJson(t), 3).toJson()));
        await prepare();
        await render();
        await pick([new File(["a"], "notes.txt", { type: "text/plain" })]);
        await type("hello");
        const saving = saveStep()();
        await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));

        await send();
        expect(sent()).toEqual([]);
        held.resolve(null);
        await saving;
        await Wait.until(() => expect(sent()).toHaveLength(1));

        expect(prepares()).toEqual([[true, null], [false, "D:/data/attachments/drafts/c1/notes.txt"]]);
        expect(sent()[0]?.attachments.map(t => t.name)).toEqual(["notes.txt"]);
      });

      it("sends its own text but discards no draft when the save it waits for is refused as stale, so the other window's newer draft stays", async () => {
        const held = new DeferredResponse();
        context.answer(MethodName.DraftRead, () => drafted("c1", "where were we", [], [], 3));
        await prepare();
        await render();
        context.refuse(MethodName.DraftSave, ErrorCode.Conflict, "The draft changed.", "c1")
          .answer(MethodName.DraftRead, () => drafted("c1", "where we are now", [], [], 4))
          .answer(MethodName.MessageSend, () => held.promise.then(() => answered()));
        await pick([new File(["a"], "notes.txt", { type: "text/plain" })]);
        await type("mine");

        await send();
        await Wait.until(() => expect(sent()).toHaveLength(1));
        const during = box().value;
        held.resolve(null);
        await Wait.until(() => expect(box().value).toBe("where we are now"));
        await saveStep()();

        expect([during, sent()[0]?.text]).toEqual(["mine", "mine"]);
        expect(context.count(MethodName.DraftDiscard)).toBe(0);
      });

      it("still sends a new file from its data when the save it waits for fails, and says the save failed", async () => {
        context.fail(MethodName.DraftSave, "disk full");
        await prepare();
        await render();
        await pick([new File(["a"], "notes.txt", { type: "text/plain" })]);
        await type("hello");

        await send();
        await Wait.until(() => expect(sent()).toHaveLength(1));

        expect(prepares()).toEqual([[true, null], [true, null]]);
        expect(sent()[0]?.attachments.map(t => t.name)).toEqual(["notes.txt"]);
        expect(context.noticeText()).toBe(Resources.formatDraftNotSaved("disk full"));
      });
    });

    it("saves a chosen teammate as a mention by its id, and shows it as one again when the chat opens anew", async () => {
      new TeammateFixture(context);
      await prepare();
      await render();
      await type("Ask @Ali");
      await Wait.until(() => expect(names()).toContain("Alice"));
      await key("Enter");
      await saveStep()();
      const saved = MentionValue.parse(Required.of(saves()[0]).text);
      fixture.destroy();
      context.answer(MethodName.DraftRead, () => drafted("c1", Required.of(saves()[0]).text));
      await render();

      expect([saved.text.trimEnd(), saved.chips.map(t => [t.id, t.text])]).toEqual(["Ask @Alice", [["alice", "@Alice"]]]);
      await Wait.until(() => expect(box().value).toBe(saved.text));
      expect([...document.querySelectorAll(".nol-mention-chip")].map(t => t.textContent?.trim())).toEqual(["@Alice"]);
    });

    describe("after a rewind", () => {
      const file = new MessageAttachment("notes.txt", "text/plain", 1, "D:/data/attachments/c1/notes.txt");
      const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
        [SampleData.detail(0, DetailKind.Text, "first"), SampleData.detail(1, DetailKind.Text, "second")], null, SampleData.timestamp, null, SampleData.timestamp, [file]);
      const rewound = "first\n\nsecond";
      const title = (): string | null | undefined => document.querySelector(".nol-dialog-title")?.textContent;

      beforeEach(() => {
        context
          .answer(MethodName.MessagePage, () => SampleData.page([asked, SampleData.withStatus(SampleData.reply, MessageStatus.Completed)], false, false).toJson());
        context.answer(MethodName.ChatRewind, () => new ChatRewindResult(SampleData.conversation, ["m1", "m2"], null).toJson());
      });

      it("puts the rewound message's text and files in an empty composer, focused, and keeps them as the unsent message", async () => {
        const store = await prepare();
        await render();

        await store.rewind(asked, false);
        store.offerRewoundDraft(asked);
        await fixture.whenStable();

        expect(box().value).toBe(rewound);
        expect([...rows()].map(t => t.textContent)).toEqual([expect.stringContaining("notes.txt")]);
        expect(document.activeElement).toBe(box());
        expect(store.rewoundDraft()).toBeNull();
        expect(title()).toBeUndefined();
        await saveStep()();

        expect(saves().map(t => [t.chatId, t.text, t.attachments.map(u => u.path)])).toEqual([["c1", rewound, [file.path]]]);
      });

      it("puts a rewound mention back as the plain text the composer sent it as", async () => {
        new TeammateFixture(context);
        const mentioned = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
          [SampleData.detail(0, DetailKind.Text, "Ask @Alice")], null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [new TeammateMention("alice", "Alice")]);
        context
          .answer(MethodName.MessagePage, () => SampleData.page([mentioned, SampleData.withStatus(SampleData.reply, MessageStatus.Completed)], false, false).toJson());
        const store = await prepare();
        await render();

        await store.rewind(mentioned, false);
        store.offerRewoundDraft(mentioned);
        await fixture.whenStable();

        expect([box().value, document.querySelectorAll(".nol-mention-chip").length]).toEqual(["Ask @Alice", 0]);
        await saveStep()();
        expect(saves().map(t => t.text)).toEqual(["Ask @Alice"]);
      });

      it.each([new ConfirmCase("Cancel", ".nol-teamrun-cancel", "mine"), new ConfirmCase("Replace", ".nol-teamrun-confirm", rewound)])("asks before it puts the rewound message over a typed one, and $answer leaves $kept", async ({ button, kept }) => {
        const store = await prepare();
        await render();
        await type("mine");

        await store.rewind(asked, false);
        store.offerRewoundDraft(asked);
        await fixture.whenStable();

        expect(title()).toBe(Resources.replaceDraftTitle);
        expect(document.querySelector(".nol-teamrun-confirm")?.textContent?.trim()).toBe(Resources.replaceDraftLabel);
        expect(document.querySelector(".nol-teamrun-confirm")?.classList).toContain("nol-button-danger");
        expect(box().value).toBe("mine");
        expect(store.rewoundDraft()).toBeNull();

        document.querySelector<HTMLButtonElement>(button)?.click();
        await fixture.whenStable();

        expect(title()).toBeUndefined();
        expect(box().value).toBe(kept);
      });

      it("asks before it puts the rewound message over a file alone, and Replace lets that file go", async () => {
        const store = await prepare();
        await render();
        await pick([new File(["a"], "mine.txt", { type: "text/plain" })]);
        const dispose = vi.spyOn(ComposerAttachment.prototype, "dispose");

        await store.rewind(asked, false);
        store.offerRewoundDraft(asked);
        await fixture.whenStable();

        expect(title()).toBe(Resources.replaceDraftTitle);
        document.querySelector<HTMLButtonElement>(".nol-teamrun-confirm")?.click();
        await fixture.whenStable();

        expect(released(dispose)).toEqual([["mine.txt", null]]);
        expect([...rows()].map(t => t.textContent)).toEqual([expect.stringContaining("notes.txt")]);
      });

      it("shows a rewound image's thumbnail, read from the unsent message it saves first", async () => {
        const shot = new MessageAttachment("shot.png", "image/png", 5, "D:/data/attachments/c1/shot.png");
        const pictured = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
          [SampleData.detail(0, DetailKind.Text, "look")], null, SampleData.timestamp, null, SampleData.timestamp, [shot]);
        context.answer(MethodName.AttachmentShare, t => {
          if (!AttachmentReadParams.fromJson(t).path.startsWith("D:/data/attachments/drafts/"))
            throw new Error("The attachment is not found.");
          return shareBack(shot);
        });
        const store = await prepare();
        await render();

        await store.rewind(pictured, false);
        store.offerRewoundDraft(pictured);

        await Wait.until(() => expect(previews()[0]?.getAttribute("src")).toBe(`data:image/png;base64,${pixels()}`));
        expect(reads()).toEqual([new AttachmentReadParams("c1", "D:/data/attachments/drafts/c1/shot.png")]);
      });

      it("holds the rewound message while a send prepares its files, and puts it in the composer that send empties", async () => {
        const preparation = new DeferredResponse();
        context.answer(MethodName.AttachmentPrepare, () => preparation.promise);
        const store = await prepare();
        await render();
        await type("mine");
        await pick([new File(["a"], "mine.txt", { type: "text/plain" })]);
        await send();
        await Wait.until(() => expect(context.count(MethodName.AttachmentPrepare)).toBe(1));

        await store.rewind(asked, false);
        store.offerRewoundDraft(asked);
        await fixture.whenStable();

        expect(title()).toBeUndefined();
        expect(box().value).toBe("mine");
        preparation.resolve(new MessageAttachment("mine.txt", "text/plain", 1, "D:/data/attachments/prepared/mine.txt").toJson());
        await Wait.until(() => expect(box().value).toBe(rewound));
        expect(title()).toBeUndefined();
        expect([...rows()].map(t => t.textContent)).toEqual([expect.stringContaining("notes.txt")]);
      });

      it("takes a rewind confirmed with the keyboard once its dialog has closed, into an empty box with the focus, or asks to replace a draft only then, the focus back in the box either way", async () => {
        const store = await prepare();
        await render();
        const dialogs = (): number => document.querySelectorAll("nol-dialog").length;
        const rewindByKeyboard = async (): Promise<void> => {
          const opener = document.body.appendChild(document.createElement("button"));
          opener.focus();
          const dialog = TestBed.inject(DialogService).open(RewindDialogComponent, ".nol-teamrun-confirm");
          dialog.componentRef?.setInput("store", store);
          dialog.componentRef?.setInput("message", asked);
          dialog.componentInstance?.closed.subscribe(() => {
            opener.remove();
            dialog.close();
          });
          await Wait.until(() => expect(document.activeElement?.classList.contains("nol-teamrun-confirm")).toBe(true));
          await userEvent.keyboard("{Enter}");
        };

        await rewindByKeyboard();
        await Wait.until(() => expect(box().value).toBe(rewound));
        await fixture.whenStable();
        expect([document.activeElement === box(), dialogs(), store.rewoundDraft()]).toEqual([true, 0, null]);

        await type("mine");
        await rewindByKeyboard();
        await Wait.until(() => expect(title()?.trim()).toBe(Resources.replaceDraftTitle));
        document.querySelector<HTMLButtonElement>(".nol-teamrun-cancel")?.click();
        await Wait.until(() => expect(dialogs()).toBe(0));
        await fixture.whenStable();
        const kept = [box().value, document.activeElement === box(), store.rewoundDraft()];

        await rewindByKeyboard();
        await Wait.until(() => expect(title()?.trim()).toBe(Resources.replaceDraftTitle));
        const asking = [dialogs(), box().value];
        document.querySelector<HTMLButtonElement>(".nol-teamrun-confirm")?.click();
        await Wait.until(() => expect(box().value).toBe(rewound));
        await fixture.whenStable();

        expect([kept, asking, document.activeElement === box(), dialogs()]).toEqual([["mine", true, null], [1, "mine"], true, 0]);
      });

      it("keeps the rewound message for its own conversation until the composer shows it", async () => {
        const store = await prepare();
        await render("c2");

        await store.rewind(asked, false);
        store.offerRewoundDraft(asked);
        await fixture.whenStable();

        expect(box().value).toBe("");
        expect(store.rewoundDraft()?.text).toBe(rewound);

        fixture.componentRef.setInput("conversationId", "c1");
        await Wait.until(() => expect(box().value).toBe(rewound));
        expect(store.rewoundDraft()).toBeNull();
      });

      it("puts nothing in the composer when the person switched away before Replace", async () => {
        const store = await prepare();
        await render();
        await type("mine");
        await store.rewind(asked, false);
        store.offerRewoundDraft(asked);
        await fixture.whenStable();

        fixture.componentRef.setInput("conversationId", "c2");
        await Wait.until(() => expect(box().value).toBe(""));
        document.querySelector<HTMLButtonElement>(".nol-teamrun-confirm")?.click();
        await fixture.whenStable();

        expect(box().value).toBe("");
      });
    });

    it("previews a restored image at the address of its share, and keeps one it can't share or load as a file row beside the rest of the draft", async () => {
      const gone = new MessageAttachment("gone.png", "image/png", 5, "D:/data/attachments/drafts/c1/gone.png");
      const refused = new MessageAttachment("refused.webp", "image/webp", 5, "D:/data/attachments/drafts/c1/refused.webp");
      const broken = new MessageAttachment("broken.jpg", "image/jpeg", 5, "D:/data/attachments/drafts/c1/broken.jpg");
      const failures = new Map<string, CodedError>();
      failures.set(gone.path, new CodedError("The attachment is gone.", ErrorCode.NotFound));
      failures.set(refused.path, new CodedError("The attachment isn't one of the conversation's.", ErrorCode.InvalidParams));
      const data = pixels();
      context.answer(MethodName.DraftRead, () => drafted("c1", "look", [picture, gone, notes, refused, broken]))
        .answer(MethodName.AttachmentShare, t => {
          const path = AttachmentReadParams.fromJson(t).path;
          const failure = failures.get(path);
          if (path === broken.path)
            return shareBack(broken, "AAAA");
          return Object.isUndefined(failure) ? shareBack(picture, data) : Promise.reject(failure);
        });
      const failed = new Promise<void>(resolve => {
        const listen = (event: Event): void => {
          if (event.target instanceof HTMLImageElement && event.target.src === "data:image/jpeg;base64,AAAA")
            resolve();
        };
        document.addEventListener("error", listen, { capture: true });
        onTestFinished(() => document.removeEventListener("error", listen, { capture: true }));
      });
      await prepare();
      await render();
      await Wait.settled(failed, "the broken image's load error");

      await Wait.until(() => expect([previews().map(t => t.src), fileNames()]).toEqual([[`data:image/png;base64,${data}`], [null, "gone.png", "notes.txt", "refused.webp", "broken.jpg"]]));
      const grantOf = (url: string): string | undefined => [...context.fileAddresses].find(([, t]) => t === url)?.[0];
      expect(previews()[0]?.alt).toBe("picture.png");
      expect(rows()[0]?.classList).toContain("nol-teamrun-composer-image");
      expect(reads()).toEqual([picture, gone, refused, broken].map(t => new AttachmentReadParams("c1", t.path)));
      expect(context.discardedGrants).toEqual([grantOf("data:image/jpeg;base64,AAAA")]);
      expect(context.methods).not.toContain(FakeWindowPartContext.qualify(MethodName.AttachmentRead));
      expect(box().value).toBe("look");
      expect(alert()).toBeUndefined();
    });

    it("keeps the field open and shows the text and the other files while a restored image is read", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => drafted("c1", "look", [picture, notes])).answer(MethodName.AttachmentShare, () => response.promise);
      await prepare();
      await render();

      expect(box().readOnly).toBe(false);
      expect(box().value).toBe("look");
      expect(fileNames()).toEqual(["picture.png", "notes.txt"]);
      expect(reads()).toHaveLength(1);
      response.resolve(shareBack(picture));

      await Wait.until(() => expect(previews().map(t => t.alt)).toEqual(["picture.png"]));
      expect(fileNames()).toEqual([null, "notes.txt"]);
    });

    it("opens a restored image in the viewer from its saved file, which the viewer shares by its path", async () => {
      context.answer(MethodName.DraftRead, () => drafted("c1", "look", [picture])).answer(MethodName.AttachmentShare, () => shareBack(picture));
      await prepare();
      await render();
      await Wait.until(() => expect(previews()).toHaveLength(1));
      const viewer = (): HTMLElement | null => document.querySelector<HTMLElement>("nol-teamrun-image-viewer");

      await click(Required.of(frames()[0]));

      await Wait.until(() => expect(viewer()?.querySelector(".nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("picture.png"));
      expect(reads()).toEqual([picture, picture].map(t => new AttachmentReadParams("c1", t.path)));
      expect(context.methods).not.toContain(FakeWindowPartContext.qualify(MethodName.AttachmentRead));
      await click(Required.of(Required.of(viewer()).querySelector<HTMLButtonElement>(".nol-teamrun-image-close")));
      await Wait.until(() => expect(viewer()).toBeNull());
    });

    it("releases a restored image's preview when it is removed or sent", async () => {
      const dispose = vi.spyOn(ComposerAttachment.prototype, "dispose");
      context.answer(MethodName.DraftRead, () => drafted("c1", "look", [picture, photo]))
        .answer(MethodName.AttachmentShare, t => shareBack(AttachmentReadParams.fromJson(t).path === picture.path ? picture : photo));
      await prepare();
      await render();
      await Wait.until(() => expect(previews()).toHaveLength(2));

      await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-remove")));
      expect(released(dispose)).toEqual([["picture.png", null]]);
      expect(previews().map(t => t.alt)).toEqual(["photo.png"]);
      await send();

      await Wait.until(() => expect(released(dispose)).toEqual([["picture.png", null], ["photo.png", null]]));
      expect(previews()).toHaveLength(0);
      expect(context.discardedGrants.toSorted()).toEqual([...context.fileAddresses.keys()].toSorted());
      expect(context.discardedGrants).toHaveLength(2);
    });

    it("releases the previews of the conversation it leaves, drops one read after it, and releases the shown ones when the composer goes", async () => {
      const dispose = vi.spyOn(ComposerAttachment.prototype, "dispose");
      const late = new DeferredResponse();
      const other = new MessageAttachment("other.png", "image/png", 5, "D:/data/attachments/drafts/c2/other.png");
      context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c1"
        ? drafted("c1", "", [picture, photo]) : drafted("c2", "", [other]))
        .answer(MethodName.AttachmentShare, t => AttachmentReadParams.fromJson(t).path === photo.path ? late.promise : shareBack(picture));
      await prepare();
      await render();
      await Wait.until(() => expect(previews().map(t => t.alt)).toEqual(["picture.png"]));

      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      late.resolve(shareBack(photo));
      await Wait.until(() => expect(context.discardedGrants).toHaveLength(2));
      expect(previews().map(t => t.alt)).toEqual(["other.png"]);

      expect(released(dispose)).toEqual([["picture.png", null], ["photo.png", null]]);
      expect(reads().at(-1)).toEqual(new AttachmentReadParams("c2", other.path));
      fixture.destroy();
      expect(released(dispose)).toEqual([["picture.png", null], ["photo.png", null], ["other.png", null]]);
      expect(context.discardedGrants.toSorted()).toEqual([...context.fileAddresses.keys()].toSorted());
      expect(context.discardedGrants).toHaveLength(3);
    });

    it("shows a new and a restored image under the desktop window's image policy, which refuses blob URLs", async () => {
      const frame = document.body.appendChild(document.createElement("iframe"));
      onTestFinished(() => frame.remove());
      const opened = new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));
      frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="img-src 'self' data: desktop-file:">`;
      await opened;
      const decode = async (src: string): Promise<number[]> => {
        const image = Required.of(frame.contentDocument).createElement("img");
        image.src = src;
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      };
      const blob = URL.createObjectURL(imageFile("blob.png"));
      await expect(decode(blob)).rejects.toThrow();
      URL.revokeObjectURL(blob);
      context.answer(MethodName.DraftRead, () => drafted("c1", "", [picture])).answer(MethodName.AttachmentShare, () => shareBack(picture));
      await prepare();
      await render();

      await pick([imageFile("new.png")]);
      await Wait.changed(() => expect(previews().map(t => t.alt)).toEqual(["picture.png", "new.png"]));

      expect(await Promise.all(previews().map(t => decode(t.src)))).toEqual([[3, 2], [3, 2]]);
    });

    it("says which files of the unsent message are gone", async () => {
      context.answer(MethodName.DraftRead, () => drafted("c1", "hello", [], ["gone.txt", "old.png"]));
      await prepare();
      await render();

      expect(alert()).toBe(Resources.formatDraftFilesMissing(["gone.txt", "old.png"]));
      expect(box().value).toBe("hello");
    });

    it("says when the unsent message could not be read, saves nothing written there over it while it still can't be read, and saves it once it can", async () => {
      let readable = false;
      context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c1"
        ? readable ? SampleData.draftState(null) : Promise.reject(new RuntimeRequestException(FailureCode.Disconnected, "unreadable"))
        : Promise.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline")));
      await prepare();
      await render();

      expect(alert()).toBe(Resources.formatDraftUnreadable("unreadable"));
      expect(box().readOnly).toBe(false);
      await type("hello");
      await expect(saveStep()()).rejects.toThrow(Resources.formatDraftsNotSaved([SampleData.conversation.title], ["unreadable"]));
      expect(context.count(MethodName.DraftSave)).toBe(0);
      readable = true;
      await saveStep()();
      expect(saves().map(t => t.text)).toEqual(["hello"]);

      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();
      expect(alert()).toBe(Resources.formatDraftUnreadable("offline"));
    });

    it("lets a restore failure other than an unreadable message propagate", async () => {
      const broken = new Error("broken");
      vi.spyOn(ChatStoreService.prototype, "readDraft").mockRejectedValue(broken);
      const failures: unknown[] = [];
      const record = (event: PromiseRejectionEvent): void => {
        failures.push(event.reason);
        event.preventDefault();
      };
      window.addEventListener("unhandledrejection", record);
      onTestFinished(() => window.removeEventListener("unhandledrejection", record));
      await prepare();
      await render();
      await Wait.until(() => expect(failures).toEqual([broken]));

      expect(alert()).toBeUndefined();
    });

    it("puts the unsent message a save's read finds after a failed read above what was written, and saves both as one", async () => {
      let readable = false;
      context.answer(MethodName.DraftRead, () => readable
        ? drafted("c1", "a long unsent message", [notes], [], 3) : Promise.reject(new RuntimeRequestException(FailureCode.Disconnected, "unreadable")));
      await prepare();
      await render();
      await type("ok");
      readable = true;

      await saveStep()();
      await fixture.whenStable();

      expect([box().value, fileNames(), alert()]).toEqual(["a long unsent message\n\nok", ["notes.txt"], undefined]);
      expect(saves().map(t => [t.text, t.revision, t.attachments.map(u => u.path)])).toEqual([["a long unsent message\n\nok", 3, [notes.path]]]);
    });

    it("keeps the unsent message a save's read finds after a failed read when that save fails and what was typed is cleared before the box shows it", async () => {
      let readable = false;
      context.answer(MethodName.DraftRead, () => readable
        ? drafted("c1", "hello", [], [], 3) : Promise.reject(new RuntimeRequestException(FailureCode.Disconnected, "unreadable")));
      await prepare();
      await render();
      await type("typed");
      readable = true;
      context.fail(MethodName.DraftSave, "disk full");
      box().dispatchEvent(new CompositionEvent("compositionstart"));

      await expect(saveStep()()).rejects.toThrow(Resources.formatDraftsNotSaved([SampleData.conversation.title], ["disk full"]));
      await type("");
      context.answer(MethodName.DraftSave, t => SampleData.savedDraft(DraftSaveParams.fromJson(t), 4).toJson());
      const tries = saves().length;
      box().dispatchEvent(new CompositionEvent("compositionend"));
      await Wait.until(() => expect(box().value).toBe("hello"));
      await saveStep()();

      expect([context.count(MethodName.DraftDiscard), saves().slice(tries).every(t => t.text === "hello")]).toEqual([0, true]);
    });

    it("puts what is typed while a save's read finds the unsent message after a failed read and its save runs, after that message as one text", async () => {
      let readable = false;
      let revision = 5;
      const held = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => readable
        ? drafted("c1", "hello", [], [], 5) : Promise.reject(new RuntimeRequestException(FailureCode.Disconnected, "unreadable")));
      await prepare();
      await render();
      await type("a");
      readable = true;
      context.answer(MethodName.DraftSave, t => held.promise.then(() => SampleData.savedDraft(DraftSaveParams.fromJson(t), ++revision).toJson()));

      const saving = saveStep()();
      await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
      await type(`${box().value}b`);
      held.resolve(null);
      await saving;
      await saveStep()();

      expect([box().value, saves().map(t => [t.text, t.revision])]).toEqual(["hello\n\nab", [["hello\n\na", 5], ["hello\n\nab", 6]]]);
    });

    it("keeps an edit of a waiting message as it is when a save's read finds the unsent message after a failed read", async () => {
      let readable = false;
      const held = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => readable ? held.promise : Promise.reject(new RuntimeRequestException(FailureCode.Disconnected, "unreadable")));
      await prepare();
      await render();
      context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1",
        [new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", "first", SampleData.provenance.requested, "a1", []), SampleData.timestamp)]).toJson());
      await fixture.whenStable();
      await type("ok");
      readable = true;
      const saving = saveStep()();
      await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(2));
      await type("");
      await key("ArrowUp");

      held.resolve(drafted("c1", "a long unsent message", [], [], 3));
      await saving;
      await fixture.whenStable();

      expect(box().value).toBe("first");
    });

    const opening = async (): Promise<void> => {
      await prepare();
      fixture = TestBed.createComponent(ComposerComponent);
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(1));
    };
    const write = (text: string, caret: number = text.length): void => {
      box().value = text;
      box().setSelectionRange(caret, caret);
      box().dispatchEvent(new Event("input", { bubbles: true }));
      fixture.detectChanges();
    };

    const pressEnter = (): void => {
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };

    it("takes text at once, and no files and no send, while the unsent message is read, then puts that message and an empty line above it with the caret where it was", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();

      const input = Required.of(root().querySelector<HTMLInputElement>('input[type="file"]'));
      input.files = transferOf([new File(["a"], "early.txt")]).files;
      input.dispatchEvent(new Event("change"));
      box().focus();
      write("typed early", 5);
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      fixture.detectChanges();
      const during = [box().readOnly, box().value, rows().length, sent().length];
      response.resolve(drafted("c1", "hello\n", [notes]));
      await fixture.whenStable();

      expect(during).toEqual([false, "typed early", 0, 0]);
      expect([box().value, fileNames(), document.activeElement === box()]).toEqual(["hello\n\ntyped early", ["notes.txt"], true]);
      expect([box().selectionStart, box().selectionEnd]).toEqual(["hello\n\ntyped".length, "hello\n\ntyped".length]);
      await saveStep()();
      expect(saves().map(t => [t.text, t.revision, t.attachments.map(u => u.path)])).toEqual([["hello\n\ntyped early", 2, [notes.path]]]);
    });

    it("keeps a key pressed right after the unsent message arrives, after what was typed before it", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      box().focus();
      write("ab");

      response.resolve(drafted("c1", "hello"));
      await Wait.until(() => expect(box().value).toBe("hello\n\nab"));
      await userEvent.keyboard("c");
      await fixture.whenStable();

      expect(box().value).toBe("hello\n\nabc");
    });

    it("keeps the line being typed in view when a long unsent message arrives above it", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      box().style.maxHeight = "100px";
      box().focus();
      write("last line");

      response.resolve(drafted("c1", Array.from({ length: 80 }, (_, t) => `line ${t}`).join("\n")));
      await fixture.whenStable();

      expect(box().scrollHeight).toBeGreaterThan(box().clientHeight);
      expect(Math.abs(box().scrollHeight - box().clientHeight - box().scrollTop)).toBeLessThanOrEqual(1);
    });

    it("shows the unsent message alone when what was typed before it arrived is empty again, and saves nothing", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      write("oops");
      write("");

      response.resolve(drafted("c1", "hello"));
      await fixture.whenStable();
      await saveStep()();

      expect([box().value, context.count(MethodName.DraftSave), context.count(MethodName.DraftDiscard)]).toEqual(["hello", 0, 0]);
    });

    it("keeps what was typed and says so when the unsent message can't be read", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      write("typed early");

      response.reject(new RuntimeRequestException(FailureCode.Disconnected, "unreadable"));
      await fixture.whenStable();

      expect([box().value, alert()]).toEqual(["typed early", Resources.formatDraftUnreadable("unreadable")]);
    });

    it.each(["compositionend", "blur"])("waits with the unsent message until the word an input method is composing ends with %s, and saves both meanwhile", async end => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      box().dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      write("に");

      response.resolve(drafted("c1", "hello"));
      await fixture.whenStable();
      const composing = box().value;
      await saveStep()();
      write("日本");
      box().dispatchEvent(end === "blur" ? new FocusEvent("blur") : new CompositionEvent("compositionend", { bubbles: true }));
      await fixture.whenStable();
      await saveStep()();

      expect([composing, box().value]).toEqual(["に", "hello\n\n日本"]);
      expect(saves().map(t => t.text)).toEqual(["hello\n\nに", "hello\n\n日本"]);
    });

    it("chooses a teammate from the list open while the unsent message arrives, in its place below that message", async () => {
      const response = new DeferredResponse();
      new TeammateFixture(context);
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      box().focus();
      write("Ask @Ali");
      await Wait.until(() => expect(names()).toContain("Alice"));

      response.resolve(drafted("c1", "hello"));
      await fixture.whenStable();
      await key("Enter");

      expect(box().value.trimEnd()).toBe("hello\n\nAsk @Alice");
      expect([...document.querySelectorAll(".nol-mention-chip")].map(t => t.textContent?.trim())).toEqual(["@Alice"]);
    });

    it("saves what was typed below the unsent message when its tab closes before that message is read", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      write("typed early");

      fixture.destroy();
      response.resolve(drafted("c1", "hello"));
      await Wait.until(() => expect(saves()).toHaveLength(1));

      expect(saves().map(t => [t.text, t.revision])).toEqual([["hello\n\ntyped early", 2]]);
    });

    it("keeps what was typed in a chat left before its unsent message was read, and shows both when the chat is back", async () => {
      const first = new DeferredResponse();
      const stored: string[] = [];
      context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c2" ? drafted("c2", "other")
        : stored.length === 0 ? first.promise : drafted("c1", Required.of(stored.at(-1)), [], [], 3))
        .answer(MethodName.DraftSave, t => {
          const saved = DraftSaveParams.fromJson(t);
          stored.push(saved.text);
          return SampleData.savedDraft(saved, 3).toJson();
        });
      await opening();
      write("typed early");

      fixture.componentRef.setInput("conversationId", "c2");
      fixture.detectChanges();
      const left = box().value;
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      write(`${box().value}\n\nand more`);
      first.resolve(drafted("c1", "hello"));
      await fixture.whenStable();

      expect(left).toBe("");
      expect(stored).toEqual(["hello\n\ntyped early\n\nand more"]);
      expect(box().value).toBe("hello\n\ntyped early\n\nand more");
    });

    it("opens a long unsent message at its start when nothing is typed and the box has no focus", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      box().style.maxHeight = "100px";

      response.resolve(drafted("c1", Array.from({ length: 80 }, (_, t) => `line ${t}`).join("\n")));
      await fixture.whenStable();

      expect(box().scrollHeight).toBeGreaterThan(box().clientHeight);
      expect(box().scrollTop).toBe(0);
    });

    describe("is never lost", () => {
      let stored: StoredDrafts;

      beforeEach(() => {
        stored = new StoredDrafts(context);
        stored.store("c1", "old");
      });

      const show = (conversationId: string): void => {
        fixture.componentRef.setInput("conversationId", conversationId);
        fixture.detectChanges();
      };
      const reopen = (): void => {
        fixture.destroy();
        fixture = TestBed.createComponent(ComposerComponent);
        show("c1");
      };
      const closeWindow = async (): Promise<boolean> => (await Promise.allSettled([...context.saves].map(t => t()))).every(t => t.status === "fulfilled");
      const readTimes = (count: number): Promise<void> => Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(count));
      const writeMore = async (): Promise<void> => {
        await type(`${box().value} more`);
        await closeWindow();
      };

      it("when what is typed is saved twice while the read after a failed one is slow", async () => {
        stored.refusesReads = true;
        await opening();
        await fixture.whenStable();
        stored.refusesReads = false;
        const read = stored.holdRead();
        write("A");
        const first = closeWindow();
        await readTimes(2);
        write("AB");
        const second = closeWindow();

        read.resolve(null);
        await Promise.all([first, second]);

        expect(stored.textOf("c1")).toBe("old\n\nAB");
      });

      it("when a save fails after its chat is left, and the chat comes back", async () => {
        const read = stored.holdRead();
        await opening();
        write("A");
        show("c2");
        show("c1");
        write(`${box().value}\n\nB`);
        stored.refusesSaves = true;

        read.resolve(null);
        await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBeGreaterThan(0));
        await fixture.whenStable();
        stored.refusesSaves = false;
        await closeWindow();

        expect(stored.textOf("c1")).toBe("old\n\nA\n\nB");
      });

      it.each(["before", "after"])("when its tab closes, then the window, and the save of what was typed %s the message was read fails", async order => {
        const read = stored.holdRead();
        await opening();
        if (order === "after") {
          read.resolve(null);
          await fixture.whenStable();
        }
        write("A");
        stored.refusesSaves = true;
        fixture.destroy();
        const closing = closeWindow();

        read.resolve(null);
        const closed = await closing;
        await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBeGreaterThan(0));
        stored.refusesSaves = false;
        const closedAgain = await closeWindow();

        expect([closed, closedAgain, stored.textOf("c1")]).toEqual([false, true, order === "before" ? "old\n\nA" : "A"]);
      });

      it.each([new DraftCase("an unsent message", "old\n\nA\n\nB"), new DraftCase("no unsent message", "A\n\nB")])("when its tab closes and opens again at once, and more is typed, in a chat with $when", async ({ when, kept }) => {
        if (when === "no unsent message")
          stored.drop("c1");
        const read = stored.holdRead();
        await opening();
        write("A");
        reopen();
        write(`${box().value}\n\nB`);

        read.resolve(null);
        await fixture.whenStable();
        await closeWindow();
        await fixture.whenStable();

        expect([box().value, stored.textOf("c1")]).toEqual([kept, kept]);
      });

      it("when its tab closes, then the window, and the read of the message fails", async () => {
        stored.refusesReads = true;
        const read = stored.holdRead();
        await opening();
        write("A");
        fixture.destroy();
        const closing = closeWindow();

        read.resolve(null);
        const closed = await closing;
        await readTimes(2);
        stored.refusesReads = false;
        const closedAgain = await closeWindow();

        expect([closed, closedAgain, stored.textOf("c1")]).toEqual([false, true, "old\n\nA"]);
      });

      it("when its tab closes while the message can't be read, and its chat opens again once it can", async () => {
        stored.refusesReads = true;
        await opening();
        write("A");
        fixture.destroy();
        const closed = await closeWindow();
        stored.refusesReads = false;
        fixture = TestBed.createComponent(ComposerComponent);
        show("c1");
        await Wait.until(() => expect(box().value).toBe("old\n\nA"));
        await closeWindow();

        expect([closed, stored.textOf("c1")]).toEqual([false, "old\n\nA"]);
      });

      it.each(["read", "save"])("when its tab closes, then the window, while the %s is under way", async step => {
        const read = stored.holdRead();
        const save = stored.holdSave();
        await opening();
        if (step === "save") {
          read.resolve(null);
          await fixture.whenStable();
        }
        write(`${box().value} A`);
        fixture.destroy();
        if (step === "save")
          await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
        const closing = closeWindow();

        read.resolve(null);
        save.resolve(null);
        const closed = await closing;
        await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBeGreaterThan(0));

        expect([closed, await closeWindow(), stored.textOf("c1")]).toEqual([step === "save", true, step === "save" ? "old A" : "old\n\n A"]);
      });

      it.each(["read", "save"])("in one piece when a word goes on while a failed read's next %s is under way", async step => {
        stored.refusesReads = true;
        await opening();
        await fixture.whenStable();
        stored.refusesReads = false;
        const read = stored.holdRead();
        const save = stored.holdSave();
        write("hello wor");
        const closing = closeWindow();
        await readTimes(2);
        if (step === "save") {
          read.resolve(null);
          await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
          fixture.detectChanges();
        }

        write(`${box().value}ld`);
        read.resolve(null);
        save.resolve(null);
        await closing;
        await closeWindow();
        await fixture.whenStable();

        expect([box().value, stored.textOf("c1")]).toEqual(["old\n\nhello world", "old\n\nhello world"]);
      });

      it.each([new DraftCase("is refused", "old more"), new DraftCase("arrives", null)])("when its tab closes while it is being sent and the send $when", async ({ when, kept }) => {
        const answer = new DeferredResponse();
        context.answer(MethodName.MessageSend, () => answer.promise);
        await opening();
        await fixture.whenStable();
        await type("old more");
        await send();
        await Wait.until(() => expect(sent()).toHaveLength(1));

        fixture.destroy();
        if (when === "arrives")
          answer.resolve(answered());
        else
          answer.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));
        await Wait.until(() => expect(stored.textOf("c1")).toBe(kept));

        expect(await closeWindow()).toBe(true);
        expect([sent()[0]?.text, stored.textOf("c1")]).toEqual(["old more", kept]);
      });

      it.each([Resources.resetCommand, Resources.logoutCommand])("when %s is entered before the message is read", async command => {
        const read = stored.holdRead();
        await opening();
        write(command);

        pressEnter();
        const waiting = [box().value, sendButton()?.disabled];
        read.resolve(null);
        await fixture.whenStable();
        await closeWindow();

        expect([waiting, stored.textOf("c1")]).toEqual([[command, true], `old\n\n${command}`]);
        expect([context.count(MethodName.DraftDiscard), context.count(MethodName.ProviderSignOut), sent()]).toEqual([0, 0, []]);
      });

      it("when a save finds it while the box is sending", async () => {
        stored.refusesReads = true;
        await opening();
        await fixture.whenStable();
        stored.refusesReads = false;
        await pick([new File(["a"], "notes.txt", { type: "text/plain" })]);
        write("B");

        await send();
        await Wait.until(() => expect(sent()).toHaveLength(1));
        await fixture.whenStable();
        await writeMore();

        expect([sent()[0]?.text, stored.textOf("c1")]).toEqual(["B", "old more"]);
      });

      it("when a save finds it while a waiting message is edited", async () => {
        stored.refusesReads = true;
        await opening();
        await fixture.whenStable();
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1",
          [new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", "first", SampleData.provenance.requested, "a1", []), SampleData.timestamp)]).toJson());
        await fixture.whenStable();
        stored.refusesReads = false;
        const read = stored.holdRead();
        await type("ok");
        const saving = closeWindow();
        await readTimes(2);
        await type("");
        await key("ArrowUp");
        read.resolve(null);
        await saving;
        const during = box().value;

        box().addEventListener("keydown", t => fixture.componentInstance.stopOnEscape(t), { once: true });
        await key("Escape");
        await writeMore();

        expect([during, stored.textOf("c1")]).toEqual(["first", "old more"]);
      });

      it("when a save finds it while an input method composes a word", async () => {
        stored.refusesReads = true;
        const read = stored.holdRead();
        await opening();
        box().dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
        write("に");
        read.resolve(null);
        await fixture.whenStable();
        stored.refusesReads = false;
        await closeWindow();
        const during = box().value;

        box().dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
        await fixture.whenStable();
        await writeMore();

        expect([during, stored.textOf("c1")]).toEqual(["に", "old\n\nに more"]);
      });

      it.each([1, 2])("when its chat is left and back %i times during the read, and the window closes", async times => {
        const read = stored.holdRead();
        await opening();
        write("A");
        for (let time = 0; time < times; time++) {
          show("c2");
          show("c1");
        }
        const closing = closeWindow();
        await Promise.resolve();

        read.resolve(null);
        const closed = await closing;
        await fixture.whenStable();
        await writeMore();

        expect([closed, stored.textOf("c1")]).toEqual([false, "old\n\nA more"]);
      });

      it("when more is typed while a save of older text is refused over another window's", async () => {
        await opening();
        await fixture.whenStable();
        write("old A");
        const save = stored.holdSave();
        show("c2");
        await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
        stored.store("c1", "theirs");
        show("c1");
        write(`${box().value} B`);

        save.resolve(null);
        await Wait.until(() => expect(box().value).toContain("theirs"));
        await fixture.whenStable();
        await closeWindow();

        expect([box().value, stored.textOf("c1")]).toEqual(["theirs\n\nold A B", "theirs\n\nold A B"]);
      });

      it("when more is typed in the same tab while a save of older text is refused over another window's", async () => {
        await opening();
        await fixture.whenStable();
        write("old A");
        const save = stored.holdSave();
        const saving = closeWindow();
        await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
        stored.store("c1", "theirs");
        write("old AB");

        save.resolve(null);
        await saving;
        await closeWindow();
        await fixture.whenStable();

        expect([box().value, stored.textOf("c1")]).toEqual(["theirs\n\nold AB", "theirs\n\nold AB"]);
      });

      const waitingFirst = (...messages: readonly string[]): void => context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", messages
        .map((t, i) => new WaitingMessage(`w${i}`, MessageDelivery.Queue, new MessageSendParams("c1", t, SampleData.provenance.requested, "a1"), SampleData.timestamp))).toJson());
      const editFirst = async (): Promise<void> => {
        stored.drop("c1");
        await opening();
        await fixture.whenStable();
        waitingFirst("first");
        await fixture.whenStable();
        await key("ArrowUp");
        await type("first, changed");
      };

      it.each([new DraftCase("is saved", "B"), new DraftCase("is gone from the queue", "B\n\nfirst, changed")])("when it is typed in the chat's other tab and a waiting message edited here $when", async ({ when, kept }) => {
        await editFirst();
        const other = new DraftBox(fixture.debugElement.injector.get(ComposerDraftService));
        await other.opened;
        other.type("B");
        context.answer(MethodName.WaitingMessageEdit, () => null);

        if (when === "is saved")
          await key("Enter");
        else
          waitingFirst();
        await Wait.until(() => expect(box().value).toBe(kept));
        await closeWindow();

        expect([other.text, stored.textOf("c1")]).toEqual([kept, kept]);
      });

      it("when its tab closes while a waiting message's edit is saved and that save fails", async () => {
        await editFirst();
        const answer = new DeferredResponse();
        context.answer(MethodName.WaitingMessageEdit, () => answer.promise);
        await key("Enter");
        await Wait.until(() => expect(context.count(MethodName.WaitingMessageEdit)).toBe(1));

        fixture.destroy();
        answer.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));

        await Wait.until(() => expect(stored.textOf("c1")).toBe("first, changed"));
      });

      it("when a waiting message leaves the queue while its edit is saved and that save fails", async () => {
        await editFirst();
        const answer = new DeferredResponse();
        context.answer(MethodName.WaitingMessageEdit, () => answer.promise);
        await key("Enter");
        await Wait.until(() => expect(context.count(MethodName.WaitingMessageEdit)).toBe(1));

        waitingFirst();
        answer.reject(new RuntimeRequestException(FailureCode.Disconnected, "offline"));

        await Wait.until(() => expect(stored.textOf("c1")).toBe("first, changed"));
        expect(box().value).toBe("first, changed");
      });

      it.each([new ConfirmCase("Sign out", ".nol-teamrun-confirm", "old"), new ConfirmCase("Cancel", ".nol-teamrun-cancel", "old\n\n/logout")])("when a save finds it while /logout asks, and $answer answers", async ({ button, kept }) => {
        stored.refusesReads = true;
        context.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile, true).toJson()]);
        await opening();
        await fixture.whenStable();
        await type(Resources.logoutCommand);
        await send();
        await Wait.until(() => expect(confirmTitle()).toBe(Resources.signOutLabel));
        stored.refusesReads = false;
        await closeWindow();

        await answerConfirm(button);
        await fixture.whenStable();
        await closeWindow();

        expect([box().value, stored.textOf("c1"), sent()]).toEqual([kept, kept, []]);
      });

      it("when a rewound message replaces what the box shows while the chat's other tab goes on typing", async () => {
        stored.drop("c1");
        await opening();
        await fixture.whenStable();
        await type("mine");
        const store = ChatStoreService.of(context);
        context.answer(MethodName.ChatRewind, () => new ChatRewindResult(SampleData.conversation, [], null).toJson());
        await store.rewind(SampleData.userMessage, false);
        store.offerRewoundDraft(SampleData.userMessage);
        await Wait.until(() => expect(confirmTitle()).toBe(Resources.replaceDraftTitle));
        const other = new DraftBox(fixture.debugElement.injector.get(ComposerDraftService));
        await other.opened;
        other.type("B");

        await answerConfirm(".nol-teamrun-confirm");
        await fixture.whenStable();

        expect([box().value.startsWith("B\n\n"), box().value.includes("mine"), other.text === box().value]).toEqual([true, false, true]);
      });

      it.each(Array.from({ length: 24 }, (_, i) => i + 1))("in a random mix of typing, saving, sending, editing, commands and closing over two tabs (%i)", async seed => {
        const mixer = new DraftMixer(context, seed);
        TestBed.overrideProvider(ClockService, { useValue: mixer.clock });
        await prepare();

        await mixer.runAsync(80);

        mixer.dispose();
        expect(mixer.lost, mixer.steps.join("\n")).toEqual([]);
      });
    });

    it("sends nothing on Enter and says nothing while the unsent message of the chat it shows still loads, and keeps what is typed below it", async () => {
      const stored = new StoredDrafts(context);
      stored.store("c1", "one");
      stored.store("c2", "two");
      const reads = [stored.holdRead(), stored.holdRead()];
      await opening();
      write("A");
      fixture.componentRef.setInput("conversationId", "c2");
      fixture.detectChanges();
      write("B");

      pressEnter();
      const during = [box().value, note(), alert(), context.noticeText()];
      for (const read of reads)
        read.resolve(null);
      await fixture.whenStable();

      expect(during).toEqual(["B", undefined, undefined, null]);
      expect([box().value, sent()]).toEqual(["two\n\nB", []]);
    });

    describe("in the app's look", () => {
      beforeEach(() => AppearanceFixture.apply());

      afterEach(() => AppearanceFixture.reset());

      it("moves and resizes nothing when the read of the unsent message ends and finds none", async () => {
        const read = new StoredDrafts(context).holdRead();
        await opening();
        write("A");
        const all = [".nol-teamrun-composer-card", ".nol-teamrun-composer-text", ".nol-teamrun-composer-bar", ".nol-teamrun-composer-send"];
        const rects = (): DOMRect[] => [root(), ...all.map(t => Required.of(root().querySelector(t)))].map(t => t.getBoundingClientRect());
        const before = rects();

        read.resolve(null);
        await fixture.whenStable();

        rects().forEach((t, i) => expectSameRect(t, Required.of(before[i])));
      });
    });

    it("edits no waiting message with ArrowUp while the unsent message is read", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1",
        [new WaitingMessage("w1", MessageDelivery.Queue, new MessageSendParams("c1", "first", SampleData.provenance.requested, "a1", []), SampleData.timestamp)]).toJson());
      fixture.detectChanges();

      box().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(box().value).toBe("");
      response.resolve(SampleData.draftState(null));
      await fixture.whenStable();
      await key("ArrowUp");

      expect(box().value).toBe("first");
    });

    it("takes the focus the Focus the composer command asks for while the unsent message is read, and is fresh until something is typed", async () => {
      const response = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => response.promise);
      await opening();
      const targets = CommandTargetsService.of(context);

      const fresh = targets.isFresh("c1");
      targets.focusComposer("c1");
      const focused = document.activeElement === box();
      write("typed early");

      expect([targets.canFocusComposer("c1"), fresh, focused, targets.isFresh("c1")]).toEqual([true, true, true, false]);
      response.resolve(SampleData.draftState(null));
      await fixture.whenStable();
    });

    it("discards the unsent message when its text is cleared", async () => {
      context.answer(MethodName.DraftRead, () => drafted("c1", "hello", [], [], 5));
      await prepare();
      await render();

      await type("  ");

      await Wait.until(() => expect(context.parametersOf(MethodName.DraftDiscard)).toMatchObject({ chatId: "c1", revision: 5 }));
      expect(context.count(MethodName.DraftSave)).toBe(0);
    });

    it("discards the unsent message when its last file is removed", async () => {
      context.answer(MethodName.DraftRead, () => drafted("c1", "", [notes], [], 3));
      await prepare();
      await render();

      await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-remove")));

      await Wait.until(() => expect(context.parametersOf(MethodName.DraftDiscard)).toMatchObject({ chatId: "c1", revision: 3 }));
    });

    it("saves nothing of a message sent before its save was due", async () => {
      await prepare();
      await render();

      await type("hello");
      await send();
      await saveStep()();

      expect(sent()[0]?.text).toBe("hello");
      expect(context.count(MethodName.DraftSave)).toBe(0);
      expect(context.count(MethodName.DraftDiscard)).toBe(0);
    });

    it("keeps the unsent message when its send is refused", async () => {
      await prepare();
      await render();
      context.fail(MethodName.MessageSend, "offline");

      await type("hello");
      await send();
      await saveStep()();

      expect(saves().map(t => t.text)).toEqual(["hello"]);

      expect(context.count(MethodName.DraftDiscard)).toBe(0);
      expect(box().value).toBe("hello");
    });

    it("gives the window one save step for every composer, which saves the pending message before it closes", async () => {
      await prepare();
      const steps = [...context.saves];
      await render();
      expect(context.saves.size).toBe(steps.length + 1);

      await type("hello");
      await saveStep()();

      expect(saves().map(t => t.text)).toEqual(["hello"]);
      fixture.destroy();
      await render();
      expect(context.saves.size).toBe(steps.length + 1);
    });

    it("saves the pending message when it goes", async () => {
      await prepare();
      await render();

      await type("hello");
      fixture.destroy();

      await Wait.until(() => expect(saves().map(t => t.text)).toEqual(["hello"]));
    });

    it("keeps the window open when the unsent message cannot be saved, and says why", async () => {
      await prepare();
      await render();
      context.fail(MethodName.DraftSave, "disk full");

      await type("hello");

      await expect(saveStep()()).rejects.toThrow(Resources.formatDraftsNotSaved([SampleData.conversation.title], ["disk full"]));
      expect(context.noticeText()).toBeNull();
    });

    it("saves the conversation it leaves, with its files, and shows the next one's unsent message alone", async () => {
      context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c2" ? drafted("c2", "other") : SampleData.draftState(null));
      await prepare();
      await render();

      await pick([new File(["a"], "notes.txt", { type: "text/plain" })]);
      await type("mine");
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();

      expect(saves().map(t => [t.chatId, t.text, t.attachments.map(u => u.name)])).toEqual([["c1", "mine", ["notes.txt"]]]);
      expect(box().value).toBe("other");
      expect(rows()).toHaveLength(0);
    });

    it("keeps the chat it moved to when the save of the chat it left is refused as stale, and reads the one it left once more", async () => {
      context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c2" ? drafted("c2", "other") : SampleData.draftState(null))
        .refuse(MethodName.DraftSave, ErrorCode.Conflict, "The draft changed.", "c1");
      await prepare();
      await render();

      await type("mine");
      fixture.componentRef.setInput("conversationId", "c2");
      await fixture.whenStable();

      expect(saves().map(t => t.chatId)).toEqual(["c1"]);
      expect(box().value).toBe("other");
      expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftRead))
        .map(t => ChatIdParams.fromJson(t.parameters).chatId).sort()).toEqual(["c1", "c1", "c2"]);
      expect(context.noticeText()).toBeNull();
    });

    it("shows the open conversation's unsent message when an earlier one's answers late", async () => {
      const late = new DeferredResponse();
      context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c1" ? late.promise : drafted("c2", "other"));
      await prepare();
      fixture = TestBed.createComponent(ComposerComponent);
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      fixture.componentRef.setInput("conversationId", "c2");
      fixture.detectChanges();

      late.resolve(drafted("c1", "stale"));
      await fixture.whenStable();

      expect(box().value).toBe("other");
      expect(box().readOnly).toBe(false);
    });

    it("shows the unsent message of a conversation that is left and opened again while it is read once, and not another's", async () => {
      const reads: DeferredResponse[] = [];
      context.answer(MethodName.DraftRead, () => {
        const read = new DeferredResponse();
        reads.push(read);
        return read.promise;
      });
      await prepare();
      fixture = TestBed.createComponent(ComposerComponent);
      for (const id of ["c1", "c2", "c1"]) {
        fixture.componentRef.setInput("conversationId", id);
        fixture.detectChanges();
      }
      await Wait.until(() => expect(reads).toHaveLength(2));

      Required.of(reads[1]).resolve(drafted("c2", "other"));
      Required.of(reads[0]).resolve(drafted("c1", "first"));
      await fixture.whenStable();

      expect([box().value, reads.length]).toEqual(["first", 2]);
      expect(box().readOnly).toBe(false);
    });

    it("starts no preview read for an unsent message that comes back after the field is closed", async () => {
      const read = new DeferredResponse();
      context.answer(MethodName.DraftRead, () => read.promise).answer(MethodName.AttachmentShare, () => shareBack(picture));
      const restore = vi.spyOn(ChatStoreService.prototype, "readDraft");
      const preview = vi.spyOn(ComposerAttachment.prototype, "loadPreview");
      await prepare();
      fixture = TestBed.createComponent(ComposerComponent);
      fixture.componentRef.setInput("conversationId", "c1");
      fixture.detectChanges();
      await Wait.until(() => expect(restore).toHaveBeenCalledTimes(1));

      fixture.destroy();
      read.resolve(drafted("c1", "look", [picture]));

      await expect(Required.of(restore.mock.results[0]).value).resolves.toBeInstanceOf(DraftState);
      expect(preview).not.toHaveBeenCalled();
      expect(reads()).toEqual([]);
    });

    it("shows no file of the conversation it leaves while it switches, so none can be removed into the next one's draft", async () => {
      const held = new DeferredResponse();
      context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c2" ? drafted("c2", "other") : SampleData.draftState(null));
      await prepare();
      await render();
      await pick([new File(["a"], "notes.txt", { type: "text/plain" }), new File(["b"], "more.txt", { type: "text/plain" })]);
      await type("mine");
      context.answer(MethodName.DraftSave, () => held.promise);
      const saving = saveStep()();
      await Wait.until(() => expect(saves()).toHaveLength(1));

      fixture.componentRef.setInput("conversationId", "c2");
      fixture.detectChanges();
      expect(rows()).toHaveLength(0);
      held.resolve(SampleData.savedDraft(Required.of(saves()[0]), 1).toJson());
      await saving;
      await fixture.whenStable();
      await saveStep()();

      expect(saves().map(t => [t.chatId, t.text])).toEqual([["c1", "mine"]]);
      expect(box().value).toBe("other");
    });

    it("sends with Enter while an unsent message is being saved", async () => {
      const held = new DeferredResponse();
      const store = await prepare();
      await render();
      await type("hello");
      context.answer(MethodName.DraftSave, () => held.promise);
      const saving = saveStep()();
      await Wait.until(() => expect(saves()).toHaveLength(1));

      expect(store.isBusy()).toBe(false);
      await key("Enter");

      await Wait.until(() => expect(sent().map(t => t.text)).toEqual(["hello"]));
      held.resolve(SampleData.savedDraft(Required.of(saves()[0]), 1).toJson());
      await saving;
      await Wait.until(() => expect(context.parametersOf(MethodName.DraftDiscard)).toMatchObject({ chatId: "c1", revision: 1 }));
    });
  });

  describe("for a kind that follows its own configuration", () => {
    const following = new ProviderKind("codex", "Codex", true, true, null, null, false, null, false, null, true, null, SampleData.abilities());
    const listedAs = (name: string): ProviderModel[] => [new ProviderModel("gpt-config", name, "", ["high", "low"], true, null, true, "low"),
      new ProviderModel("gpt-other", "Other", "", ["high", "low"], false, null, true, "high")];
    const reply = (id: string, sequence: number, model: string, effort: string, provider: string | null = "a1"): Message =>
      new Message(id, "c1", sequence, MessageAuthor.Provider, "m1", MessageStatus.Running, [], new Provenance(provider,
        new RequestedSettings("codex", null, null), new ObservedSettings("codex", model, effort, null), "s1", false), SampleData.timestamp, SampleData.timestamp, null, [], "alice", "Alice");
    const end = (message: Message): void => {
      context.emit(EventName.MessageCreated, message.toJson());
      context.emit(EventName.MessageUpdated, SampleData.withStatus(message, MessageStatus.Completed).toJson());
    };
    const catalogRequests = (): ProviderListModelsParams[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ProviderModelCatalog))
      .map(t => ProviderListModelsParams.fromJson(t.parameters));
    const start = async (): Promise<ChatStoreService> => {
      context.answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson())
        .answer(MethodName.ProviderList, () => [SampleData.provider.toJson()])
        .answer(MethodName.ProviderKindList, () => [following.toJson()])
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(listedAs("Config")));
      const store = await prepare();
      await render();
      await ready();
      return store;
    };
    const shows = async (model: string, effort: string): Promise<void> => {
      await Wait.until(() => expect(summary()).toContain(model));
      expect(buttonLabel()?.endsWith(`${Resources.titleSeparator}${effort}`)).toBe(true);
    };

    const waitsWith = async (...waiting: readonly ModelListSource[]): Promise<string | undefined> => {
      context.emit(EventName.ModelListWaitsChanged, waiting.map(t => t.toJson()));
      await fixture.whenStable();
      return root().querySelector(".nol-teamrun-composer-secret-waiting")?.textContent;
    };

    it("says that a message waits for the keyring only for the list it waits for, while the other teammate's is read already", async () => {
      const reading = new DeferredResponse();
      new TeammateFixture(context).teammates.push(new Teammate("zoe", "Zoe", null, "claude-1", Harness.Provider, null, null, "t", "t"));
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), providerOf("claude").toJson()])
        .answer(MethodName.ProviderKindList, () => [following.toJson(), SampleData.claude.toJson()]).answer(MethodName.MessageSend, answered)
        .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "claude-1" ? reading.promise : SampleData.catalog(listedAs("Config")));
      const store = await prepare();
      await render();
      await ready();
      const folder = store.folderOf("c1");
      await type("@Bob @Zoe hello");
      await key("Enter");

      const said = [await waitsWith(new ModelListSource("a1", null), new ModelListSource("a1", folder)), await waitsWith(new ModelListSource("claude-1", folder)),
        await waitsWith(new ModelListSource("claude-1", null))];
      reading.resolve(SampleData.catalog(listedAs("Claude")));
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect(folder).not.toBeNull();
      expect(said).toEqual([undefined, undefined, KeyringWait.textOf(navigator.platform, Resources.secretWaiting)]);
    });

    it("says nothing of the keyring while the same provider's list waits for it without the chat's folder, which the message doesn't wait for", async () => {
      const reading = new DeferredResponse();
      new TeammateFixture(context);
      context.answer(MethodName.ProviderKindList, () => [following.toJson()]).answer(MethodName.MessageSend, answered)
        .answer(MethodName.ProviderModelCatalog, t => Object.isNull(ProviderListModelsParams.fromJson(t).workingDirectory) ? SampleData.catalog(listedAs("Config")) : reading.promise);
      const store = await prepare();
      await render();
      await fixture.whenStable();
      await type("@Bob hello");
      await key("Enter");

      const said = [await waitsWith(new ModelListSource("a1", null)), await waitsWith(new ModelListSource("a1", store.folderOf("c1")))];
      reading.resolve(SampleData.catalog(listedAs("Config")));
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect(said).toEqual([undefined, KeyringWait.textOf(navigator.platform, Resources.secretWaiting)]);
    });

    it("shows the configuration's model and effort in a new chat, and what the chat's last reply reported once it has a thread, by its name", async () => {
      await start();
      await shows("Config", "Low");

      end(reply("r1", 1, "gpt-other", "high"));
      await shows("Other", "High");
      expect(summary()).not.toContain("Config");

      end(reply("r2", 2, "gpt-unlisted", "low"));
      await shows("gpt-unlisted", "Low");
    });

    it("shows the configuration's again once an effort is chosen, and doesn't take another provider's reply for this one's thread", async () => {
      await start();
      end(reply("r0", 1, "gpt-other", "high", "elsewhere"));
      await fixture.whenStable();
      await shows("Config", "Low");

      end(reply("r1", 2, "gpt-other", "low"));
      await shows("Other", "Low");
      await choose("High");
      await shows("Config", "High");
    });

    it("names each teammate's thread's pair on the button, and the configuration's for one with no thread in the chat", async () => {
      const teammates = new TeammateFixture(context);
      teammates.teammates = [SampleData.teammate, teammates.bob];
      teammates.members.push(new ChatMember("c1", "bob", "t", null, false));
      context.answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson())
        .answer(MethodName.ProviderList, () => [SampleData.provider.toJson()]).answer(MethodName.ProviderKindList, () => [following.toJson()])
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(listedAs("Config"))).answer(MethodName.MessageSend, answered);
      await prepare();
      await render();
      await ready();
      const bobsReply = new Message("r1", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed, [], reply("r1", 1, "gpt-other", "high").provenance, SampleData.timestamp,
        SampleData.timestamp, SampleData.timestamp, [], "bob", "Bob");

      context.emit(EventName.MessageCreated, bobsReply.toJson());
      await shows("Config", "Low");
      await answerAs("Bob");
      await shows("Other", "High");
    });

    it("shows the configuration's in a chat whose session was reset, whatever an earlier reply reported", async () => {
      await start();
      end(reply("r1", 1, "gpt-other", "high"));
      await shows("Other", "High");

      context.emit(EventName.MessageCreated, new Message("n1", "c1", 2, MessageAuthor.TeamRun, null, MessageStatus.Completed,
        [SessionResets.note(SessionResets.payload({ teammateId: "alice", teammateName: "Alice", byName: null }))], null, SampleData.timestamp, null, SampleData.timestamp).toJson());

      await shows("Config", "Low");
    });

    it("asks for the list with the chat's folder, past the cache on focus and at a reply's end, and keeps the list it has when such a reload fails", async () => {
      const store = await start();
      const loads = catalogRequests().length;
      expect(store.folderOf("c1")).not.toBeNull();
      expect(catalogRequests().at(-1)?.workingDirectory).toBe(store.folderOf("c1"));
      let reloads = 0;
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(listedAs(`Config ${++reloads}`)));

      globalThis.dispatchEvent(new Event("focus"));
      await Wait.until(() => expect(summary()).toContain("Config 1"));
      expect(catalogRequests().at(-1)?.refresh).toBe(true);

      end(reply("r1", 1, "gpt-config", "low"));
      await Wait.until(() => expect(summary()).toContain("Config 2"));
      expect(catalogRequests().at(-1)?.refresh).toBe(true);

      context.answer(MethodName.ProviderModelCatalog, () => Promise.reject(new Error("no list")));
      globalThis.dispatchEvent(new Event("focus"));
      await Wait.until(() => expect(catalogRequests().length).toBe(loads + 3));
      await store.modelCatalogs.load("codex", "a1", true, store.folderOf("c1"));
      await choose();

      expect(items().some(t => String(t.textContent).includes("Other"))).toBe(true);
      expect(labels()).not.toContain(Resources.modelCatalogUnavailable);
    });
  });

  describe("when no reply can start", () => {
    const quiet = (): HTMLElement | null => root().querySelector<HTMLElement>(".nol-teamrun-composer-unavailable .nol-teamrun-composer-note");
    const hint = (): string | undefined => (quiet() ?? root().querySelector(".nol-teamrun-composer-unavailable nol-field-message"))?.textContent?.trim();
    const hinted = (): Element | null => root().querySelector(".nol-teamrun-composer-unavailable");
    const grok = new ProviderKind("grok", "Grok", false);
    const loggedOut = new Provider("a1", "codex", "Work", "D:\\profiles\\codex", AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null,
      SampleData.timestamp);
    const gpt = [new ProviderModel("gpt-5", "GPT5", "", ["high"], true, null, true)];

    it("says the chosen provider isn't signed in, opens the Providers tab from its Providers button, and clears once the provider signs in", async () => {
      context.answer(MethodName.ProviderList, () => [loggedOut.toJson()]).answer(MethodName.ProviderCheck, () => loggedOut.toJson())
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(gpt, false));
      answering("gpt-5", "high");
      await prepare();
      await render();
      await ready();

      expect(hint()).toBe("Codex isn't signed in. Choose Providers to connect one.");
      expect(root().querySelector(".nol-teamrun-composer-manage")?.textContent?.trim()).toBe("Providers");
      await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-manage")));
      expect(context.openedDocuments.map(t => [t.name, t.instance, t.title])).toEqual([["teamrun.providers", "providers", "Providers"]]);
      expect(context.dialogs).toEqual([]);

      context.emit(EventName.ProviderUpdated, SampleData.provider.toJson());
      await fixture.whenStable();
      expect(hinted()).toBeNull();
    });

    it("keeps a message to a signed-out provider in the box, looks again as the window comes back, and sends it once the provider is signed in", async () => {
      context.answer(MethodName.ProviderList, () => [loggedOut.toJson()]).answer(MethodName.ProviderCheck, () => loggedOut.toJson()).answer(MethodName.MessageSend, () => null)
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(gpt, false));
      answering("gpt-5", "high");
      await prepare();
      await render();
      await ready();
      await Wait.until(() => expect(context.count(MethodName.ProviderCheck)).toBe(1));
      await type("hello");
      await key("Enter");
      const held = [holds(), sendButton()?.disabled, box().value, sent().length];

      context.answer(MethodName.ProviderCheck, () => SampleData.provider.toJson()).answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(gpt, true));
      globalThis.dispatchEvent(new Event("focus"));
      await Wait.until(() => expect([hinted(), holds()]).toEqual([null, ""]));
      const back = [holds(), sendButton()?.disabled, box().value];
      await key("Enter");
      await Wait.until(() => expect(sent()).toHaveLength(1));

      expect([held, back, sent()[0]?.text]).toEqual([[SendHold.SignedOut, true, "hello", 0], ["", false, "hello"], "hello"]);
    });

    it("gives a message sent during the models' read back when the read says the provider is signed out, and says why", async () => {
      const reading = new DeferredResponse();
      context.answer(MethodName.ProviderList, () => [loggedOut.toJson()]).answer(MethodName.ProviderCheck, () => loggedOut.toJson())
        .answer(MethodName.ProviderModelCatalog, () => reading.promise);
      answering("gpt-5", "high");
      await prepare();
      await render();
      await type("hello");
      await key("Enter");
      const during = [box().readOnly, sent().length];

      reading.resolve(SampleData.catalog(gpt, false));
      await Wait.until(() => expect(box().readOnly).toBe(false));

      expect([during, box().value, sent().length, holds(), context.shownNotices(Resources.messageNotSentNotice).map(t => t.text)])
        .toEqual([[true, 0], "hello", 0, SendHold.SignedOut, [Resources.formatProviderNotSignedIn("Codex")]]);
    });

    it("holds a message that names a signed-out teammate alone, and sends one that also names a teammate who can reply", async () => {
      const bob = new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t");
      const zoe = new Teammate("zoe", "Zoe", null, "claude-1", Harness.Provider, null, null, "t", "t");
      context.answer(MethodName.ProviderList, () => [loggedOut.toJson(), providerOf("claude").toJson()]).answer(MethodName.ProviderCheck, () => loggedOut.toJson())
        .answer(MethodName.TeammateList, () => [bob.toJson(), zoe.toJson()])
        .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog(gpt, ProviderListModelsParams.fromJson(t).providerId !== "a1"));
      answering(null, null, "claude-1");
      await prepare();
      await render();
      await ready();
      const before = hint();
      await type("@Bob hello");
      await Wait.until(() => expect(hint()).toBe(Resources.formatProviderNotSignedIn("Codex")));
      await Wait.until(() => expect(holds()).toBe(SendHold.SignedOut));
      const named = holds();
      await type("@Bob @Zoe hello");
      await Wait.until(() => expect(holds()).toBe(""));

      expect([before, named, holds(), hinted()]).toEqual([undefined, SendHold.SignedOut, "", null]);
    });

    it.each([{ title: "lists models it can run", list: SampleData.catalog(gpt, null) }, { title: "says signed in", list: SampleData.catalog(gpt, true) }])(
      "leaves Send on for a provider marked signed out whose own list $title", async ({ list }) => {
        context.answer(MethodName.ProviderList, () => [loggedOut.toJson()]).answer(MethodName.ProviderCheck, () => loggedOut.toJson())
          .answer(MethodName.ProviderModelCatalog, () => list);
        answering("gpt-5", "high");
        await prepare();
        await render();
        await ready();
        await type("hello");

        expect([holds(), sendButton()?.disabled, hinted()]).toEqual(["", false, null]);
      });

    it("turns Send on by itself once a provider that wasn't checked yet is signed in, without the window losing focus, and reads its models again", async () => {
      const unchecked = SampleData.provider.withCheck(AuthStatus.Unknown, null, null, SampleData.timestamp, null);
      const check = new DeferredResponse();
      context.answer(MethodName.ProviderList, () => [unchecked.toJson()]).answer(MethodName.ProviderCheck, () => check.promise)
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(gpt, false));
      answering("gpt-5", "high");
      await prepare();
      await render();
      await ready();
      await type("hello");
      await Wait.until(() => expect(context.count(MethodName.ProviderCheck)).toBe(1));
      const unsure = [holds(), hinted()];
      check.resolve(loggedOut.toJson());
      await Wait.until(() => expect(holds()).toBe(SendHold.SignedOut));
      const loads = context.count(MethodName.ProviderModelCatalog);

      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(gpt, true));
      context.emit(EventName.ProviderUpdated, SampleData.provider.toJson());
      await Wait.until(() => expect([holds(), sendButton()?.disabled]).toEqual(["", false]));
      await Wait.until(() => expect(context.count(MethodName.ProviderModelCatalog)).toBeGreaterThan(loads));

      expect([unsure, hinted(), context.count(MethodName.ProviderCheck)]).toEqual([["", null], null, 1]);
    });

    it("still takes /reset while the provider is signed out", async () => {
      context.answer(MethodName.ProviderList, () => [loggedOut.toJson()]).answer(MethodName.ProviderCheck, () => loggedOut.toJson())
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(gpt, false));
      answering("gpt-5", "high");
      await prepare();
      await render();
      await ready();
      await type("hello");
      const held = holds();
      await type("/reset");

      expect([held, holds()]).toEqual([SendHold.SignedOut, ""]);
    });

    it("says the chosen provider can't list its models, and clears once they load", async () => {
      context.fail(MethodName.ProviderModelCatalog, "not signed in");
      await prepare();
      await render();
      await Wait.until(() => expect(hint()).toBe(Resources.formatProviderModelsUnavailable("Codex")));

      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT5", "", ["high"], true, null, true)]));
      await refreshModels();
      await ready();
      expect(hinted()).toBeNull();
    });

    it.each([{ title: "shows nothing after it when there is one", providers: [SampleData.provider], notice: undefined },
      { title: "asks for one after it when there is none", providers: [], notice: Resources.formatNoProviderYet([], []) }])(
      "asks for no provider while the providers load, with Send off, and $title", async ({ providers, notice }) => {
        const answer = new DeferredResponse();
        context.answer(MethodName.ProviderList, () => answer.promise);
        configure();
        const store = ChatStoreService.of(context);
        await render();
        await Wait.until(() => expect(holds()).toContain(SendHold.NoTeammate));

        expect([store.loaded(), hint()]).toEqual([false, undefined]);

        answer.resolve(providers.map(t => t.toJson()));
        await Wait.until(() => expect(store.loaded()).toBe(true));
        await ready();
        expect(hint()).toBe(notice);
      });

    it.each([SampleData.codex, SampleData.claude, grok])(
      "says $displayName on its provider isn't signed in before a send when its model list says so, and clears once it says signed in", async kind => {
        const models = [new ProviderModel("model", "Model", "", null, true, null, true)];
        context.answer(MethodName.ProviderList, () => [providerOf(kind.id).toJson()])
          .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
          .answer(MethodName.ProviderCheck, () => providerOf(kind.id).withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null).toJson())
          .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(models, false));
        answering(null, null, `${kind.id}-1`);
        await prepare();
        await render();
        await ready();

        await Wait.until(() => expect(hint()).toBe(Resources.formatProviderNotSignedIn(kind.displayName)));
        expect(context.parametersOf(MethodName.ProviderModelCatalog)).toEqual({ kind: kind.id, providerId: `${kind.id}-1`, refresh: false });
        expect(sent()).toEqual([]);

        context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(models, true));
        await refreshModels();
        await ready();
        expect(hinted()).toBeNull();
      });

    describe("with no provider added", () => {
      afterEach(() => AppearanceFixture.reset());

      const start = async (installed: readonly string[], found: readonly string[]): Promise<void> => {
        context.answer(MethodName.ProviderList, () => []).answer(MethodName.TeammateList, () => [])
          .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson(), grok.toJson()])
          .answer(MethodName.ProviderKindInstallationList, () => ["codex", "claude", "grok"].map(t =>
            new ProviderKindInstallation(t, installed.includes(t) ? ProviderKindInstallState.Installed : ProviderKindInstallState.NotInstalled).toJson()))
          .answer(MethodName.ProviderProfileDiscover, () => new ProviderProfileDiscovery(found.map(t =>
            new DiscoveredProfile(t, `/home/me/.${t}`, t, true, AuthStatus.Unknown))).toJson());
        listUnanswered();
        await prepare();
        await render();
        await ready();
      };

      it.each([
        { title: "nothing is found", installed: [], found: [], text: "A chat needs a provider to answer. Add one on the Providers page." },
        { title: "only Grok is found", installed: ["grok"], found: [],
          text: "A chat needs a provider to answer. Found on this computer: Grok. Add one on the Providers page." },
        { title: "Claude Code and Grok are found", installed: ["grok"], found: ["claude", "grok"],
          text: "A chat needs a provider to answer. Found on this computer: Claude Code and Grok. Add one on the Providers page." }
      ])("chooses none for the person and says a provider is needed when $title", async ({ installed, found, text }) => {
        AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
        await start(installed, found);
        await type("hello");

        await Wait.until(() => expect(hint()).toBe(text));
        expect([sendButton()?.disabled, holds()]).toEqual([true, SendHold.NoTeammate]);
        expect(quiet()?.getAttribute("role")).toBe("status");
        expect(root().querySelector("nol-field-message")).toBeNull();
        expect(getComputedStyle(Required.of(quiet())).color).toBe(TokenColor.read("--nol-text-muted", root()));
        expect(root().textContent).not.toContain("Codex");
        expect(summary()).toBe("Model and effort: No provider");
        expect([picker().textContent?.includes("No provider"), picker().disabled]).toEqual([true, true]);
        expect([answerer(), context.count(MethodName.ChatResponderSet)]).toEqual([null, 0]);
        expect(context.parametersOf(MethodName.ProviderProfileDiscover)).toEqual({ kinds: ["codex", "claude", "grok"], checksSignIns: false });
        await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-add-provider")));
        expect(context.openedDocuments.map(t => t.name)).toEqual([Resources.providersDocumentName]);
      });

      it("says an installed kind isn't signed in once a check of its sign-in found none, and only that it was found again when one is signed in", async () => {
        await start(["codex", "grok"], ["claude"]);
        const store = ChatStoreService.of(context);
        const signedAs = (...statuses: readonly AuthStatus[]): FakeWindowPartContext => context.answer(MethodName.ProviderProfileDiscover,
          () => new ProviderProfileDiscovery(statuses.map((t, at) => new DiscoveredProfile("codex", `/home/me/.codex${at}`, "codex", false, t))).toJson());
        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet(["Codex", "Claude Code", "Grok"], [])));

        signedAs();
        await store.discoverProfiles(() => undefined, ["codex", "claude"]);
        await fixture.whenStable();
        expect(hint()).toBe("A chat needs a provider to answer. Found on this computer: Claude Code and Grok. Installed, not signed in: Codex. "
          + "Add one on the Providers page.");

        signedAs(AuthStatus.LoggedOut, AuthStatus.Expired);
        await store.discoverProfiles(() => undefined, ["codex"]);
        await fixture.whenStable();
        expect(hint()).toBe(Resources.formatNoProviderYet(["Claude Code", "Grok"], ["Codex"]));

        signedAs(AuthStatus.LoggedOut, AuthStatus.LoggedIn);
        await store.discoverProfiles(() => undefined, ["codex"]);
        await fixture.whenStable();
        expect(hint()).toBe(Resources.formatNoProviderYet(["Codex", "Claude Code", "Grok"], []));
      });

      it.each([
        { title: "before the search", during: false },
        { title: "until the search is under way", during: true }
      ])("doesn't say a kind isn't signed in when its only provider was in use $title and is removed since, for its sign-in is kept", async ({ during }) => {
        await start(["codex"], []);
        const store = ChatStoreService.of(context);
        const empty = new ProviderProfileDiscovery([]).toJson();
        const answer = new DeferredResponse();
        context.answer(MethodName.ProviderDelete, () => null)
          .answer(MethodName.ProviderProfileDiscover, () => answer.promise);
        context.emit(EventName.ProviderUpdated, SampleData.provider.toJson());
        await Wait.until(() => expect(store.providers().length).toBe(1));

        const search = store.discoverProfiles(() => undefined, ["codex"]);
        if (during)
          await store.removeProvider(SampleData.provider.id);
        answer.resolve(empty);
        await search;
        if (!during)
          await store.removeProvider(SampleData.provider.id);

        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet(["Codex"], [])));
      });

      it("forgets that a kind isn't signed in once a provider of it is added, also after that provider is removed", async () => {
        await start(["codex"], []);
        const store = ChatStoreService.of(context);
        context.answer(MethodName.ProviderDelete, () => null);
        await store.discoverProfiles(() => undefined, ["codex"]);
        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet([], ["Codex"])));

        context.emit(EventName.ProviderUpdated, SampleData.provider.toJson());
        await Wait.until(() => expect(store.providers().length).toBe(1));
        await store.removeProvider(SampleData.provider.id);

        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet(["Codex"], [])));
        await store.discoverProfiles(() => undefined, ["codex"]);
        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet([], ["Codex"])));
      });

      it("doesn't say a kind isn't signed in after a check during which a provider of it was added and removed", async () => {
        await start(["codex"], []);
        const store = ChatStoreService.of(context);
        const answer = new DeferredResponse();
        context.answer(MethodName.ProviderDelete, () => null).answer(MethodName.ProviderProfileDiscover, () => answer.promise);
        const check = store.discoverProfiles(() => undefined, ["codex"]);
        context.emit(EventName.ProviderUpdated, SampleData.provider.toJson());
        await Wait.until(() => expect(store.providers().length).toBe(1));
        await store.removeProvider(SampleData.provider.id);

        answer.resolve(new ProviderProfileDiscovery([]).toJson());
        await check;

        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet(["Codex"], [])));
      });

      it("says a kind was found again once a later search finds a folder of it that the check of its sign-ins didn't see", async () => {
        await start(["codex"], []);
        const store = ChatStoreService.of(context);
        const list = (...folders: readonly string[]): FakeWindowPartContext => context.answer(MethodName.ProviderProfileDiscover, () =>
          new ProviderProfileDiscovery(folders.map(t => new DiscoveredProfile("codex", t, "codex", false, AuthStatus.LoggedOut))).toJson());
        list("/home/me/.codex");
        await store.discoverProfiles(() => undefined, ["codex"]);
        await store.searchFoundKinds();
        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet([], ["Codex"])));

        list("/home/me/.codex", "/home/me/.codex-work");
        await store.searchFoundKinds();

        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet(["Codex"], [])));
      });

      it("only says that a kind was found when TeamRun can't search its sign-ins", async () => {
        await start(["codex", "grok"], []);

        await ChatStoreService.of(context).discoverProfiles(() => undefined, ["codex", "grok"]);

        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet(["Grok"], ["Codex"])));
      });

      it("names only the installed kinds once a later search of this computer fails", async () => {
        await start(["grok"], ["claude"]);
        await Wait.until(() => expect(hint()).toBe(Resources.formatNoProviderYet(["Claude Code", "Grok"], [])));

        context.fail(MethodName.ProviderProfileDiscover, "The folder can't be read.");
        await ChatStoreService.of(context).searchFoundKinds();
        await fixture.whenStable();

        expect(hint()).toBe(Resources.formatNoProviderYet(["Grok"], []));
      });

      it("keeps the newest search's kinds when an older search ends after it", async () => {
        await start([], []);
        await Wait.until(() => expect(context.count(MethodName.ProviderProfileDiscover)).toBe(1));
        const [older, newer] = [new DeferredResponse(), new DeferredResponse()];
        const store = ChatStoreService.of(context);
        context.answer(MethodName.ProviderProfileDiscover, () => older.promise);
        const first = store.searchFoundKinds();
        await Wait.until(() => expect(context.count(MethodName.ProviderProfileDiscover)).toBe(2));
        context.answer(MethodName.ProviderProfileDiscover, () => newer.promise);
        const second = store.searchFoundKinds();
        await Wait.until(() => expect(context.count(MethodName.ProviderProfileDiscover)).toBe(3));

        newer.resolve(new ProviderProfileDiscovery([]).toJson());
        await second;
        older.resolve(new ProviderProfileDiscovery([new DiscoveredProfile("claude", "/home/me/.claude", "claude", true, AuthStatus.Unknown)]).toJson());
        await first;
        await fixture.whenStable();

        expect(hint()).toBe(Resources.formatNoProviderYet([], []));
      });

      it("still says a provider is needed when the search of this computer fails", async () => {
        context.fail(MethodName.ProviderProfileDiscover, "The folder can't be read.");
        context.answer(MethodName.ProviderList, () => []).answer(MethodName.TeammateList, () => []);
        await prepare();
        await render();
        await Wait.until(() => expect(context.count(MethodName.ProviderProfileDiscover)).toBe(1));
        await ready();

        expect(hint()).toBe(Resources.formatNoProviderYet([], []));
      });

      it("names a chat's teammate whose provider is gone without one, and with it again once it's back", async () => {
        const alice = new TeammateFixture(context).alice;
        context.answer(MethodName.ProviderList, () => [])
          .answer(MethodName.ChatList, () => [SampleData.conversation.withResponder(new ChatResponder("alice")).toJson()]);
        await prepare();
        await render();
        await ready();

        expect(summary()).toBe(Resources.formatPicker("Alice · gpt-5 · High"));
        expect(hint()).toBe(Resources.formatNoProviderYet([], []));
        expect(quiet()).toBeNull();

        context.emit(EventName.ProviderUpdated, SampleData.provider.toJson());
        await Wait.until(() => expect(summary()).toContain(`${alice.name} · gpt-5 · High · Codex · Work`));
        expect(hinted()).toBeNull();
      });
    });

    it("offers Add a provider instead of Providers when no provider is added yet, which opens the Providers tab with no dialog", async () => {
      context.answer(MethodName.ProviderList, () => []).answer(MethodName.TeammateList, () => [])
        .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()])
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("model", "Model", "", null, true, null, true)], false))
        .answer(MethodName.ProviderToolList, () => [new ProviderTool("codex", false, null, "curl -fsSL https://chatgpt.com/codex/install.sh | sh").toJson()]);
      await prepare();
      await render();
      await ready();

      expect(root().querySelector(".nol-teamrun-composer-manage")).toBeNull();
      expect(root().querySelector(".nol-teamrun-composer-add-provider")?.textContent?.trim()).toBe(Resources.addAProviderLabel);
      await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-add-provider")));

      expect(context.openedDocuments.map(t => [t.name, t.instance, t.title])).toEqual([["teamrun.providers", "providers", "Providers"]]);
      expect(document.querySelector(".nol-dialog-title")).toBeNull();
    });

    it("reloads a signed-out model list when the window regains focus, and only while it says signed out", async () => {
      const models = [new ProviderModel("model", "Model", "", null, true, null, true)];
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson()])
        .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()])
        .answer(MethodName.ProviderCheck, () => loggedOut.toJson())
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(models, false));
      await prepare();
      await render();
      await ready();
      const loads = context.count(MethodName.ProviderModelCatalog);
      await Wait.until(() => expect(hint()).toBe(Resources.formatProviderNotSignedIn(SampleData.codex.displayName)));

      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(models, true));
      globalThis.dispatchEvent(new Event("focus"));
      await Wait.until(() => expect(context.count(MethodName.ProviderModelCatalog)).toBe(loads + 1));
      await ready();
      await Wait.until(() => expect(hinted()).toBeNull());

      globalThis.dispatchEvent(new Event("focus"));
      await fixture.whenStable();
      await ready();
      expect(context.count(MethodName.ProviderModelCatalog)).toBe(loads + 1);
    });

    it("keeps the settings idle while a focus reload of a signed-out model list runs, with Send off until it says signed in", async () => {
      const models = [new ProviderModel("model", "Model", "", null, true, null, true)];
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson()])
        .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()])
        .answer(MethodName.ProviderCheck, () => loggedOut.toJson())
        .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(models, false));
      await prepare();
      await render();
      await ready();
      await type("hello");
      await Wait.until(() => expect(holds()).toBe(SendHold.SignedOut));
      const loads = context.count(MethodName.ProviderModelCatalog);
      const reload = new DeferredResponse();
      context.answer(MethodName.ProviderModelCatalog, () => reload.promise);

      globalThis.dispatchEvent(new Event("focus"));
      await Wait.until(() => expect(context.count(MethodName.ProviderModelCatalog)).toBe(loads + 1));
      await fixture.whenStable();
      expect([sendButton()?.disabled, holds()]).toEqual([true, SendHold.SignedOut]);
      expect(loading().textContent).toBe("");

      reload.resolve(SampleData.catalog(models, true));
      await Wait.until(() => expect(hinted()).toBeNull());
      expect(sendButton()?.disabled).toBe(false);
    });

    it("shows nothing while the providers load, says so when they can't, and loads them again from Retry", async () => {
      const kinds = new DeferredResponse();
      context.answer(MethodName.ProviderKindList, () => kinds.promise.then(() => {
        throw new Error("offline");
      }));
      configure();
      const store = ChatStoreService.of(context);
      await render();
      expect(hinted()).toBeNull();

      kinds.resolve(null);
      await Wait.until(() => expect(store.kindsFailed()).toBe(true));
      await fixture.whenStable();
      expect(hint()).toBe(Resources.kindsUnavailable);

      context.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()]);
      await click(Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-retry")));
      await Wait.until(() => expect(store.loaded()).toBe(true));
      await fixture.whenStable();
      expect(store.kindsFailed()).toBe(false);
      expect(hinted()).toBeNull();
      expect(document.activeElement).not.toBe(box());
    });

    it("marks Retry disabled while it loads the providers again, keeps the focus on it, asks nothing on a second click, and takes it once they fail again", async () => {
      context.fail(MethodName.ProviderKindList, "offline");
      configure();
      const store = ChatStoreService.of(context);
      await render();
      await Wait.until(() => expect(hint()).toBe(Resources.kindsUnavailable));
      const retry = (): HTMLButtonElement => Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-retry"));
      const kinds = new DeferredResponse();
      context.answer(MethodName.ProviderKindList, () => kinds.promise.then(() => {
        throw new Error("still offline");
      }));
      const asked = context.count(MethodName.ProviderKindList);

      retry().focus();
      await click(retry());
      expect([retry().getAttribute("aria-disabled"), retry().disabled, document.activeElement === retry()]).toEqual(["true", false, true]);
      await click(retry());
      expect(context.count(MethodName.ProviderKindList)).toBe(asked + 1);

      kinds.resolve(null);
      await Wait.until(() => expect(retry().getAttribute("aria-disabled")).toBe("false"));
      expect(store.kindsFailed()).toBe(true);
      expect(document.activeElement).toBe(retry());
      expect(context.count(MethodName.ProviderKindList)).toBe(asked + 1);
    });

    it("moves the focus from Retry to the message field once the providers load and its row goes", async () => {
      context.fail(MethodName.ProviderKindList, "offline");
      configure();
      const store = ChatStoreService.of(context);
      await render();
      await Wait.until(() => expect(hint()).toBe(Resources.kindsUnavailable));
      context.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()]);
      const retry = Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-retry"));

      retry.focus();
      await click(retry);
      await Wait.until(() => expect(store.kindsFailed()).toBe(false));
      await fixture.whenStable();

      expect(retry.isConnected).toBe(false);
      expect(document.activeElement).toBe(box());
    });

    it("leaves the focus where the person moved it while Retry's load ran, once the providers load and its row goes", async () => {
      context.fail(MethodName.ProviderKindList, "offline");
      configure();
      const store = ChatStoreService.of(context);
      await render();
      await Wait.until(() => expect(hint()).toBe(Resources.kindsUnavailable));
      const kinds = new DeferredResponse();
      context.answer(MethodName.ProviderKindList, () => kinds.promise.then(() => [SampleData.codex.toJson()]));
      const retry = Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-retry"));
      const elsewhere = document.body.appendChild(document.createElement("button"));
      onTestFinished(() => elsewhere.remove());

      retry.focus();
      await click(retry);
      elsewhere.focus();
      kinds.resolve(null);
      await Wait.until(() => expect(store.kindsFailed()).toBe(false));
      await fixture.whenStable();

      expect(retry.isConnected).toBe(false);
      expect(document.activeElement).toBe(elsewhere);
    });

    it("moves the focus from Retry to the message field when a load Retry didn't start makes its row go", async () => {
      context.fail(MethodName.ProviderKindList, "offline");
      configure();
      const store = ChatStoreService.of(context);
      await render();
      await Wait.until(() => expect(hint()).toBe(Resources.kindsUnavailable));
      context.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson()]);
      const retry = Required.of(root().querySelector<HTMLButtonElement>(".nol-teamrun-composer-retry"));

      retry.focus();
      await store.initialize();
      await fixture.whenStable();

      expect(retry.isConnected).toBe(false);
      expect(document.activeElement).toBe(box());
    });

    it("marks every chat's Retry disabled while one of them loads the window's providers again", async () => {
      context.fail(MethodName.ProviderKindList, "offline");
      configure();
      const store = ChatStoreService.of(context);
      await render();
      const other = TestBed.createComponent(ComposerComponent);
      other.componentRef.setInput("conversationId", "c2");
      await other.whenStable();
      await Wait.until(() => expect(hint()).toBe(Resources.kindsUnavailable));
      const retryOf = (target: ComponentFixture<ComposerComponent>): HTMLButtonElement =>
        Required.of(PartReads.elementOf(target.nativeElement).querySelector<HTMLButtonElement>(".nol-teamrun-composer-retry"));
      const kinds = new DeferredResponse();
      context.answer(MethodName.ProviderKindList, () => kinds.promise.then(() => {
        throw new Error("still offline");
      }));
      const asked = context.count(MethodName.ProviderKindList);

      await click(retryOf(fixture));
      await other.whenStable();
      expect([retryOf(fixture), retryOf(other)].map(t => t.getAttribute("aria-disabled"))).toEqual(["true", "true"]);
      retryOf(other).click();
      expect(context.count(MethodName.ProviderKindList)).toBe(asked + 1);

      kinds.resolve(null);
      await Wait.until(() => expect(retryOf(fixture).getAttribute("aria-disabled")).toBe("false"));
      await other.whenStable();
      expect(store.kindsFailed()).toBe(true);
      expect(retryOf(other).getAttribute("aria-disabled")).toBe("false");
    });
  });

  describe.each(ThemeCase.every)("in $look", ({ mode, forcedColors }) => {
    const space = (step: number): number => AppearanceFixture.measureLook(`space-${step}`);
    const avatarGap = (): number => space(3);
    const columnSide = (): number => avatarGap() * 2 + AppearanceFixture.measureLook("avatar");
    const wideFrom = 34;
    const boxSide = (width: number): number => width < AppearanceFixture.toPixels(wideFrom) ? avatarGap() : columnSide();
    const centred = (width: number): number => Math.max(boxSide(width), (width - AppearanceFixture.toPixels(Resources.columnWidth)) / 2);
    const usage = (id: string, teammateId: string | null, teammateName: string | null, used: number, providerId: string = "a1"): Message => new Message(id, "c1", Number(id.slice(1)), MessageAuthor.Provider,
      "m1", MessageStatus.Completed, [], new Provenance(providerId, SampleData.provenance.requested, SampleData.provenance.observed, "s1", false, null, null,
        new ReplyUsage(1, 2, null, new ContextUsage(used, 100, null))), SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammateId, teammateName);
    const border = (): number => AppearanceFixture.measureLook("border-width");
    const box = (target: Element): DOMRect => target.getBoundingClientRect();
    const part = (selector: string, within: ParentNode = root()): HTMLElement => Required.of(within.querySelector<HTMLElement>(selector));
    const card = (): HTMLElement => part(".nol-teamrun-composer-card");
    const field = (): HTMLTextAreaElement => Required.of(root().querySelector<HTMLTextAreaElement>(".nol-teamrun-composer-text"));
    const lineHeight = (): number => Number.parseFloat(getComputedStyle(field()).lineHeight);
    const lines = (count: number): string => Array.from({ length: count }, (_, index) => `line ${index}`).join("\n");
    const colorOf = (token: string): string => {
      const probe = document.body.appendChild(document.createElement("div"));
      probe.style.color = `var(--nol-${token})`;
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };
    const show = async (): Promise<void> => {
      await prepare();
      await render();
      await ready();
    };
    const paintedSelection = async (): Promise<PaintedSelection> => {
      const image = new Image();
      image.src = `data:image/png;base64,${await page.screenshot({ element: field(), save: false })}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const drawing = Required.of(canvas.getContext("2d"));
      drawing.drawImage(image, 0, 0);
      const { data } = drawing.getImageData(0, 0, image.width, image.height);
      const inset = Math.ceil(2 * image.width / box(field()).width);
      const pixels: Pixel[] = [];
      for (let y = inset; y < image.height - inset; y++)
        for (let x = inset; x < image.width - inset; x++) {
          const index = (y * image.width + x) * 4;
          pixels.push(new Pixel(x, y, `rgb(${data[index]}, ${data[index + 1]}, ${data[index + 2]})`));
        }
      const counts = (within: readonly Pixel[]): ColorCount[] => {
        const found = new Map<string, number>();
        for (const pixel of within)
          found.set(pixel.color, (found.get(pixel.color) ?? 0) + 1);
        return [...found.keys()].map(t => new ColorCount(t, found.get(t) ?? 0)).sort((t, u) => u.count - t.count);
      };
      const band = counts(pixels)[1]?.color ?? String.empty;
      const rows = new Map<number, PixelSpan>();
      for (const pixel of pixels.filter(t => t.color === band))
        rows.set(pixel.y, new PixelSpan(Math.min(rows.get(pixel.y)?.start ?? pixel.x, pixel.x), Math.max(rows.get(pixel.y)?.end ?? pixel.x, pixel.x)));
      const text = counts(pixels.filter(t => t.x >= (rows.get(t.y)?.start ?? Infinity) && t.x <= (rows.get(t.y)?.end ?? -Infinity))).filter(t => t.count >= 5)
        .map(t => t.color).sort((t, u) => AppearanceFixture.contrast(u, band) - AppearanceFixture.contrast(t, band))[0] ?? String.empty;
      return new PaintedSelection(band, text);
    };

    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("names Stop Stopping… in its label and tooltip while its cancel runs, without changing its size or moving the composer", async () => {
      const cancel = new DeferredResponse();
      context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson())
        .answer(MethodName.RunningRepliesStop, async () => {
          await cancel.promise;
          return [];
        });
      await show();
      await type("ship it");
      await send();
      const stop = (): HTMLButtonElement => PartReads.buttonOf(root().querySelector(".nol-teamrun-composer-stop"));
      await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).not.toBeNull());
      const tooltip = (): string => fixture.debugElement.query(By.css(".nol-teamrun-composer-stop")).injector.get(TooltipDirective).text();
      const stopBefore = box(stop());
      const cardBefore = box(card());
      const idle = [stop().getAttribute("aria-label"), tooltip()];

      await click(stop());
      fixture.detectChanges();

      expect([idle, [stop().getAttribute("aria-label"), tooltip(), stop().disabled]])
        .toEqual([[Resources.stopLabel, Resources.stopLabel], [Resources.stoppingLabel, Resources.stoppingLabel, true]]);
      expectSameRect(box(stop()), stopBefore);
      expectSameRect(box(card()), cardBefore);
      cancel.resolve(null);
      await Wait.until(() => expect(stop().disabled).toBe(false));
      expect(stop().getAttribute("aria-label")).toBe(Resources.stopLabel);
    });

    it.each([
      new HintCase("Providers", ".nol-teamrun-composer-manage", MethodName.ProviderModelCatalog),
      new HintCase("Retry", ".nol-teamrun-composer-retry", MethodName.ProviderKindList)
    ])("puts the hint with $hint above the field, its text at the field's text start, level with its action at the field's end", async ({ action: selector, method }) => {
      context.fail(method, "not signed in");
      if (method === MethodName.ProviderKindList) {
        configure();
        ChatStoreService.of(context);
        await render();
      }
      else
        await show();
      await Wait.until(() => expect(root().querySelector(`.nol-teamrun-composer-unavailable ${selector}`)).not.toBeNull());
      await fixture.whenStable();
      const message = part(".nol-teamrun-composer-unavailable nol-field-message");
      const shown = box(message);
      const action = box(part(selector));
      const text = box(field());
      const padding = Number.parseFloat(getComputedStyle(field()).paddingInlineStart);
      const baselineOf = (element: Element): number => {
        const walker = document
          .createTreeWalker(element, NodeFilter.SHOW_TEXT, t => Required.of(t.textContent).trim() === "" ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT);
        const text = Required.of(walker.nextNode());
        const probe = Required.of(text.parentNode).insertBefore(document.createElement("span"), text);
        probe.style.display = "inline-block";
        const baseline = probe.getBoundingClientRect().bottom;
        probe.remove();
        return baseline;
      };

      AppearanceFixture.expectPixels(padding, space(1));
      AppearanceFixture.expectPixels(shown.left, text.left + padding);
      AppearanceFixture.expectPixels(text.right - Number.parseFloat(getComputedStyle(field()).paddingInlineEnd) - action.right, 0);
      expect(action.left - shown.right).toBeGreaterThanOrEqual(space(2) - 0.5);
      AppearanceFixture.expectPixels(baselineOf(part(selector)), baselineOf(message));
      expect(text.top + Number.parseFloat(getComputedStyle(field()).paddingTop) - Math.max(shown.bottom, action.bottom)).toBeGreaterThanOrEqual(space(2) - 0.5);
      expect(getComputedStyle(message).color).not.toBe(getComputedStyle(card()).backgroundColor);
    });

    const startRefused = async (): Promise<void> => {
      context.answer(MethodName.ProviderKindList, () => [refusing.toJson(), SampleData.claude.toJson()]);
      withPlanMode();
      answerPlanFirst();
      answering("gpt-5");
      await prepare();
      await render();
      await ready();
    };
    const expectAbove = (row: HTMLElement): void => {
      const tip = box(shownTooltip());
      const anchor = box(row);
      AppearanceFixture.expectPixels(anchor.top - tip.bottom, space(2));
      AppearanceFixture.expectPixels((tip.left + tip.right) / 2, (anchor.left + anchor.right) / 2);
      expect([tip.left >= 0, tip.top >= 0, tip.right <= window.innerWidth, tip.bottom <= window.innerHeight]).toEqual([true, true, true, true]);
      expect(shownTooltip().scrollWidth).toBeLessThanOrEqual(shownTooltip().clientWidth);
    };

    it("shows a refused column's reason whole as its row, at the Model rows' text start and height", async () => {
      await startRefused();
      await click(picker());
      const effort = Required.of(rowsOf("efforts")[0]);
      const model = Required.of(rowsOf("models")[0]);
      const label = (row: HTMLElement): DOMRect => box(part(".nol-menu-item-label", row));

      expect(labelOf(effort)).toBe("Codex can't change effort: its models each have one fixed setting.");
      expect(part(".nol-menu-item-label", effort).scrollWidth).toBeLessThanOrEqual(part(".nol-menu-item-label", effort).clientWidth);
      expect(label(effort).left - box(effort).left).toBeCloseTo(label(model).left - box(model).left, 0);
      AppearanceFixture.expectPixels(box(effort).height, box(model).height);
      await close();
    });

    it("shows the check mark of a configured level the model doesn't list, on its disabled row, at the listed rows' check column and centred in its row", async () => {
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
        new ProviderModel("gpt-5-mini", "GPT-5 Mini", "", ["low", "medium"], true, null, true, "medium", { xhigh: "Extra high" }, [], null, null, null, "xhigh")]));
      answering("gpt-5-mini");
      await prepare();
      await render();
      await ready();
      await click(picker());
      const unlisted = Required.of(rowsOf("efforts")[0]);
      const listed = Required.of(rowsOf("efforts")[1]);
      const check = (row: HTMLElement): HTMLElement => part(".nol-menu-item-check", row);
      const color = getComputedStyle(check(unlisted)).color;

      expect([labelOf(unlisted), unlisted.getAttribute("aria-checked"), unlisted.getAttribute("aria-disabled")])
        .toEqual([Resources.formatUnlisted("Extra high"), "true", "true"]);
      expect([getComputedStyle(check(unlisted)).visibility, box(check(unlisted)).width > 0]).toEqual(["visible", true]);
      expect(AppearanceFixture.contrast(color, colorOf("menu")), `the mark ${color}`).toBeGreaterThan(1);
      AppearanceFixture.expectPixels(box(check(unlisted)).right, box(check(listed)).right);
      AppearanceFixture.expectPixels((box(check(unlisted)).top + box(check(unlisted)).bottom) / 2, (box(unlisted).top + box(unlisted).bottom) / 2);
      AppearanceFixture.expectPixels(box(unlisted).height, box(listed).height);
      await close();
    });

    it("shows Plan first's reason whole in a tooltip centred above the permissions menu's last row and inside the window", async () => {
      await startRefused();
      await click(access());
      const row = shownPlanFirstRow();

      await userEvent.hover(row);
      await Wait.until(() => expect(tooltipParts()).toEqual(["Codex can't plan first: it has no plan mode.", Resources.planFirstDescription]));
      expectAbove(row);
      await userEvent.unhover(row);
    });

    it("paints its selected text, from inside a mention on into the plain text after it, in the theme's selection colours, or at least 4.5:1 on the system's band under forced colours", async () => {
      new TeammateFixture(context);
      await show();
      await type("thank you. @Al");
      await Wait.until(() => expect(names()).toEqual(["Alice"]));
      await key("Enter");
      await type(`${field().value}will look at it later today`);
      field().focus();
      field().setSelectionRange(field().value.indexOf("lice"), field().value.length);
      await fixture.whenStable();

      const { band, text } = await paintedSelection();

      expect(root().querySelectorAll(".nol-mention-chip")).toHaveLength(1);
      if (forcedColors !== "active")
        expect([band, text]).toEqual([AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-selection"),
          AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-selection-foreground")]);
      else
        expect(AppearanceFixture.contrast(text, band), `the selected text ${text} on the band ${band}`).toBeGreaterThanOrEqual(4.5);
    });

    it("frames the field and bar in a card with no stroke at rest, centred at most 55rem wide inside the composer's insets", async () => {
      await show();
      const form = box(part("form"));
      const frame = box(card());
      const text = box(field());
      const bar = box(part(".nol-teamrun-composer-bar"));
      const style = getComputedStyle(card());

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      AppearanceFixture.expectPixels(frame.left - form.left, centred(form.width));
      AppearanceFixture.expectPixels(form.right - frame.right, frame.left - form.left);
      AppearanceFixture.expectPixels(frame.top - form.top, space(4));
      AppearanceFixture.expectPixels(form.bottom - frame.bottom, space(6));
      AppearanceFixture.expectPixels(Number.parseFloat(style.borderTopWidth), border());
      expect(forcedColors === "active" || style.borderTopColor === "rgba(0, 0, 0, 0)").toBe(true);
      AppearanceFixture.expectPixels(Number.parseFloat(style.borderTopLeftRadius), AppearanceFixture.measureLook("radius-medium"));
      AppearanceFixture.expectPixels(text.left - frame.left, space(3) + border());
      AppearanceFixture.expectPixels(frame.right - text.right, border());
      AppearanceFixture.expectPixels(text.top - frame.top, border());
      AppearanceFixture.expectPixels(bar.top - text.bottom, space(2));
      AppearanceFixture.expectPixels(frame.bottom - bar.bottom, space(2) + border());
      expect(getComputedStyle(field()).borderTopStyle).toBe("none");
    });

    it("insets the card in a panel a space-3 from the sides and bottom and a space-4 from the top, wide and narrow alike", async () => {
      await prepare();
      await render();
      fixture.componentRef.setInput("inPanel", true);
      await fixture.whenStable();
      await ready();
      const expectInsets = (): void => {
        const form = box(part("form"));
        const frame = box(card());
        AppearanceFixture.expectPixels(frame.left - form.left, space(3));
        AppearanceFixture.expectPixels(form.right - frame.right, space(3));
        AppearanceFixture.expectPixels(frame.top - form.top, space(4));
        AppearanceFixture.expectPixels(form.bottom - frame.bottom, space(3));
      };

      root().style.width = "40rem";
      expectInsets();
      root().style.width = "13.75rem";
      expectInsets();
    });

    it("grows the field with its text from two lines to ten, then scrolls", async () => {
      await show();
      const lineCount = (): number => (box(field()).height - space(3)) / lineHeight();
      expect(lineCount()).toBeCloseTo(2, 2);

      await type(lines(4));
      expect(lineCount()).toBeCloseTo(4, 2);
      await type(lines(15));

      expect(lineCount()).toBeCloseTo(10, 2);
      expect(field().scrollHeight).toBeGreaterThan(field().clientHeight);
      expect(getComputedStyle(field()).resize).toBe("none");
    });

    it.each(["ltr", "rtl"])("scrolls the field from the card's top and end edges in %s, inside its border, with its text a padding inside where the card's padding put it", async direction => {
      await show();
      root().dir = direction;
      await type(lines(15));
      const frame = box(card());
      const text = box(field());
      const style = getComputedStyle(field());
      const start = direction === "rtl" ? frame.right - text.right : text.left - frame.left;
      const end = direction === "rtl" ? text.left - frame.left : frame.right - text.right;

      expect(field().scrollHeight).toBeGreaterThan(field().clientHeight);
      AppearanceFixture.expectPixels(text.top - frame.top, border());
      AppearanceFixture.expectPixels(end, border());
      AppearanceFixture.expectPixels(start + Number.parseFloat(style.paddingInlineStart), space(3) + border() + space(1));
      AppearanceFixture.expectPixels(Number.parseFloat(style.paddingTop), space(3));
      AppearanceFixture.expectPixels(Number.parseFloat(style.paddingInlineEnd), space(3) + space(1));
      AppearanceFixture.expectPixels(Number.parseFloat(style.paddingInlineStart), space(1));
      AppearanceFixture.expectPixels(Number.parseFloat(style.borderStartEndRadius), AppearanceFixture.measureLook("radius-medium") - border());
    });

    it.each(["ltr", "rtl"])("scrolls the field from under the attachments and the card's end edge in %s when an attachment is above it, its text a gap below them, which stay on top", async direction => {
      await show();
      root().dir = direction;
      await pick([imageFile("image.png")]);
      await Wait.changed(() => expect(previews()).toHaveLength(1));
      const frame = box(card());
      const text = box(field());
      const style = getComputedStyle(field());
      const attachments = part(".nol-teamrun-composer-attachments");
      const above = box(attachments);
      const preview = box(Required.of(previews()[0]));

      AppearanceFixture.expectPixels(text.top + Number.parseFloat(style.paddingTop) - above.bottom, space(2));
      AppearanceFixture.expectPixels(above.bottom - text.top, space(3) - space(2));
      expect(attachments.contains(document.elementFromPoint(preview.left + preview.width / 2, above.bottom - (space(3) - space(2)) / 2))).toBe(true);
      AppearanceFixture.expectPixels(direction === "rtl" ? text.left - frame.left : frame.right - text.right, border());
      AppearanceFixture.expectPixels(Number.parseFloat(style.paddingTop), space(3));
      AppearanceFixture.expectPixels(Number.parseFloat(style.paddingInlineEnd), space(3) + space(1));
    });

    it("keeps a mention's chip on its text as an attachment comes above the field and goes", async () => {
      new TeammateFixture(context);
      await show();
      await type("Ask @Ali");
      await Wait.until(() => expect(names()).toContain("Alice"));
      await key("Enter");
      const offset = (): number => box(part(".nol-mention-chip")).top - box(field()).top - Number.parseFloat(getComputedStyle(field()).paddingTop);
      const attached = (): number => root().querySelectorAll(".nol-teamrun-composer-attachment").length;
      const alone = offset();

      await pick([sized("notes.txt", 4, "text/plain")]);
      await Wait.until(() => expect(attached()).toBe(1));
      await fixture.whenStable();
      const below = offset();
      await click(part(".nol-teamrun-composer-remove"));
      await Wait.until(() => expect(attached()).toBe(0));
      await fixture.whenStable();

      expect(root().querySelectorAll(".nol-mention-chip")).toHaveLength(1);
      AppearanceFixture.expectPixels(below, alone);
      AppearanceFixture.expectPixels(offset(), alone);
    });

    it("marks the card while the field has focus", async () => {
      await show();

      field().focus();
      await fixture.whenStable();

      if (forcedColors === "active")
        expect(getComputedStyle(card()).outlineStyle).toBe("solid");
      else
        expect(getComputedStyle(card()).borderTopColor).toBe(colorOf("accent"));
    });

    it("sets the context gauge after the bar's free space, a quarter step before the picker and level with it", async () => {
      context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage,
        new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed, [],
          new Provenance("a1", SampleData.provenance.requested, SampleData.provenance.observed, "s1", false, null, null,
            new ReplyUsage(1, 2, null, new ContextUsage(50, 100, null))), SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], "alice", "Alice")], false, false)
        .toJson());
      await show();
      const gauge = box(part(".nol-teamrun-composer-context"));
      const access = box(part(".nol-teamrun-composer-access"));
      const middle = (rect: DOMRect): number => rect.top + rect.height / 2;

      AppearanceFixture.expectPixels(box(picker()).left - gauge.right, space(1));
      expect(gauge.left - access.right).toBeGreaterThan(space(1));
      AppearanceFixture.expectPixels(middle(gauge), middle(box(picker())));
      expect(gauge.height).toBeLessThanOrEqual(box(picker()).height + 0.5);
    });

    it("keeps the whole context gauge as the model, the effort or the responder changes", async () => {
      context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, usage("m2", "bob", "Bob", 5), usage("m3", "alice", "Alice", 40)], false, false).toJson())
        .answer(MethodName.MessageSend, answered);
      new TeammateFixture(context);
      await prepare();
      await answerBy("bob");
      await render();
      root().style.display = "block";
      root().style.width = "28rem";
      await ready();
      const whole = async (step: string, figure: string): Promise<void> => {
        await fixture.whenStable();
        const gauge = part(".nol-teamrun-composer-context");
        const meter = part("[role='meter']", gauge);
        const text = part(".nol-teamrun-context-text", gauge);
        expect([step, meter.textContent?.trim(), meter.scrollWidth <= meter.clientWidth, text.scrollWidth <= text.clientWidth])
          .toEqual([step, figure, true, true]);
        expect(box(picker()).left).toBeGreaterThanOrEqual(box(gauge).right + space(1) - 0.5);
      };

      await whole("Bob", "Context 5%");
      await choose("gpt-5-mini");
      await Wait.until(() => expect(chatSettings()).toHaveLength(1));
      await whole("Bob's model", "Context 5%");
      await choose("Medium");
      await Wait.until(() => expect(chatSettings()).toHaveLength(2));
      await whole("Bob's effort", "Context 5%");
      await answerAs("Alice");
      await whole("Alice", "Context 40%");
      await choose("gpt-5-mini");
      await Wait.until(() => expect(chatSettings()).toHaveLength(3));
      await whole("Alice's model", "Context 40%");
      await choose("Medium");
      await Wait.until(() => expect(chatSettings()).toHaveLength(4));
      await whole("Alice's effort", "Context 40%");
    });

    const geometries = [new GeometryCase("the fixture theme's", FixtureTheme.theme), new GeometryCase("the default theme's", DefaultTheme.theme)];

    describe.each(geometries)("the picker with $geometry geometry", ({ theme }) => {
      const look = (name: string): number => AppearanceFixture.measureLook(name);
      const open = async (teammates: TeammateFixture, teammateId: string = "alice"): Promise<void> => {
        teammates.members = teammates.teammates.map(t => new ChatMember("c1", t.id, "t", null, false));
        await prepare();
        await answerBy(teammateId);
        await render();
        await choose();
      };
      const textStart = (row: HTMLElement): number => box(part(".nol-menu-item-label", row)).left - box(row).left;

      beforeEach(() => AppearanceFixture.apply(theme, mode));

      it("sets the Effort column beside the Model column, their labels and first rows level, each row's text a menu inset and padding inside it", async () => {
        await open(new TeammateFixture(context));
        const models = part(".nol-teamrun-composer-models", document);
        const efforts = part(".nol-teamrun-composer-efforts", document);
        const model = Required.of(rowsOf("models")[0]);
        const effort = Required.of(rowsOf("efforts")[0]);

        expect(box(efforts).left).toBeGreaterThanOrEqual(box(models).right - 0.5);
        AppearanceFixture.expectPixels(box(part(".nol-menu-label", efforts)).top, box(part(".nol-menu-label", models)).top);
        AppearanceFixture.expectPixels(box(effort).top, box(model).top);
        AppearanceFixture.expectPixels(box(effort).height, box(model).height);
        for (const row of [model, effort])
          AppearanceFixture.expectPixels(textStart(row), look("menu-item-inset") + look("menu-item-padding"));
        expect(box(part("nol-menu", document)).right).toBeLessThanOrEqual(window.innerWidth + 0.5);
      });

      it("sets the Speed column under Effort at its text start, and its note as a row under the speeds", async () => {
        context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
          new ProviderModel("gpt-5", "gpt-5", "", ["medium", "high"], true, null, true, null, {}, [new ProviderSpeed("standard", "Standard"), new ProviderSpeed("fast", "Fast")],
            "standard")]));
        await open(new TeammateFixture(context));
        await click(item("Fast"));
        if (!Object.isNull(document.querySelector("nol-menu")))
          await close();
        const reply = new Message("r9", "c1", 9, MessageAuthor.Provider, "m1", MessageStatus.Running, [], new Provenance("a1",
          new RequestedSettings("codex", "gpt-5", "high", "fast"), new ObservedSettings("codex", "gpt-5", "high", null, false, null, "cooldown"), "s1", false),
          SampleData.timestamp, SampleData.timestamp, null, [], "alice", "Alice");
        context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());
        await reopen();
        const efforts = part(".nol-teamrun-composer-efforts", document);
        const speeds = part(".nol-teamrun-composer-speeds", document);
        const effort = Required.of(rowsOf("efforts").at(-1));
        const speed = Required.of(rowsOf("speeds")[0]);
        const note = part(".nol-teamrun-speed-note", document);

        expect(box(speeds).top).toBeGreaterThanOrEqual(box(efforts).bottom - 0.5);
        AppearanceFixture.expectPixels(box(speeds).left, box(efforts).left);
        AppearanceFixture.expectPixels(box(part(".nol-menu-item-label", speed)).left, box(part(".nol-menu-item-label", effort)).left);
        expect(box(note).top).toBeGreaterThanOrEqual(box(Required.of(rowsOf("speeds").at(-2))).bottom - 0.5);
        AppearanceFixture.expectPixels(box(part(".nol-menu-item-label", note)).left, box(part(".nol-menu-item-label", speed)).left);
        expect(box(part(".nol-menu-item-label", note)).right).toBeLessThanOrEqual(box(part("nol-menu", document)).right + 0.5);
      });

      it("says why a model can't be chosen on its own disabled row, at the other models' text start and height", async () => {
        context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-6 Sol", "", ["medium"], true, null, true),
          new ProviderModel("terra", "GPT-6 Terra", "", ["medium"], false, null, true, null, {}, [], null, null, "needs Codex 0.167")]));
        await open(new TeammateFixture(context));
        const sol = item("GPT-6 Sol");
        const terra = item(Resources.formatModelUnavailable("GPT-6 Terra", "needs Codex 0.167"));

        expect([terra.getAttribute("aria-disabled"), terra.getAttribute("aria-checked"), terra.classList.contains("nol-teamrun-unavailable-model")])
          .toEqual(["true", "false", true]);
        AppearanceFixture.expectPixels(textStart(terra), textStart(sol));
        AppearanceFixture.expectPixels(box(terra).height, box(sol).height);
        await click(terra);
        expect([chosen()?.model, document.querySelectorAll("nol-menu").length]).toEqual(["gpt-5", 1]);
      });

      it("puts a named teammate's scope line under the columns at their text start, then Make it its default, then the provider, Edit and Choose who answers rows", async () => {
        await open(new TeammateFixture(context), "alice");
        const model = Required.of(rowsOf("models").at(-1));
        const scope = part(".nol-teamrun-composer-scope", document);
        const make = item(Resources.formatMakeDefault("Alice"));
        const provider = providerRow();
        const edit = item(Resources.formatEditTeammate("@Alice"));
        const without = item(Resources.chooseResponderLabel);

        expect(box(scope).top).toBeGreaterThanOrEqual(Math.max(box(model).bottom, box(Required.of(rowsOf("efforts").at(-1))).bottom) - 0.5);
        AppearanceFixture.expectPixels(box(scope).left + Number.parseFloat(getComputedStyle(scope).paddingInlineStart), box(part(".nol-menu-item-label", model)).left);
        expect(getComputedStyle(scope).color).toBe(colorOf("text-muted"));
        const column = [scope, make, provider, edit, without];
        for (let index = 1; index < column.length; index++)
          expect(box(Required.of(column[index])).top).toBeGreaterThanOrEqual(box(Required.of(column[index - 1])).bottom - 0.5);
        for (const row of [make, provider, edit, without])
          AppearanceFixture.expectPixels(box(part(".nol-menu-item-label", row)).left, box(part(".nol-menu-item-label", model)).left);
        expect(part(".nol-menu-item-chevron", provider)).not.toBeNull();
      });
    });

    describe("narrowed down to a chat's 13.75rem minimum", () => {
      const levelOf = (): number => [picker().classList.contains("nol-teamrun-composer-folded"),
        part("[role='meter']").classList.contains("nol-teamrun-context-text-only"), access().classList.contains("nol-teamrun-composer-folded"),
        part(".nol-teamrun-composer-context").classList.contains("nol-teamrun-composer-folded"), access().classList.contains("nol-teamrun-composer-in-menu")]
        .filter(Boolean).length;
      const observed = (element: Element): Promise<void> => new Promise(resolve => {
        const watcher = new ResizeObserver(() => {
          watcher.disconnect();
          requestAnimationFrame(() => resolve());
        });
        watcher.observe(element);
      });
      const resize = async (rem: number, signal: AbortSignal | null = null): Promise<void> => {
        signal?.throwIfAborted();
        const level = levelOf();
        root().style.width = `${rem}rem`;
        await observed(root());
        await fixture.whenStable();
        if (levelOf() !== level) {
          await observed(part(".nol-teamrun-composer-bar > button"));
          await fixture.whenStable();
        }
        signal?.throwIfAborted();
      };
      const inside = (inner: Element, outer: Element): boolean => box(inner).left >= box(outer).left - 0.5 && box(inner).right <= box(outer).right + 0.5;
      const edges = (element: Element): number => Number.parseFloat(getComputedStyle(element).paddingInlineStart) + Number.parseFloat(getComputedStyle(element).paddingInlineEnd)
        + Number.parseFloat(getComputedStyle(element).borderInlineStartWidth) + Number.parseFloat(getComputedStyle(element).borderInlineEndWidth);
      const open = async (used: number = 100, mode: string | null = null, planFirst: boolean = false, providerId: string = "a1",
        listed: readonly ProviderMode[] = modes): Promise<ChatStoreService> => {
        context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, usage("m2", "alice", "Alice", used, providerId)], false, false).toJson());
        context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(["gpt-5", "gpt-5-mini"].map((id, index) => new ProviderModel(id, id, "Fixture", ["medium", "high"],
          index === 0, null, true)), true, false, null, false, planFirst ? [...listed, new ProviderMode("plan", "Plan", "Reads files and plans, and changes nothing.", false, true)] : listed,
          "auto", false, planFirst ? "plan" : null));
        if (planFirst)
          listPlanFirst(() => true);
        answering("gpt-5", "high", providerId, null, mode);
        const store = await prepare();
        await render();
        root().style.display = "block";
        await ready();
        return store;
      };
      const unfoldedNeeds = (): number[] => {
        const bar = part(".nol-teamrun-composer-bar");
        const gauge = part(".nol-teamrun-composer-context");
        const ends = box(part("button", bar)).width + box(Required.of(sendButton())).width;
        const accessMinimum = Number.parseFloat(getComputedStyle(access()).minWidth);
        const pickerShort = box(picker()).width - box(part(".nol-teamrun-composer-label", picker())).width + box(part(".nol-teamrun-composer-short", picker())).width;
        const chrome = box(card()).width - box(bar).width;
        const held = ends + box(access()).width + box(picker()).width + box(gauge).width + space(1) * 5 + chrome;
        const short = ends + accessMinimum + pickerShort + space(1) * 5 + chrome;
        const figure = box(part(".nol-teamrun-context-text", gauge)).width + space(1);
        const glyphAlone = short - accessMinimum + AppearanceFixture.measureLook("icon") + edges(access());
        const shortLabel = box(part(".nol-teamrun-composer-short", picker())).width;
        const shortest = Math.min(pickerShort,
          pickerShort - shortLabel + ComposerBar.shortestName * Number.parseFloat(getComputedStyle(part(".nol-teamrun-composer-summary", picker())).fontSize));
        const stepsAside = AppearanceFixture.toPixels(1 / 8);
        const rem = (card: number): number => (card + boxSide(card + avatarGap() * 2 + stepsAside) * 2) / AppearanceFixture.toPixels(1);
        return [rem(held), rem(short + box(gauge).width), rem(short + figure), rem(glyphAlone + figure), rem(glyphAlone - pickerShort + shortest - space(1))];
      };

      it("folds for Stop as soon as a reply starts and back once it ends, so the bar never overflows and the permissions keep their label while it runs", async ({ signal }) => {
        context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson());
        await open();
        await resize(64, signal);
        await resize(Required.of(unfoldedNeeds()[ComposerBar.unfolded]) + 1 / 16, signal);
        const fits = (): boolean[] => {
          const bar = part(".nol-teamrun-composer-bar");
          const label = part(".nol-teamrun-composer-label", access());
          const shown = [...bar.children].filter(t => !t.classList.contains("nol-teamrun-composer-space") && getComputedStyle(t).display !== "none"
            && getComputedStyle(t).visibility === "visible");
          return [shown.every(t => inside(t, bar)), levelOf() >= ComposerBar.buttonShort || label.scrollWidth <= label.clientWidth];
        };
        const idle = [levelOf(), ...fits()];

        await type("ship it");
        await send();
        const settled = async (): Promise<void> => {
          await fixture.whenStable();
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          await fixture.whenStable();
        };
        await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).not.toBeNull());
        await settled();
        const running = [levelOf() > ComposerBar.unfolded, ...fits(), root().scrollWidth <= root().clientWidth];
        const folded = box(card());
        context.emit(EventName.MessageUpdated, SampleData.withStatus(usage("m2", "alice", "Alice", 7), MessageStatus.Running).toJson());
        await Wait.until(() => expect(part(".nol-teamrun-composer-context").textContent).toContain("7%"));
        await settled();
        const refolded = [...fits(), root().scrollWidth <= root().clientWidth, root().querySelector(".nol-teamrun-composer-stop") !== null];
        AppearanceFixture.expectPixels(box(card()).left, folded.left);
        AppearanceFixture.expectPixels(box(card()).width, folded.width);
        context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
        await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).toBeNull());
        await Wait.until(() => expect(levelOf()).toBe(ComposerBar.unfolded));

        expect([idle, running, refolded, fits()])
          .toEqual([[ComposerBar.unfolded, true, true], [true, true, true, true], [true, true, true, true], [true, true]]);
      });

      it("shows the permissions' whole label where the bar only just fits", async ({ signal }) => {
        await open();
        await resize(64, signal);
        const label = (): number => box(part(".nol-teamrun-composer-label", access())).width;
        const whole = label();
        const step = 1 / 512;
        const need = Required.of(unfoldedNeeds()[ComposerBar.unfolded]);
        let width = need - step * 32;
        await resize(width, signal);
        const below = levelOf();
        while (levelOf() !== ComposerBar.unfolded && width < need + step * 32) {
          width += step;
          await resize(width, signal);
        }

        expect([below, levelOf()]).toEqual([ComposerBar.buttonShort, ComposerBar.unfolded]);
        expect(label()).toBeGreaterThanOrEqual(whole - 0.02);
      });

      it("keeps a folded picker's hidden full label inside it, so the chat gets no sideways overflow, and still unfolds once the full label fits", async ({ signal }) => {
        await open();
        await resize(64, signal);
        const points = unfoldedNeeds();
        await resize(Required.of(points[ComposerBar.buttonShort]) + 1 / 16, signal);
        const label = part(".nol-teamrun-composer-label", picker());
        const folded = [levelOf(), label.scrollWidth > label.clientWidth, box(label).right <= box(picker()).right + 0.5, root().scrollWidth <= root().clientWidth];

        await resize(Required.of(points[ComposerBar.unfolded]) + 1 / 16, signal);

        expect([folded, levelOf()]).toEqual([[ComposerBar.buttonShort, true, true, true], ComposerBar.unfolded]);
      });

      describe.each(geometries)("with $geometry geometry", ({ theme }) => {
        beforeEach(() => AppearanceFixture.apply(theme, mode));

        describe.each([
          new PermissionsCase("a restricted mode", null, false, false),
          new PermissionsCase("Full Access, whose mark the permission button keeps at every width", "full-access", false, true),
          new PermissionsCase("Full Access with Plan first on, where nothing warns", "full-access", true, false)
        ])("in $permissions", ({ mode, planFirst, warned }) => {
          describe.each([
            new WidthBand("the widest third of the widths", 0),
            new WidthBand("the middle third of the widths", 1),
            new WidthBand("the narrowest third of the widths", 2)
          ])("over $widths", ({ band }) => {
            it("folds the picker, the gauge's track, the permissions' label, the gauge and the permissions, never overflowing",
              async ({ signal }) => {
              const bands = 3;
              await open(100, mode, planFirst);
              await resize(64, signal);
              const points = unfoldedNeeds();
              const folds = points.filter(t => t > 13.75).length;
              const everFolded = wideFrom + (columnSide() - avatarGap()) * 2 / AppearanceFixture.toPixels(1);
              const widest = Math.ceil(Math.max(Required.of(points[0]), everFolded) * 4) / 4 + 0.25;
              const count = (widest - 13.75) / 0.25 + 1;
              const first = Math.floor(count * band / bands);
              const end = Math.floor(count * (band + 1) / bands);
              const before = widest - (first - 1) * 0.25;
              for (const point of points.filter(t => t - 1 / 16 > before))
                await resize(point - 1 / 16, signal);
              await resize(before, signal);
              const levels: number[] = [levelOf()];
              const widths: number[] = [before];
              for (let width = widest - first * 0.25; width > widest - end * 0.25; width -= 0.25) {
                await resize(width, signal);
                const level = levelOf();
                levels.push(level);
                widths.push(width);
                const bar = part(".nol-teamrun-composer-bar");
                const shown = [...bar.children].filter(t => !t.classList.contains("nol-teamrun-composer-space") && getComputedStyle(t).display !== "none"
                  && getComputedStyle(t).visibility === "visible");
                const gaps = shown.slice(1).map((t, index) => box(t).left - box(Required.of(shown[index])).right);
                const gauge = part(".nol-teamrun-composer-context");
                const text = part(".nol-teamrun-context-text", gauge);
                const glyphs = [...access().querySelectorAll(".nol-teamrun-composer-glyph")].filter(t => getComputedStyle(t).visibility === "visible");

                expect([width, gaps.every(t => t >= space(1) - 0.5), shown.every(t => inside(t, bar)),
                  shown.includes(gauge) === (level < ComposerBar.gaugeHidden),
                  level >= ComposerBar.gaugeHidden || text.scrollWidth <= text.clientWidth, shown.includes(access()) === (level < ComposerBar.accessInMenu),
                  level >= ComposerBar.accessInMenu || glyphs.length === (level >= ComposerBar.accessIcon ? 1 : 2) && glyphs.every(t => inside(t, access())),
                  inside(part(".nol-teamrun-composer-glyph", picker()), picker()),
                  Object.isNull(risky()) !== warned]).toEqual([width, true, true, true, true, true, true, true, true]);
                AppearanceFixture.expectPixels(box(Required.of(sendButton())).right, box(bar).right);
                AppearanceFixture.expectPixels(box(card()).left - box(part("form")).left, centred(box(part("form")).width));
              }
              const steps = levels.slice(1).map((t, index) => t - Required.of(levels[index]));
              const isWidened = (index: number): boolean => Required.of(widths[index]) >= wideFrom && Required.of(widths[index + 1]) < wideFrom;
              expect([levels, steps.every((t, index) => isWidened(index) ? t <= 0 : t === 0 || t === 1)]).toEqual([levels, true]);
              expect([band === 0 ? levels[1] : ComposerBar.unfolded, band === bands - 1 ? levels.at(-1) : folds]).toEqual([ComposerBar.unfolded, folds]);
            });
          });

          it("folds each step just below the width the bar needs unfolded, and changes once each time the width crosses it, either way", async ({ signal }) => {
            await open(100, mode, planFirst);
            await resize(64, signal);
            const points = unfoldedNeeds();
            const changes: MutationRecord[] = [];
            const watcher = new MutationObserver(records => changes.push(...records));
            const targets = [part("form"), access(), part("[role='meter']"), part(".nol-teamrun-composer-context"),
              picker()];
            for (const target of targets)
              watcher.observe(target, { attributes: true, attributeFilter: ["class"] });
            const step = 1 / 16;

            for (let index = 0; index < points.length; index++) {
              const point = Required.of(points[index]);
              await resize(point + step, signal);
              expect([point, levelOf()]).toEqual([point, index]);
              for (const { width, level } of [new ResizeStep(point - step, index + 1), new ResizeStep(point + step, index), new ResizeStep(point - step, index + 1)]) {
                changes.splice(0);
                await resize(width, signal);
                expect([width, levelOf(), changes.length]).toEqual([width, level, 1]);
              }
            }
            watcher.disconnect();
          });
        });

        it("shows the gauge as its figure alone, with the detail as its accessible name, and hides it before the permissions fold", async () => {
          await open(40);
          await resize(64);
          const points = unfoldedNeeds();
          const meter = part("[role='meter']");
          const detail = meter.getAttribute("aria-label");
          await resize(Required.of(points[ComposerBar.gaugeText - 1]) - 1 / 16);
          const text = part(".nol-teamrun-context-text");
          const track = part(".nol-teamrun-context-track");
          const figure = [levelOf(), getComputedStyle(text).visibility, getComputedStyle(track).visibility, text.textContent?.trim(),
            meter.getAttribute("aria-valuetext"), meter.getAttribute("aria-label"), inside(meter, part(".nol-teamrun-composer-bar"))];
          AppearanceFixture.expectPixels(box(meter).width, box(text).width + space(1));
          await resize(Required.of(points[ComposerBar.gaugeHidden - 1]) - 1 / 16);

          expect([figure, levelOf(), getComputedStyle(part(".nol-teamrun-composer-context")).visibility, getComputedStyle(access()).display !== "none"])
            .toEqual([[ComposerBar.gaugeText, "visible", "hidden", "Context 40%", "Context 40%", detail, true], ComposerBar.gaugeHidden, "hidden", true]);
        });

        it("shows the picker as who answers alone, in the same button with the same name and menu, and its full label again once it fits", async () => {
          await open();
          await resize(40);
          const point = Required.of(unfoldedNeeds()[ComposerBar.buttonShort - 1]);
          await resize(point + 1 / 16);
          const button = picker();
          const name = button.getAttribute("aria-label");
          expect([getComputedStyle(part(".nol-teamrun-composer-label", button)).visibility, getComputedStyle(part(".nol-teamrun-composer-short", button)).visibility])
            .toEqual(["visible", "hidden"]);
          await resize(point - 1 / 16);
          const short = part(".nol-teamrun-composer-short", button);
          const glyph = part(".nol-teamrun-composer-glyph", button);
          const start = Number.parseFloat(getComputedStyle(button).paddingInlineStart) + Number.parseFloat(getComputedStyle(button).borderInlineStartWidth);

          expect([picker(), short.textContent?.trim(), getComputedStyle(short).visibility, getComputedStyle(part(".nol-teamrun-composer-label", button)).visibility,
            button.getAttribute("aria-label")]).toEqual([button, "@Alice", "visible", "hidden", name]);
          AppearanceFixture.expectPixels(box(short).left - box(button).left, start);
          AppearanceFixture.expectPixels(box(glyph).left - box(short).right, space(1));
          AppearanceFixture.expectPixels(box(button).right - box(glyph).right, edges(button) - start);
          await click(button);
          expect(document.querySelector(".nol-teamrun-composer-columns")).not.toBeNull();
          await close();
          await resize(point + 1 / 16);
          expect([getComputedStyle(part(".nol-teamrun-composer-label", button)).visibility, inside(glyph, button)]).toEqual(["visible", true]);
        });

        it("shows the permissions as their glyph alone just above where the gauge hides, centred, with the unrestricted mark, its name, menu and focus",
          async () => {
          await open(100, "full-access");
          await resize(64);
          const point = Required.of(unfoldedNeeds()[ComposerBar.gaugeHidden - 1]);
          await resize(40);
          access().focus();
          const name = access().getAttribute("aria-label");
          await resize(point + 1 / 16);
          const glyph = Required.of(risky());

          expect([levelOf(), document.activeElement === access(), access().getAttribute("aria-label"), getComputedStyle(part(".nol-teamrun-composer-summary", access())).visibility,
            getComputedStyle(glyph).visibility, glyph.textContent?.trim()]).toEqual([ComposerBar.accessIcon, true, name, "hidden", "visible", Resources.unrestrictedModeGlyph]);
          AppearanceFixture.expectPixels(box(access()).width, AppearanceFixture.measureLook("icon") + edges(access()));
          AppearanceFixture.expectPixels(box(glyph).left - box(access()).left, box(access()).right - box(glyph).right);
          AppearanceFixture.expectPixels(box(Required.of(sendButton())).right, box(part(".nol-teamrun-composer-bar")).right);
          await click(access());
          expect([document.querySelector("nol-menu")?.getAttribute("aria-label"), labels()[0]]).toEqual([Resources.chatPermissionsLabel, "Default"]);
        });

        it("ends the picker's list of recipients with Plan first for this chat once a running reply folds the permissions into it", async () => {
          new TeammateFixture(context);
          context.answer(MethodName.MessageSend, () => new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson());
          answerPlanFirst();
          await open(100, null, true);
          await type("ship it");
          await send();
          await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-deliver")).not.toBeNull());
          await type("@Bob and @Alice, have a look");
          await Wait.until(() => expect(buttonLabel()).toBe("@Bob, @Alice"));

          root().style.width = "13.75rem";
          await Wait.until(() => expect(access().classList.contains("nol-teamrun-composer-in-menu")).toBe(true));
          await click(picker());
          const folded = [menuLabels(), item(Resources.chatPlanFirstLabel).getAttribute("aria-checked")];
          await click(item(Resources.chatPlanFirstLabel));
          await Wait.until(() => expect(plansFirst()).toEqual([["c1", false]]));
          expect(folded).toEqual([["@Bob", "@Alice", Resources.chatPlanFirstLabel], "true"]);
        });

        it("folds the permissions into the picker's menu just below the width where the bar's parts fit, keeping every part inside the bar, the picker's expand glyph inside it and Send at its end there and at 13.75rem", async ({ signal }) => {
          await open(100, "full-access");
          await resize(64, signal);
          const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
          const bar = part(".nol-teamrun-composer-bar");
          const checkAt = async (width: number, level: number | null): Promise<void> => {
            await resize(width, signal);
            const shown = [...bar.children].filter(t => !t.classList.contains("nol-teamrun-composer-space") && getComputedStyle(t).display !== "none"
              && getComputedStyle(t).visibility === "visible");
            const gaps = shown.slice(1).map((t, index) => box(t).left - box(Required.of(shown[index])).right);

            expect([width, Object.isNull(level) || levelOf() === level, shown.every(t => inside(t, bar)), gaps.every(t => t >= space(1) - 0.5),
              inside(part(".nol-teamrun-composer-glyph", picker()), picker())]).toEqual([width, true, true, true, true]);
            AppearanceFixture.expectPixels(box(Required.of(sendButton())).right, box(bar).right);
          };

          await checkAt(point + 1 / 16, ComposerBar.gaugeHidden);
          await checkAt(point - 1 / 16, ComposerBar.accessInMenu);
          await checkAt(13.75, null);
        });

        for (const { where, level, narrowest } of [new FoldCase("just above where the permissions fold into the picker's menu", ComposerBar.gaugeHidden, false),
          new FoldCase("at 13.75rem, with the permissions in the picker's menu", ComposerBar.accessInMenu, true)])
          it.runIf(mode === ThemeMode.Light && forcedColors === "none")(
            `keeps every control and state visible under forced colours and whole at 200% zoom ${where}, in Full Access, with the picker's menu open`, async () => {
              await open(100, "full-access");
              await resize(64);
              const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
              await resize(narrowest ? 13.75 : point + 1 / 16);
              expect(levelOf()).toBe(level);
              const folded = async (): Promise<boolean[]> => {
                await Wait.until(() => expect(levelOf()).toBe(level));
                await fixture.whenStable();
                const badge = part(".nol-teamrun-composer-badge", picker());
                return [getComputedStyle(access()).display === "none", getComputedStyle(badge).display !== "none" && inside(badge, picker())];
              };

              expect([await AccessibilityFixture.forcedAsync(folded), await AccessibilityFixture.zoomedAsync(folded)])
                .toEqual([[narrowest, narrowest], [narrowest, narrowest]]);
              await AccessibilityFixture.expectVisibleForcedAsync(root());
              await AccessibilityFixture.expectFitsZoomedAsync(root(), () => fixture.whenStable(), [".nol-teamrun-context-text-only"]);
              await click(picker());
              const menu = Required.of(document.querySelector<HTMLElement>("nol-menu"));
              await AccessibilityFixture.expectVisibleForcedAsync(menu);
              await AccessibilityFixture.expectFitsZoomedAsync(menu, () => fixture.whenStable());
            });

        it.each([0, 1])("takes the default in the picker's menu too, once the permissions fold into it, for an agent that learns its modes and lists %i", async count => {
          context.answer(MethodName.ProviderKindList, () => [ProviderKind.fromJson({ ...SampleData.codex.toJson(), learnsModes: true }).toJson(), SampleData.claude.toJson()]);
          people.members = [new ChatMember("c1", "alice", "t", null, false, "gone")];
          await open(100, null, false, "a1", modes.slice(0, count));
          await resize(13.75);
          expect(levelOf()).toBe(ComposerBar.accessInMenu);

          await click(picker());
          await click(item(Resources.chatPermissionsLabel));
          await click(item(count === 0 ? Resources.formatOwnDefaultMode("Alice") : "Default"));

          await Wait.until(() => expect(memberModes()).toEqual([["c1", "alice", count === 0 ? null : "auto"]]));
        });

        it("moves the chat's permissions to the top of the picker's menu once the button folds, opening the same modes, and back to the bar once it fits again", async () => {
          await open();
          await resize(64);
          const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
          const unfolded = Required.of(summary());
          const chosen = unfolded.slice(Resources.formatPicker(String.empty).length);
          await resize(point - 1 / 16);

          expect([getComputedStyle(access()).display, summary()]).toEqual(["none", Resources.formatPermissionsAndPicker("Default", chosen)]);
          await click(picker());
          const row = item(Resources.chatPermissionsLabel);
          expect([document.querySelector("nol-menu")?.getAttribute("aria-label"), labels()[0], part(".nol-menu-item-value", row).textContent?.trim(),
            part(".nol-menu-item-icon", row).textContent?.trim()]).toEqual([Resources.permissionsAndPickerLabel, Resources.chatPermissionsLabel, "Default", Resources.permissionsGlyph]);
          await click(row);
          expect([...document.querySelectorAll("nol-menu")].at(-1)?.getAttribute("aria-label")).toBe(Resources.chatPermissionsLabel);
          expect(modeRows().map(t => t[0])).toEqual(["Default", "Read Only", "Full Access", Resources.formatChangeDefaultMode("Alice")]);
          await click(item("Read Only"));
          await Wait.until(() => expect(memberModes().at(-1)?.at(-1)).toBe("read-only"));
          await resize(64);
          await click(picker());
          expect([getComputedStyle(access()).display === "none", labels().includes(Resources.chatPermissionsLabel), document.querySelector("nol-menu")?.getAttribute("aria-label"),
            summary(), modeLabel()]).toEqual([false, false, Resources.pickerLabel, unfolded, "Read Only"]);
        });

        it("hands the focus from the permission button to the picker when the button folds into its menu", async () => {
          await open();
          await resize(64);
          const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
          access().focus();
          expect(document.activeElement).toBe(access());

          await resize(point - 1 / 16);

          expect(document.activeElement).toBe(picker());
        });

        it("closes the permissions menu open while its button folds into the picker's menu, and hands the focus to the picker", async () => {
          await open();
          await resize(64);
          const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
          await click(access());
          expect([document.querySelector("nol-menu")?.getAttribute("aria-label"), labels()[0]]).toEqual([Resources.chatPermissionsLabel, "Default"]);

          await resize(point - 1 / 16);

          expect([document.querySelector("nol-menu"), document.activeElement]).toEqual([null, picker()]);
        });

        it("hands the focus from the folded permissions row to a row of the picker's menu once the button goes back to the bar, and the arrow keys go on from it", async () => {
          await open();
          await resize(64);
          const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
          await resize(point - 1 / 16);
          picker().focus();
          await userEvent.keyboard("{Enter}");
          item(Resources.chatPermissionsLabel).focus();
          expect(document.activeElement).toBe(item(Resources.chatPermissionsLabel));

          await resize(64);

          const first = document.activeElement;
          expect([document.querySelector("nol-menu")?.getAttribute("aria-label"), items().some(t => t === first), labels().includes(Resources.chatPermissionsLabel)])
            .toEqual([Resources.pickerLabel, true, false]);
          await userEvent.keyboard("{ArrowDown}");
          expect([document.activeElement !== first, items().some(t => t === document.activeElement)]).toEqual([true, true]);
        });

        it("keeps the picker's menu open with the focus on a row that stays, such as a model, when the chat widens", async () => {
          await open();
          await resize(64);
          const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
          await resize(point - 1 / 16);
          picker().focus();
          await userEvent.keyboard("{Enter}");
          const model = Required.of(rowsOf("models").at(-1));
          model.focus();
          expect(document.activeElement).toBe(model);

          await resize(64);

          expect([document.querySelector("nol-menu")?.getAttribute("aria-label"), document.activeElement === model]).toEqual([Resources.pickerLabel, true]);
        });

        it("puts the unrestricted mode's mark on the picker's expand glyph's end corner as a badge once the permissions fold into its menu, adding no width, with Send ending the bar", async () => {
          await open(100, "full-access");
          await resize(64);
          const point = Required.of(unfoldedNeeds()[ComposerBar.accessInMenu - 1]);
          const badge = (): HTMLElement => part(".nol-teamrun-composer-badge", picker());
          await resize(point + 1 / 16);
          expect([levelOf(), getComputedStyle(badge()).display]).toEqual([ComposerBar.gaugeHidden, "none"]);

          await resize(point - 1 / 16);
          const glyph = box(part(".nol-teamrun-composer-glyph", picker()));
          const mark = box(badge());

          expect([levelOf(), badge().textContent?.trim(), badge().getAttribute("aria-hidden"), inside(badge(), picker()), getComputedStyle(badge()).color])
            .toEqual([ComposerBar.accessInMenu, Resources.unrestrictedModeGlyph, "true", true, colorOf("error")]);
          AppearanceFixture.expectPixels(mark.right, glyph.right);
          AppearanceFixture.expectPixels(mark.bottom, glyph.bottom);
          AppearanceFixture.expectPixels(mark.width, AppearanceFixture.measureLook("icon") / 2);
          AppearanceFixture.expectPixels(mark.height, AppearanceFixture.measureLook("icon") / 2);
          AppearanceFixture.expectPixels(box(Required.of(sendButton())).right, box(part(".nol-teamrun-composer-bar")).right);
        });
      });
    });

    it("starts the bar with Add files and ends it with Send, a quarter step apart from their neighbours", async () => {
      await show();
      const bar = box(part(".nol-teamrun-composer-bar"));
      const buttons = [...part(".nol-teamrun-composer-bar").children].filter(t => t.tagName === "BUTTON").map(t => box(t));
      const send = box(Required.of(sendButton()));

      AppearanceFixture.expectPixels(Required.of(buttons[0]).left, bar.left);
      AppearanceFixture.expectPixels(send.right, bar.right);
      AppearanceFixture.expectPixels(Required.of(buttons[1]).left - Required.of(buttons[0]).right, space(1));
      AppearanceFixture.expectPixels(send.left - box(picker()).right, space(1));
      for (const button of buttons)
        AppearanceFixture.expectPixels(button.top + button.height / 2, bar.top + bar.height / 2);
    });

    it("fills Send as a circle the button height across in the button color, and in the border color with a muted glyph while there is nothing to send", async () => {
      await show();
      const send = Required.of(sendButton());
      const system = (name: string): string => {
        const probe = document.body.appendChild(document.createElement("div"));
        probe.style.color = name;
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      };
      const look = (): string[] => {
        const circle = getComputedStyle(send, "::before");
        return [circle.borderRadius, forcedColors === "active" ? circle.borderTopColor : circle.backgroundColor, getComputedStyle(send).color];
      };

      AppearanceFixture.expectPixels(box(send).width, AppearanceFixture.measureLook("button-height"));
      AppearanceFixture.expectPixels(box(send).height, AppearanceFixture.measureLook("button-height"));
      expect([send.disabled, ...look()]).toEqual(forcedColors === "active" ? [true, "50%", system("GrayText"), system("GrayText")]
        : [true, "50%", colorOf("widget-border"), colorOf("text-muted")]);
      await type("Ask");
      await Wait.until(() => expect(send.disabled).toBe(false));
      expect(look())
        .toEqual(forcedColors === "active" ? ["50%", system("ButtonText"), system("ButtonText")] : ["50%", colorOf("button"), colorOf("button-text")]);
    });

    it("sizes the provider submenu 15.75rem wide while its rows are narrower, and the permissions menu at least that, 252px like the 18rem of a 14px root", async () => {
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", ["low", "high"], true, null, true, null, {},
        [new ProviderSpeed("standard", "Standard"), new ProviderSpeed("fast", "Fast")], "standard")], true, false, null, false,
        [new ProviderMode("auto", "Default", "Asks first."), new ProviderMode("read-only", "Read Only", "Reads only.")], "auto"));
      answering("gpt-5");
      await prepare();
      await render();
      await ready();
      const width = Math.round(AppearanceFixture.toPixels(Resources.settingsMenuWidth));
      const last = (): number => box(Required.of([...document.querySelectorAll("nol-menu")].at(-1))).width;

      await click(access());
      const permissions = last();
      await click(access());
      await choose();
      await click(providerRow());
      const provider = Math.round(last());
      await close();

      expect([provider, document.querySelectorAll("nol-menu").length]).toEqual([width, 0]);
      expect(permissions).toBeGreaterThanOrEqual(width - 0.5);
    });

    it("spaces the permission button's glyph a quarter step before the mode's name and its expand glyph a quarter step after it, all level and inside the button", async () => {
      withModes();
      await show();
      const access = part(".nol-teamrun-composer-access");
      const glyphs = [...access.querySelectorAll<HTMLElement>(".nol-teamrun-composer-glyph")].map(t => box(t));
      const lead = Required.of(glyphs[0]);
      const chevron = Required.of(glyphs[1]);
      const label = box(part(".nol-teamrun-composer-label", access));
      const middle = (rect: DOMRect): number => rect.top + rect.height / 2;
      const tooltip = fixture.debugElement.query(By.css(".nol-teamrun-composer-access")).injector.get(TooltipDirective).text();

      expect([label.width > 0, box(part(".nol-teamrun-composer-summary", access)).right <= box(access).right + 0.5, tooltip])
        .toEqual([true, true, Resources.chatPermissionsLabel]);
      AppearanceFixture.expectPixels(label.left - lead.right, space(1));
      AppearanceFixture.expectPixels(chevron.left - label.right, space(1));
      AppearanceFixture.expectPixels(box(access).right - chevron.right, border() + AppearanceFixture.measureLook("button-padding"));
      for (const glyph of [lead, chevron])
        AppearanceFixture.expectPixels(middle(glyph), middle(label));
    });

    it("shows an unrestricted mode's warning glyph on the permission button in the error color, where its shield was, without moving the name", async () => {
      withModes();
      answering("gpt-5");
      await prepare();
      await render();
      await ready();
      const access = part(".nol-teamrun-composer-access");
      const before = [box(part(".nol-teamrun-composer-glyph", access)), box(part(".nol-teamrun-composer-label", access))];

      await chooseMode("Full Access");
      await answerConfirm(".nol-teamrun-confirm");
      await Wait.until(() => expect(risky()).not.toBeNull());
      const after = [box(Required.of(risky())), box(part(".nol-teamrun-composer-label", access))];

      expect(Required.of(risky()).textContent?.trim()).toBe(Resources.unrestrictedModeGlyph);
      after.forEach((rect, index) => AppearanceFixture.expectPixels(rect.left, Required.of(before[index]).left));
      if (forcedColors !== "active")
        expect(getComputedStyle(Required.of(risky())).color).toBe(colorOf("error"));
    });

    it("shows Plan first's glyph on the permission button where its shield was, muted like it, and its name where the mode's was, inside the button", async () => {
      withPlanMode();
      answerPlanFirst();
      answering("gpt-5");
      await prepare();
      await render();
      await ready();
      const access = part(".nol-teamrun-composer-access");
      const glyph = (): HTMLElement => part(".nol-teamrun-composer-glyph", access);
      const label = (): HTMLElement => part(".nol-teamrun-composer-label", access);
      const glyphBefore = box(glyph());
      const labelBefore = box(label());
      const colorBefore = getComputedStyle(glyph()).color;

      await click(access);
      await click(shownPlanFirstRow());
      await Wait.until(() => expect(label().textContent?.trim()).toBe(Resources.planFirstLabel));

      expect([glyph().textContent?.trim(), box(part(".nol-teamrun-composer-summary", access)).right <= box(access).right + 0.5])
        .toEqual([Resources.planFirstGlyph, true]);
      AppearanceFixture.expectPixels(box(glyph()).left, glyphBefore.left);
      AppearanceFixture.expectPixels(box(label()).left, labelBefore.left);
      AppearanceFixture.expectPixels(box(glyph()).top, glyphBefore.top);
      if (forcedColors !== "active")
        expect(getComputedStyle(glyph()).color).toBe(colorBefore);
    });

    it("outlines the permission button in the border color, with its label muted and its glyphs in the icon color, at the kit's button height and padding", async () => {
      withModes();
      await show();
      const access = part(".nol-teamrun-composer-access");
      const style = getComputedStyle(access);
      const glyph = box(part(".nol-teamrun-composer-glyph", access));

      expect(style.borderTopStyle).toBe("solid");
      AppearanceFixture.expectPixels(Number.parseFloat(style.borderTopWidth), border());
      AppearanceFixture.expectPixels(glyph.left - box(access).left, border() + AppearanceFixture.measureLook("button-padding"));
      AppearanceFixture.expectPixels(box(access).height, AppearanceFixture.measureLook("button-height"));
      if (forcedColors !== "active") {
        expect(style.borderTopColor).toBe(colorOf("border"));
        expect(style.color).toBe(colorOf("text-muted"));
        (await AppearanceFixture.parkPointerAsync()).remove();
        expect([...access.querySelectorAll(".nol-teamrun-composer-glyph")].map(t => getComputedStyle(t).color)).toEqual([colorOf("icon-color"), colorOf("icon-color")]);
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        expect(AppearanceFixture.contrast(getComputedStyle(part(".nol-teamrun-composer-glyph", access)).color, AppearanceFixture.readColor(DefaultTheme.theme, mode, "raised"))).toBeGreaterThanOrEqual(3);
      }
    });

    it("shows who answers, the model and the effort on a borderless button as high as Send, on the permission button's middle line, with the expand glyph a quarter step after them", async () => {
      new TeammateFixture(context);
      withModes();
      await prepare();
      await render();
      await ready();
      const button = box(picker());
      const style = getComputedStyle(picker());
      const label = part(".nol-teamrun-composer-label", picker());
      const glyph = box(part(".nol-teamrun-composer-summary .nol-teamrun-composer-glyph", picker()));
      const inset = AppearanceFixture.measureLook("button-padding");
      const middle = (rect: DOMRect): number => rect.top + rect.height / 2;

      expect([Required.of(label.textContent).trim().startsWith("@Alice · GPT-5"), picker().querySelector("nol-avatar")]).toEqual([true, null]);
      if (forcedColors !== "active") {
        (await AppearanceFixture.parkPointerAsync()).remove();
        expect(getComputedStyle(part(".nol-teamrun-composer-summary .nol-teamrun-composer-glyph", picker())).color).toBe(colorOf("icon-color"));
      }
      AppearanceFixture.expectPixels(Number.parseFloat(style.borderTopWidth), 0);
      AppearanceFixture.expectPixels(button.height, AppearanceFixture.measureLook("button-height"));
      AppearanceFixture.expectPixels(button.height, box(Required.of(sendButton())).height);
      AppearanceFixture.expectPixels(middle(button), middle(box(access())));
      AppearanceFixture.expectPixels(box(label).left - button.left, inset);
      AppearanceFixture.expectPixels(glyph.left - box(label).right, space(1));
      AppearanceFixture.expectPixels(button.right - glyph.right, inset);
      for (const part of [box(label), glyph])
        AppearanceFixture.expectPixels(middle(part), middle(button));
    });

    it("shows an attached image as a 7rem card with no stroke, whose remove button shows a space-1 in from its corner on focus, a white × on the overlay's round fill",
      async () => {
      await show();
      await pick([imageFile("image.png")]);
      await Wait.changed(() => expect(previews()).toHaveLength(1));
      const image = part(".nol-teamrun-composer-image");
      const remove = part(".nol-teamrun-composer-remove", image);
      const preview = box(part(".nol-teamrun-composer-preview"));

      AppearanceFixture.expectPixels(box(image).width, AppearanceFixture.toPixels(7));
      AppearanceFixture.expectPixels(box(image).height, AppearanceFixture.toPixels(7));
      AppearanceFixture.expectPixels(preview.left - box(image).left, 0);
      AppearanceFixture.expectPixels(preview.width, AppearanceFixture.toPixels(7));
      AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(image).borderTopLeftRadius), AppearanceFixture.measureLook("radius-medium"));
      AppearanceFixture.expectPixels(box(image).right - box(remove).right, space(1));
      AppearanceFixture.expectPixels(box(remove).top - box(image).top, space(1));
      AppearanceFixture.expectPixels(box(image).left, box(field()).left);
      expect(getComputedStyle(remove).opacity).toBe("0");
      remove.focus();
      expect(getComputedStyle(remove).opacity).toBe("1");
      expect(image.querySelector(".nol-teamrun-composer-attachment-name")).toBeNull();
      const disc = getComputedStyle(remove, "::before");
      AppearanceFixture.expectPixels(Number.parseFloat(disc.width), AppearanceFixture.measureLook("icon-button"));
      AppearanceFixture.expectPixels(Number.parseFloat(disc.height), AppearanceFixture.measureLook("icon-button"));
      expect(disc.borderTopLeftRadius).toBe("50%");
      if (forcedColors !== "active") {
        expect(getComputedStyle(remove).color).toBe(colorOf("overlay-text"));
        expect(disc.backgroundColor).toBe(colorOf("overlay"));
      }
    });

    it.each(["Enter", "Send"])("keeps the focus and its ring on the field after a send by %s, while the send and its reply run, the chat is renamed and moves up, "
      + "and after the reply ends", async way => {
      const fresh = new Chat("c1", "p1", Resources.newConversationTitle, SampleData.timestamp, SampleData.timestamp, false, null, new ChatResponder("alice"));
      const other = new Chat("c2", "p1", "Second", "2026-09-15T08:00:00.000Z", "2026-09-15T08:00:00.000Z");
      const answer = new DeferredResponse();
      context.answer(MethodName.ChatList, () => [fresh.toJson(), other.toJson()])
        .answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson())
        .answer(MethodName.MessageSend, () => answer.promise);
      const listed = (): string[] => ChatStoreService.of(context).newestConversationsOf("p1").map(t => `${t.id} ${t.title}`);
      const ringed = (): void => {
        const style = getComputedStyle(card());
        const probe = document.body.appendChild(document.createElement("div"));
        probe.style.color = "Highlight";
        const highlight = getComputedStyle(probe).color;
        probe.remove();
        expect(document.activeElement).toBe(field());
        if (forcedColors === "active") {
          expect([style.outlineStyle, style.outlineColor]).toEqual(["solid", highlight]);
          AppearanceFixture.expectPixels(Number.parseFloat(style.outlineWidth), 2 * border());
        }
        else
          expect(style.borderTopColor).toBe(colorOf("accent"));
      };
      await show();
      field().focus();
      await type("ship it");
      expect(listed()).toEqual(["c2 Second", `c1 ${Resources.newConversationTitle}`]);

      if (way === "Enter")
        await key("Enter");
      else {
        Required.of(sendButton()).focus();
        await click(Required.of(sendButton()));
      }
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await fixture.whenStable();
      ringed();
      answer.resolve(new MessageSendResult(SampleData.userMessage, [SampleData.reply]).toJson());
      context.answer(MethodName.ChatList, () => [fresh.withTitle("ship it", SampleData.touchedAt).toJson(), other.toJson()])
        .answer(MethodName.MessageListOpen, () => [SampleData.reply.toJson()]);
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(listed()).toEqual(["c1 ship it", "c2 Second"]));
      await Wait.until(() => expect(root().querySelector(".nol-teamrun-composer-stop")).not.toBeNull());
      await fixture.whenStable();
      ringed();
      expect([field().readOnly, field().value]).toEqual([false, ""]);
      context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
      await Wait.until(() => expect(sendButton()).not.toBeNull());
      await fixture.whenStable();

      ringed();
      expect(field().readOnly).toBe(false);
    });

    it("rings an attached image inside its card when it takes focus, and opens its menu from the keyboard", async () => {
      await show();
      await pick([imageFile("shot.png")]);
      await Wait.changed(() => expect(previews()).toHaveLength(1));
      const preview = Required.of(frames()[0]);
      const remove = part(".nol-teamrun-composer-remove");

      preview.focus();
      const style = getComputedStyle(preview);
      const card = box(part(".nol-teamrun-composer-image"));
      AppearanceFixture.expectPixels(Number.parseFloat(style.outlineWidth), 2 * border());
      AppearanceFixture.expectPixels(Number.parseFloat(style.outlineOffset), -2 * border());
      AppearanceFixture.expectPixels(box(preview).left - card.left, 0);
      AppearanceFixture.expectPixels(card.right - box(preview).right, 0);
      expect(style.outlineStyle).toBe("solid");
      const probe = document.body.appendChild(document.createElement("div"));
      probe.style.color = forcedColors === "active" ? "Highlight" : "var(--nol-accent)";
      expect(style.outlineColor).toBe(getComputedStyle(probe).color);
      probe.remove();
      expect(getComputedStyle(remove).opacity).toBe("1");

      preview.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true }));
      await fixture.whenStable();
      await Wait.until(() => expect(labels()).toEqual(["Open in a new tab", "Copy Image", "Download Image"]));
      const menu = Required.of(document.querySelector<HTMLElement>("nol-menu")).getBoundingClientRect();
      AppearanceFixture.expectPixels(menu.left, box(preview).left);
    });

    it("shows a restored image as the same 7rem card, in the same place, as a newly attached image", async () => {
      const restored = new MessageAttachment("picture.png", "image/png", 5, "D:/data/attachments/drafts/c1/picture.png");
      context.answer(MethodName.DraftRead, () => SampleData.draftState(new Draft("c1", "", [restored], [], 2, SampleData.timestamp)))
        .answer(MethodName.AttachmentShare, () => context.share(Resources.formatDataUrl(restored.mediaType, pixels())));
      await show();
      await Wait.until(() => expect(previews()).toHaveLength(1));
      const shown = (): DOMRect[] => [box(part(".nol-teamrun-composer-image")), box(part(".nol-teamrun-composer-preview"))];
      const before = shown();

      await click(part(".nol-teamrun-composer-remove"));
      await pick([imageFile("new.png")]);
      await Wait.changed(() => expect(previews().map(t => t.alt)).toEqual(["new.png"]));

      AppearanceFixture.expectPixels(Required.of(before[0]).width, AppearanceFixture.toPixels(7));
      AppearanceFixture.expectPixels(Required.of(before[0]).height, AppearanceFixture.toPixels(7));
      AppearanceFixture.expectPixels(Required.of(before[1]).left - Required.of(before[0]).left, 0);
      AppearanceFixture.expectPixels(Required.of(before[0]).left, box(field()).left);
      shown().forEach((after, index) => expectSameRect(after, Required.of(before[index])));
    });

    it("lays out an attached file's type mark, an icon-sized box on the name's line, and its name half a step apart inside its row, and truncates the name at 12rem", async () => {
      await show();
      await pick([new File(["a"], `${"long-name-".repeat(10)}.txt`), new File(["a"], "notes.txt")]);
      const first = Required.of(rows()[0]);
      const second = Required.of(rows()[1]);
      const badge = part("nol-file-badge", first);
      const glyph = box(badge);
      const name = part(".nol-teamrun-composer-attachment-name", first);

      expect([badge.getAttribute("aria-hidden"), badge.textContent?.trim(), [...first.querySelectorAll(".material-symbols-rounded")].filter(t => !t.closest("nol-file-badge, .nol-teamrun-composer-remove")).length])
        .toEqual(["true", "description", 0]);
      AppearanceFixture.expectPixels(glyph.width, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(glyph.height, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(glyph.top + glyph.height / 2, box(name).top + box(name).height / 2);
      expect(getComputedStyle(name).whiteSpace).toBe("nowrap");
      AppearanceFixture.expectPixels(glyph.left - box(first).left, space(2));
      AppearanceFixture.expectPixels(box(name).left - glyph.right, space(2));
      AppearanceFixture.expectPixels(box(name).width, AppearanceFixture.toPixels(12));
      expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
      AppearanceFixture.expectPixels(box(second).left - box(first).right, space(2));
      AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(first).borderTopLeftRadius), AppearanceFixture.measureLook("radius-medium"));
    });

    it("outlines the card with a dashed line inside its edge while files are dragged over it", async () => {
      await show();
      const transfer = new DataTransfer();
      transfer.items.add(new File(["a"], "notes.txt"));

      part("form").dispatchEvent(new DragEvent("dragover", { dataTransfer: transfer, bubbles: true, cancelable: true }));
      await fixture.whenStable();
      const style = getComputedStyle(card());

      expect(style.outlineStyle).toBe("dashed");
      AppearanceFixture.expectPixels(Number.parseFloat(style.outlineWidth), border());
      AppearanceFixture.expectPixels(Number.parseFloat(style.outlineOffset), -border());
    });
  });

  describe("usage", () => {
    const withContext = (id: string, startedAt: string, used: number, compactAt: number | null = 180_000): Message =>
      new Message(id, "c1", Number(id.slice(1)), MessageAuthor.Provider, "m1", MessageStatus.Completed, [],
        new Provenance("a1", SampleData.provenance.requested, SampleData.provenance.observed, "s1", false, null, null,
          new ReplyUsage(1, 2, null, new ContextUsage(used, 200_000, compactAt))), SampleData.timestamp, startedAt, startedAt, [], "alice", "Alice");
    const plan = (percent: number, readAt: string = "2026-10-22T09:00:00.000Z", providerId: string | null = "a1"): PlanUsage =>
      new PlanUsage("codex", providerId, [new PlanWindow(PlanWindowName.FiveHour, percent, null), new PlanWindow(PlanWindowName.Weekly, 20, null)], readAt);
    const gauge = (): HTMLElement | null => root().querySelector<HTMLElement>(".nol-teamrun-composer-context [role='meter']");
    const statusItem = (): StatusBarItem => Required.of(context.statusBarItems.find(t => t.name === Resources.planUsageStatusItem));

    it("shows how full the replying session is from the chat's latest reply, and follows each new reply", async () => {
      context
        .answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, withContext("m2", "2026-10-22T08:00:00.000Z", 172_000)], false, false).toJson());
      const store = await prepare();
      await render();

      expect(gauge()?.textContent?.trim()).toBe("Context 86%");
      expect(gauge()?.getAttribute("aria-label")).toBe("Alice's session holds 172,000 of 200,000 tokens. It compacts at 90%.");
      context.emit(EventName.MessageCreated, withContext("m3", "2026-10-22T09:00:00.000Z", 20_000, null).toJson());
      await fixture.whenStable();
      expect(gauge()?.textContent?.trim()).toBe("Context 10%");
      expect(store.contextOf("c1", "alice")?.messageId).toBe("m3");
    });

    it("names the teammate who answers in the gauge's detail", async () => {
      context
        .answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, withContext("m2", "2026-10-22T08:00:00.000Z", 50_000, null)], false, false).toJson());
      new TeammateFixture(context);
      const store = await prepare();
      await render();
      await Wait.until(() => expect(store.teammate("alice")).not.toBeNull());
      context.emit(EventName.MessageCreated, new Message("m3", "c1", 3, MessageAuthor.Provider, "m1", MessageStatus.Completed, [],
        new Provenance("a1", SampleData.provenance.requested, SampleData.provenance.observed, "s1", false, null, null,
          new ReplyUsage(1, 2, null, new ContextUsage(30_000, 200_000, null))), SampleData.timestamp, "2026-10-22T09:00:00.000Z", "2026-10-22T09:00:00.000Z", [],
        "alice", "Alice").toJson());
      await Wait.until(() => expect(gauge()?.getAttribute("aria-label")).toBe("Alice's session holds 30,000 of 200,000 tokens."));
    });

    it("shows no gauge when no reply in the chat sent its context", async () => {
      await prepare();
      await render();

      expect(root().querySelector("nol-teamrun-context-gauge")).toBeNull();
    });

    it("shows no notice above the box while the chosen provider is used up, tags it in the provider menu, keeps Send on, and shows none once Core lets it go",
      async () => {
        const teammates = new TeammateFixture(context);
        teammates.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, null, null, "t", "t")];
        teammates.members = [new ChatMember("c1", "alice", "t", null, false)];
        await prepare();
        await render();
        await ready();
        const notes = (): string[] => [...root().querySelectorAll(".nol-teamrun-composer-note")].map(t => (t.textContent ?? String.empty).trim());
        const tags = (menu: Element | null | undefined): string[] => {
          if (Object.isNull(menu) || Object.isUndefined(menu))
            throw new PartReadError("The composer shows no such menu.");
          return [...menu.querySelectorAll(".nol-menu-item-tag")].map(t => (t.textContent ?? String.empty).trim());
        };
        const windows = [new PlanWindow(PlanWindowName.FiveHour, 100, null)];
        const before = notes();

        context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a1", windows, "2026-10-22T09:00:00.000Z", null, true).toJson());
        await fixture.whenStable();
        await type("hello");
        const shown = notes();
        const send = sendButton()?.disabled;
        await chooseProvider();
        const providerTags = tags([...document.querySelectorAll("nol-menu")].at(-1));
        await close();
        context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a1", windows, "2026-10-22T09:00:00.000Z").toJson());
        await fixture.whenStable();

        expect(before).toEqual([]);
        expect(shown).toEqual([]);
        expect(send).toBe(false);
        expect(providerTags).toEqual(["5-hour limit used up"]);
        expect(notes()).toEqual([]);
      });

    it("reads the chosen provider's plan once and shows it on the status bar while the chat is shown, warning near the limit", async () => {
      PlanUsageStatus.register(context);
      context.answer(MethodName.PlanUsageRead, t => plan(64, "2026-10-22T09:00:00.000Z", PlanUsageParams.fromJson(t).providerId).toJson());
      const store = await prepare();
      await render();
      await ready();
      expect([statusItem().state(), context.count(MethodName.PlanUsageRead)]).toEqual([UsageFormatterService.hidden, 0]);

      await store.conversationInView("c1");
      await Wait.until(() => expect(statusItem().state().text).toBe("5h 64% · Week 20%"));
      const read = PlanUsageParams.fromJson(context.parametersOf(MethodName.PlanUsageRead));
      expect(read.kind).toBe("codex");
      expect([statusItem().state().icon, statusItem().state().isHidden, statusItem().state().command])
        .toEqual(["data_usage", false, Resources.showProvidersCommand]);
      expect(statusItem().state().tooltip).toMatch(/^Codex[^.]*\. 5-hour: 64% used, no reset time reported\. Weekly: 20% used, no reset time reported\.$/);
      context.emit(EventName.PlanUsageUpdated, plan(83, "2026-10-22T10:00:00.000Z", read.providerId).toJson());
      await fixture.whenStable();
      expect([statusItem().state().text, statusItem().state().icon]).toEqual(["5h 83% · Week 20%", "warning"]);
      expect(statusItem().state().tooltip)
        .toMatch(/^Codex[^.]*\. Near the plan limit\. 5-hour: 83% used, no reset time reported\. Weekly: 20% used, no reset time reported\.$/);
      expect(context.count(MethodName.PlanUsageRead)).toBe(1);
      context.emit(EventName.PlanUsageCleared, read.toJson());
      await Wait.until(() => expect([statusItem().state().text, context.count(MethodName.PlanUsageRead)]).toEqual(["5h 64% · Week 20%", 2]));

      fixture.destroy();
      expect(statusItem().state()).toBe(UsageFormatterService.hidden);
    });

    it("shows on the status bar and in the gauge the account the teammate goes on with, names the next reply's in the button's tooltip, and says used up only once no account is left", async () => {
      PlanUsageStatus.register(context);
      const week = (providerId: string, percent: number, readAt: string): PlanUsage =>
        new PlanUsage("codex", providerId, [new PlanWindow(PlanWindowName.Weekly, percent, null)], readAt, null, percent === 100);
      people.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, null, null, "t", "t", null, null, null, [], true, [new TeammateFallback("a3")])];
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
        .answer(MethodName.PlanUsageRead, t => {
          const { providerId } = PlanUsageParams.fromJson(t);
          return week(String(providerId), providerId === "a1" ? 40 : 60, "2026-10-22T09:00:00.000Z").toJson();
        });
      const store = await prepare();
      await render();
      await ready();
      await store.conversationInView("c1");
      const seen = (): unknown[] => [statusItem().state().text, statusItem().state().icon, accountInSummary()];
      const running = new Message("m3", "c1", 3, MessageAuthor.Provider, "m1", MessageStatus.Running, [],
        new Provenance("a3", SampleData.provenance.requested, SampleData.provenance.observed, "s2", false, null, null,
          new ReplyUsage(1, 2, null, new ContextUsage(30_000, 200_000, null))), SampleData.timestamp, "2026-10-22T09:00:00.000Z", null, [], "alice", "Alice");

      await Wait.until(() => expect(seen()).toEqual(["Work · Week 40%", "data_usage", "Codex · Work · This computer"]));
      await Wait.until(() => expect(statusItem().state().tooltip).toBe("Work, in use: week 40%.\nPersonal: week 60%."));
      context.emit(EventName.PlanUsageUpdated, week("a1", 100, "2026-10-22T10:00:00.000Z").toJson());
      context.emit(EventName.MessageCreated, running.toJson());
      await fixture.whenStable();
      expect(seen()).toEqual(["Personal · Week 60%", "data_usage", "Codex · Personal · This computer"]);
      expect(statusItem().state().tooltip).toBe("Personal, in use: week 60%.\nWork: used up.");
      expect(gauge()?.textContent?.trim()).toBe("Context 15%");

      context.emit(EventName.PlanUsageUpdated, week("a1", 50, "2026-10-22T11:00:00.000Z").toJson());
      context.emit(EventName.PlanUsageUpdated, week("a3", 100, "2026-10-22T11:00:00.000Z").toJson());
      await fixture.whenStable();
      expect(seen()).toEqual(["Personal · used up", "warning", "Codex · Work · This computer"]);
      context.emit(EventName.PlanUsageUpdated, week("a1", 100, "2026-10-22T12:00:00.000Z").toJson());
      await fixture.whenStable();
      expect(seen()).toEqual(["Personal · used up", "warning", "Codex · Work · This computer"]);
      const refused = new PlanUsage("codex", "a3", [new PlanWindow(PlanWindowName.Weekly, 99, null)], "2026-10-22T13:00:00.000Z", null, true);
      context.emit(EventName.PlanUsageUpdated, refused.toJson());
      await fixture.whenStable();
      expect([...seen(), statusItem().state().tooltip]).toEqual(["Personal · used up", "warning", "Codex · Work · This computer",
        "Personal, in use: used up, week 99%.\nWork: used up."]);
      context.emit(EventName.PlanUsageUpdated, week("a3", 98, "2026-10-22T14:00:00.000Z").toJson());
      await fixture.whenStable();
      expect(seen().slice(0, 2)).toEqual(["Personal · Week 98%", "warning"]);
    });

    it.each([
      { running: "a1", chosen: "a3", shown: "Work · Week 40%", named: "Codex · Personal · This computer" },
      { running: "a3", chosen: "a1", shown: "Personal · Week 60%", named: "Codex · Work · This computer" }
    ])("keeps $running on the status bar while a reply runs on it, and names $chosen in the button's tooltip once the person chose that one for the next reply",
      async ({ running, chosen, shown, named }) => {
        PlanUsageStatus.register(context);
        people.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, null, null, "t", "t", null, null, null, [], true, [new TeammateFallback("a3")])
          .withWorksOn(new TeammateFallback(chosen))];
        context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]).answer(MethodName.PlanUsageRead, t => {
          const { providerId } = PlanUsageParams.fromJson(t);
          return new PlanUsage("codex", String(providerId), [new PlanWindow(PlanWindowName.Weekly, providerId === "a1" ? 40 : 60, null)], "2026-10-22T09:00:00.000Z").toJson();
        });
        const store = await prepare();
        await render();
        await ready();
        await store.conversationInView("c1");
        context.emit(EventName.MessageCreated, new Message("m3", "c1", 3, MessageAuthor.Provider, "m1", MessageStatus.Running, [],
          new Provenance(running, SampleData.provenance.requested, SampleData.provenance.observed, "s2", false), SampleData.timestamp, "2026-10-22T09:00:00.000Z", null, [],
          "alice", "Alice").toJson());

        await Wait.until(() => expect([statusItem().state().text, accountInSummary()]).toEqual([shown, named]));
        await userEvent.hover(picker());
        await Wait.until(() => expect(tooltip()?.textContent?.trim()).toBe(summary()));
      });

    it("keeps the item and its list while the account the teammate goes on with has no figures yet, and hides it while none has", async () => {
      const read = new Set<string | null>();
      PlanUsageStatus.register(context);
      const week = (providerId: string, percent: number): PlanUsage =>
        new PlanUsage("codex", providerId, [new PlanWindow(PlanWindowName.Weekly, percent, null)], "2026-10-22T09:00:00.000Z", null, percent === 100);
      people.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, null, null, "t", "t", null, null, null, [], true, [new TeammateFallback("a3")])];
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()]).answer(MethodName.PlanUsageRead, t => {
        read.add(PlanUsageParams.fromJson(t).providerId);
        return null;
      });
      const store = await prepare();
      await render();
      await store.conversationInView("c1");
      const seen = (): unknown[] => [statusItem().state().isHidden, statusItem().state().text, statusItem().state().tooltip];

      await Wait.until(() => expect([...read].toSorted()).toEqual(["a1", "a3"]));
      expect(statusItem().state().isHidden).toBe(true);
      context.emit(EventName.PlanUsageUpdated, week("a1", 100).toJson());
      await fixture.whenStable();
      expect(seen()).toEqual([false, "Personal · No usage reported", "Personal, in use: no usage reported.\nWork: used up."]);
      context.emit(EventName.PlanUsageUpdated, week("a3", 60).toJson());
      await fixture.whenStable();
      expect(seen()).toEqual([false, "Personal · Week 60%", "Personal, in use: week 60%.\nWork: used up."]);
    });

    it("names in the tooltip's list the provider of accounts of several kinds, the limit pool of an account listed twice, and an account that is turned off", async () => {
      PlanUsageStatus.register(context);
      const pools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
      const claude = new Provider("a4", "claude", "Tuesday", "D:/tuesday", AuthStatus.LoggedIn, null, null, null, null, "t");
      const week = (kind: string, providerId: string, percent: number, pool: string | null = null): PlanUsage =>
        new PlanUsage(kind, providerId, [new PlanWindow(PlanWindowName.Weekly, percent, null, null, null, false, null, pool)], "2026-10-22T09:00:00.000Z");
      people.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, "gpt-5", null, "t", "t", null, null, null, [], true,
        [new TeammateFallback("a1", "gpt-other"), new TeammateFallback("a4")])];
      let own = SampleData.provider;
      context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }, SampleData.claude.toJson()])
        .answer(MethodName.ProviderList, () => [own.toJson(), claude.toJson()])
        .answer(MethodName.PlanUsageList, () => [week("codex", "a1", 40, "rest"), week("claude", "a4", 20)].map(t => t.toJson()))
        .answer(MethodName.PlanUsageRead, () => week("codex", "a1", 40, "rest").toJson());
      const store = await prepare();
      await render();
      await store.conversationInView("c1");

      await Wait.until(() => expect(statusItem().state().tooltip)
        .toBe("Work · Codex · Rest, in use: week 40%.\nWork · Codex · Other: no usage reported.\nTuesday · Claude Code: week 20%."));
      context.emit(EventName.PlanUsageUpdated, week("codex", "a1", 30, "other").toJson());
      await Wait.until(() => expect(statusItem().state().tooltip)
        .toBe("Work · Codex · Rest, in use: week 40%.\nWork · Codex · Other: week 30%.\nTuesday · Claude Code: week 20%."));
      own = SampleData.provider.withEnabled(false);
      context.emit(EventName.ProviderUpdated, own.toJson());
      await Wait.until(() => expect(statusItem().state().tooltip).toBe("Tuesday · Claude Code, in use: week 20%.\nWork · Codex (disabled): week 40%."));
    });

    it.each([PlanWindowName.FiveHour, PlanWindowName.Weekly])(
      "names on the status bar the pool whose %s limit is used up, and shows its sibling's figures for a model with room", async name => {
        PlanUsageStatus.register(context);
        const pools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
        const read = (percent: number, pool: string): JsonObject => new PlanUsage("codex", "a1",
          [new PlanWindow(name, percent, null, null, null, false, null, pool)], "2026-10-22T09:00:00.000Z", null, percent === 100).toJson();
        people.teammates = [new Teammate("alice", "Alice", null, "a1", Harness.Provider, "gpt-5", null, "t", "t")];
        context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }])
          .answer(MethodName.PlanUsageList, () => [read(40, "rest"), read(100, "other")])
          .answer(MethodName.PlanUsageRead, () => read(40, "rest"));
        const store = await prepare();
        await render();
        await store.conversationInView("c1");
        const isFew = name === PlanWindowName.FiveHour;

        await Wait.until(() => expect(statusItem().state().text).toBe(isFew ? "5h 40%" : "Week 40%"));
        context.emit(EventName.PlanUsageUpdated, read(20, "other"));
        context.emit(EventName.PlanUsageUpdated, read(100, "rest"));
        const said = isFew ? "Rest 5-hour limit used up" : "Rest limit used up";
        await Wait.until(() => expect([statusItem().state().text, statusItem().state().tooltip?.includes(`. ${said}.`)])
          .toEqual([isFew ? "Rest 5h used up" : "Rest used up", true]));
      });

    it("names a provider that is turned off as disabled in the status bar's tooltip", async () => {
      PlanUsageStatus.register(context);
      context.answer(MethodName.ProviderList, () => [SampleData.provider.withEnabled(false).toJson()]);
      const store = await prepare();
      await render();
      await store.conversationInView("c1");

      context.emit(EventName.PlanUsageUpdated, plan(64).toJson());

      await Wait.until(() => expect(statusItem().state().text).toBe("5h 64% · Week 20%"));
      expect(statusItem().state().tooltip?.startsWith(Resources.formatDisabledProviderOption("Codex · Work · This computer"))).toBe(true);
    });

    it("redraws the status bar's tooltip in the new time format when the setting changes while it shows", async () => {
      PlanUsageStatus.register(context);
      TimeFormatService.register(context);
      const resetsAt = new Date(Date.now() + 60_000).toISOString();
      context.answer(MethodName.PlanUsageRead, t => new PlanUsage("codex", PlanUsageParams.fromJson(t).providerId, [new PlanWindow(PlanWindowName.FiveHour, 64, resetsAt)],
        "2026-10-22T09:00:00.000Z").toJson());
      try {
        const store = await prepare();
        await render();
        await ready();
        await store.conversationInView("c1");
        await Wait.until(() => expect(statusItem().state().tooltip).toMatch(/resets [^.]*\d{1,2}:\d{2} [AP]M\.$/u));
        context.changeSetting("desktop.timeFormat", "HH:mm");
        context.changeSetting("desktop.dateTimeFormat", "d MMM yyyy, HH:mm");

        await Wait.until(() => expect(statusItem().state().tooltip).toMatch(/resets [^.]*\d{2}:\d{2}\.$/u));
      }
      finally {
        TimeFormatService.release(context);
      }
    });

    it("says No usage reported on the status bar when the provider reports a plan with no windows", async () => {
      PlanUsageStatus.register(context);
      context.answer(MethodName.PlanUsageRead, t => new PlanUsage("codex", PlanUsageParams.fromJson(t).providerId, [], "2026-10-22T09:00:00.000Z").toJson());
      const store = await prepare();
      await render();
      await ready();
      await store.conversationInView("c1");

      await Wait.until(() => expect(statusItem().state().text).toBe("No usage reported"));
      expect([statusItem().state().isHidden, statusItem().state().icon]).toEqual([false, "data_usage"]);
      expect(statusItem().state().tooltip).toMatch(/^Codex[^.]*\. No usage reported\.$/);
    });

    it("keeps the status bar item hidden when the provider reports no plan", async () => {
      PlanUsageStatus.register(context);
      const store = await prepare();
      await render();
      await ready();
      await store.conversationInView("c1");

      await Wait.until(() => expect(context.count(MethodName.PlanUsageRead)).toBe(1));
      await fixture.whenStable();
      expect(statusItem().state()).toBe(UsageFormatterService.hidden);
    });
  });

  describe("under forced colours and at 200% zoom", () => {
    it("keeps every control, state and focus ring in the composer visible under forced colours", async () => {
      await prepare();
      await render();
      await ready();
      await pick([imageFile("image.png")]);
      await Wait.changed(() => expect(previews()).toHaveLength(1));
      await AccessibilityFixture.expectVisibleForcedAsync(root());
    });

    it("neither cuts, crosses nor loses a control in the composer at 200% zoom", async () => {
      await prepare();
      await render();
      await ready();
      await pick([imageFile("image.png")]);
      await Wait.changed(() => expect(previews()).toHaveLength(1));
      await AccessibilityFixture.expectFitsZoomedAsync(root(), () => fixture.whenStable());
    });

    it("keeps the chat's permissions menu visible under forced colours, with the chosen mode's state and each focus ring, and whole at 200% zoom", async () => {
      withModes();
      answering("gpt-5");
      await prepare();
      await render();
      await ready();
      const opened = async (): Promise<HTMLElement> => {
        await click(access());
        return Required.of(document.querySelector<HTMLElement>("nol-menu"));
      };

      await AccessibilityFixture.expectVisibleForcedAsync(await opened());
      if (!Object.isNull(document.querySelector("nol-menu")))
        await click(access());
      await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
      await AccessibilityFixture.zoomedAsync(async () => {
        await AccessibilityFixture.expectFitsZoomedAsync(await opened(), () => fixture.whenStable());
        await click(access());
      });
    });

    it("keeps the mention list whole when it opens at 200% zoom, and marks its active teammate apart from the others under forced colours", async () => {
      const teammates = new TeammateFixture(context);
      teammates.teammates = ["alice", "bob", "carol"].map(t => new Teammate(t, t, null, "a1", Harness.Provider, null, null, "t", "t"));
      teammates.members = ["alice", "bob"].map(t => new ChatMember("c1", t, "t", null, false));
      await prepare();
      await render();
      const open = async (): Promise<HTMLElement> => {
        await type("@");
        await Wait.until(() => expect(names().length).toBeGreaterThan(1));
        return Required.of(document.querySelector<HTMLElement>("nol-mention-list"));
      };
      const zoomed = await AccessibilityFixture.zoomedAsync(async () => {
        const shown = await open();
        await fixture.whenStable();
        const found = { clipped: AccessibilityFixture.clipped(shown), overlapping: AccessibilityFixture.overlapping(shown), outside: AccessibilityFixture.outside(shown) };
        await key("Escape");
        await type("");
        return found;
      });
      const list = await open();
      const look = (option: Element): string => ["background-color", "color", "outline-style", "outline-color", "border-top-color", "box-shadow"]
        .map(t => getComputedStyle(option).getPropertyValue(t)).join("|");
      const options = (selected: string): string[] => [...list.querySelectorAll(`[role='option'][aria-selected='${selected}']`)].map(look);

      const { active, others } = await AccessibilityFixture.forcedAsync(async (): Promise<SelectionLooks> => {
        await fixture.whenStable();
        return new SelectionLooks(options("true"), options("false"));
      });
      expect([active.length, others.length > 0, others.filter(t => active.includes(t))]).toEqual([1, true, []]);
      expect(zoomed, JSON.stringify(zoomed)).toEqual({ clipped: [], overlapping: [], outside: [] });
      await key("Escape");
    });
  });

  describe("by keyboard and screen reader", () => {
    it("reaches every control in the composer by keyboard, with a visible ring", async () => {
      await prepare();
      await render();
      await ready();
      await pick([imageFile("image.png")]);
      await Wait.changed(() => expect(previews()).toHaveLength(1));
      expect(await AccessibilityFixture.expectKeyboardAsync(root())).toBeGreaterThan(0);
    });

    it("names every control, dialog, list and image in the composer", async () => {
      await prepare();
      await render();
      await ready();
      await pick([imageFile("image.png")]);
      await Wait.changed(() => expect(previews()).toHaveLength(1));
      expect(AccessibilityFixture.expectNamed(root())).toBeGreaterThan(0);
    });
  });
});
