/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  PendingTasks,
  ElementRef,
  Injector,
  type InputSignal,
  type Signal,
  type WritableSignal,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  viewChildren
} from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, type StatusBarItemState, WindowPartTokens } from "@noldova/desktop.window";
import {
  AttachmentInput,
  AuthStatus,
  ChatMemberSettings,
  type Message,
  type MessageAttachment,
  MessageDelivery,
  MessageStatus,
  ModelListSource,
  MentionResolver,
  type MentionSpan,
  NameOrder,
  type PersonFlag,
  type Provider,
  ProviderAbility,
  type ProviderKind,
  type ProviderMode,
  ProviderModel,
  type ProviderSpeed,
  Resources as ProtocolResources,
  type Teammate,
  TeammateMention,
  TeammateName,
  type WaitingMessage
} from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  ContextMenuTriggerDirective,
  DialogService,
  FieldMessageComponent,
  FileBadgeComponent,
  IconButtonComponent,
  type IconName,
  type IMentionCandidateOptions,
  type MentionCandidate,
  MentionFieldDirective,
  MentionValue,
  MenuComponent,
  MenuGroupActionDirective,
  MenuGroupComponent,
  MenuItemComponent,
  MenuOpensOnDirective,
  MenuSeparatorComponent,
  MenuTriggerDirective,
  OverlayAlignment,
  SplitTextButtonComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { EditOutcome } from "../../enums/edit-outcome";
import { ImageOpenMode } from "../../enums/image-open-mode";
import { SendHold } from "../../enums/send-hold";
import { SendKey } from "../../enums/send-key";
import { TeammateStopReason } from "../../enums/teammate-stop-reason";
import { DraftUnreadableException } from "../../exceptions/draft-unreadable.exception";
import type { IComposerDraft } from "../../interfaces/i-composer-draft";
import type { IComposerDrafts } from "../../interfaces/i-composer-drafts";
import type { IDraftView } from "../../interfaces/i-draft-view";
import { AbilityRefusal } from "../../models/ability-refusal";
import { AccessWidths } from "../../models/access-widths";
import type { AccountUse } from "../../models/account-use";
import { AnswerSuggestion } from "../../models/answer-suggestion";
import { AutomationModes } from "../../models/automation-modes";
import { CatalogReads } from "../../models/catalog-reads";
import { CatalogSource } from "../../models/catalog-source";
import type { ChatContext } from "../../models/chat-context";
import { ChatThread } from "../../models/chat-thread";
import { ClosedDraft } from "../../models/closed-draft";
import type { ComposerAttachment } from "../../models/composer-attachment";
import { ComposerBar } from "../../models/composer-bar";
import { ComposerDraft } from "../../models/composer-draft";
import type { ComposerFanOut } from "../../models/composer-fan-out";
import { FanOutMessage } from "../../models/fan-out-message";
import type { FanOutSend } from "../../models/fan-out-send";
import { ConfirmRequest } from "../../models/confirm-request";
import { FoldWidths } from "../../models/fold-widths";
import { ImageViewerData } from "../../models/image-viewer-data";
import { KeyringWait } from "../../models/keyring-wait";
import type { MembersReads } from "../../models/members-reads";
import { MessageQuote } from "../../models/message-quote";
import { PickedMentions } from "../../models/picked-mentions";
import { ModelCatalog } from "../../models/model-catalog";
import { PickedAttachment } from "../../models/picked-attachment";
import { ProviderChoice } from "../../models/provider-choice";
import { RecipientChoice } from "../../models/recipient-choice";
import { RecipientMode } from "../../models/recipient-mode";
import { UnaskedLevel } from "../../models/unasked-level";
import { RefusedMode } from "../../models/refused-mode";
import type { RewoundDraft } from "../../models/rewound-draft";
import { SavedAttachment } from "../../models/saved-attachment";
import { SendTarget } from "../../models/send-target";
import type { TeammateAccounts } from "../../models/teammate-accounts";
import type { ViewedImage } from "../../models/viewed-image";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { CommandTargetsService } from "../../services/command-targets.service";
import { ComposerDraftService } from "../../services/composer-draft.service";
import { EngineResync } from "../../services/engine-resync";
import { FormatterService } from "../../services/formatter.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { KeptComposerDraftService } from "../../services/kept-composer-draft.service";
import { PlanUsageStatus } from "../../services/plan-usage-status";
import { ProviderSignOut } from "../../services/provider-sign-out";
import { SendFailureService } from "../../services/send-failure.service";
import { SendOrderService } from "../../services/send-order.service";
import { TeammateAccountReader } from "../../services/teammate-account.reader";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { UnrestrictedModeConfirmation } from "../../services/unrestricted-mode-confirmation";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { ArchivedNoteComponent } from "../archived-note/archived-note.component";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";
import { ContextGaugeComponent } from "../context-gauge/context-gauge.component";
import { FirstTeammateComponent } from "../first-teammate/first-teammate.component";
import { ImageDialogComponent } from "../image-dialog/image-dialog.component";
import { ProviderDialogComponent } from "../provider-dialog/provider-dialog.component";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";
import { TeammateDialogComponent } from "../teammate-dialog/teammate-dialog.component";
import { NotPutBackComponent } from "../not-put-back/not-put-back.component";
import { PersonFlagsComponent } from "../person-flags/person-flags.component";
import { WaitingMessagesComponent } from "../waiting-messages/waiting-messages.component";

@Component({
  selector: "nol-teamrun-composer",
  imports: [
    ArchivedNoteComponent,
    ButtonComponent,
    ContextGaugeComponent,
    ContextMenuTriggerDirective,
    FieldMessageComponent,
    FileBadgeComponent,
    FirstTeammateComponent,
    IconButtonComponent,
    MentionFieldDirective,
    MenuComponent,
    MenuGroupActionDirective,
    MenuGroupComponent,
    MenuItemComponent,
    MenuOpensOnDirective,
    MenuSeparatorComponent,
    MenuTriggerDirective,
    SplitTextButtonComponent,
    TeammateAvatarComponent,
    TooltipDirective,
    NotPutBackComponent,
    PersonFlagsComponent,
    WaitingMessagesComponent
  ],
  providers: [ChatStoreService.provider, ComposerDraftService.provider, KeptComposerDraftService.provider, ImageViewerService.provider],
  templateUrl: "./composer.component.html",
  styleUrls: ["../column.css", "./composer.component.css"],
  host: {
    "class": "nol-type-scope",
    "[class.nol-teamrun-composer-fan-out]": "isFanOut()",
    "[class.nol-teamrun-composer-unanswered]": "isUnanswered()"
  }
})
export class ComposerComponent {
  private static count: number = 0;

  private readonly box: Signal<ElementRef<HTMLTextAreaElement>> = viewChild.required<ElementRef<HTMLTextAreaElement>>("box");
  private readonly retry: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild("retry", { read: ElementRef });
  private readonly picker: Signal<MenuTriggerDirective> = viewChild.required("picker", { read: MenuTriggerDirective });
  private readonly pickerButton: Signal<ElementRef<HTMLButtonElement>> = viewChild.required("picker", { read: ElementRef });
  private readonly line: Signal<ElementRef<HTMLElement> | undefined> = viewChild("line", { read: ElementRef });
  private readonly pickerLabel: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("pickerLabel");
  private readonly pickerShort: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("pickerShort");
  private readonly accessLabel: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("accessLabel");
  private readonly accessNext: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("accessNext");
  private readonly accessMark: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("accessMark");
  private readonly pickerSummary: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("pickerSummary");
  private readonly pickerGlyph: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("pickerGlyph");
  private readonly barEnd: Signal<ElementRef<HTMLElement>> = viewChild.required("end", { read: ElementRef });
  private readonly shownEnd: Signal<ElementRef<HTMLElement> | undefined> = viewChild("end", { read: ElementRef });
  private readonly stopButton: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild("stopButton", { read: ElementRef });
  private readonly form: Signal<ElementRef<HTMLFormElement>> = viewChild.required<ElementRef<HTMLFormElement>>("form");
  private readonly card: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("card");
  private readonly bar: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("bar");
  private readonly addButton: Signal<ElementRef<HTMLButtonElement>> = viewChild.required("add", { read: ElementRef });
  private readonly accessButton: Signal<ElementRef<HTMLButtonElement>> = viewChild.required("access", { read: ElementRef });
  private readonly accessMenu: Signal<MenuTriggerDirective> = viewChild.required("access", { read: MenuTriggerDirective });
  private readonly permissionsRow: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild("permissionsRow", { read: ElementRef });
  private readonly gauge: Signal<ContextGaugeComponent | undefined> = viewChild(ContextGaugeComponent);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly changes: ChangeDetectorRef = inject(ChangeDetectorRef);
  private readonly fitObserver: ResizeObserver = new ResizeObserver(() => this.refold());
  private accessMinimum: number = 0;
  private accessNeeds: AccessWidths = new AccessWidths(0, 0, 0);
  private readonly frameTooltips: Signal<readonly TooltipDirective[]> = viewChildren("frame", { read: TooltipDirective });
  private readonly teammateMentions: Signal<readonly TeammateMention[]>;
  private readonly namedText: Signal<string>;
  protected readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly shown: Signal<boolean> = inject(WindowPartTokens.shown, { optional: true }) ?? signal(true);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly flags: PersonFlagStoreService = PersonFlagStoreService.of(inject(WindowPartTokens.context));
  private readonly focusOnShow: WritableSignal<boolean> = signal(false);
  private readonly chatDrafts: ComposerDraftService = inject(ComposerDraftService);
  private readonly keptDrafts: KeptComposerDraftService = inject(KeptComposerDraftService);
  private readonly sendOrder: SendOrderService = SendOrderService.of(inject(ChatStoreService));
  private readonly sendFailures: SendFailureService = SendFailureService.of(inject(ChatStoreService));
  private readonly draftView: IDraftView = {
    leaveEdit: () => this.leaveEdit(),
    show: () => this.showArrived()
  };
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly viewer: ImageViewerService = inject(ImageViewerService);
  private readonly tasks: PendingTasks = inject(PendingTasks);
  private readonly clock: ClockService = inject(ClockService);
  private readonly resynced: WritableSignal<number> = signal(0);
  private readonly catalogReads: CatalogReads = new CatalogReads();
  private readonly chosenCatalogRead: CatalogReads = new CatalogReads();
  private catalogsResynced: number = 0;
  private shownConversationId: string = String.empty;
  private draft: IComposerDraft = new ClosedDraft();
  private sending: IComposerDraft | null = null;
  private readonly leaveWait: WritableSignal<(() => void) | null> = signal(null);
  private isTakenBack: boolean = false;
  private isComposing: boolean = false;

  protected readonly resources: typeof Resources = Resources;
  protected readonly variants: typeof ButtonVariant = ButtonVariant;
  protected readonly alignments: typeof OverlayAlignment = OverlayAlignment;
  protected readonly folds: typeof ComposerBar = ComposerBar;
  protected readonly fold: WritableSignal<number> = signal(ComposerBar.unfolded);
  protected readonly opensAtRefresh: WritableSignal<boolean> = signal(false);
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly canCopy: boolean = this.viewer.canCopy;
  protected readonly copying: Signal<boolean> = this.viewer.copying;
  protected readonly alternative: Signal<ImageOpenMode> =
    computed(() => this.viewer.openMode() === ImageOpenMode.Popup ? ImageOpenMode.Tab : ImageOpenMode.Popup);
  protected readonly value: WritableSignal<string> = signal(String.empty);
  private readonly editingSignal: WritableSignal<WaitingMessage | null> = signal(null);
  private readonly sentEdit: WritableSignal<string | null> = signal(null);
  private readonly holdsEdit: Signal<boolean> = computed(() => {
    const editing = this.editingSignal();
    return !Object.isNull(editing) && !String.isNullOrWhitespace(this.value()) && this.value().trim() !== editing.message.text.trim();
  });
  protected readonly editing: Signal<WaitingMessage | null> = computed(() => {
    const editing = this.editingSignal();
    return !Object.isNull(editing) && editing.id !== this.sentEdit() && this.store.waitingOf(this.conversationId()).some(t => t.id === editing.id)
      ? editing : null;
  });
  protected readonly deliveries: readonly MessageDelivery[] = Object.values(MessageDelivery);
  protected readonly isMac: boolean = navigator.platform.startsWith(Resources.macPlatformPrefix);
  protected readonly text: Signal<string> = computed(() => MentionValue.parse(this.value()).text);
  protected readonly attachments: WritableSignal<readonly ComposerAttachment[]> = signal([]);
  protected readonly attachmentError: WritableSignal<string | null> = signal(null);
  protected readonly sendFailure: Signal<string | null> = computed(() => this.sendFailures.failureOf(this.conversationId()));
  protected readonly filesRefused: WritableSignal<boolean> = signal(false);
  protected readonly signOutNote: WritableSignal<string | null> = signal(null);
  protected readonly signOutFailure: WritableSignal<string | null> = signal(null);
  protected readonly preparing: WritableSignal<boolean> = signal(false);
  protected readonly restoring: WritableSignal<boolean> = signal(true);
  protected readonly dropping: WritableSignal<boolean> = signal(false);
  protected readonly catalog: WritableSignal<ModelCatalog> = signal(ComposerComponent.emptyCatalog());
  protected readonly modelsLoading: WritableSignal<boolean> = signal(false);
  protected readonly runningReply: Signal<Message | null>;
  protected readonly stopping: Signal<boolean>;
  protected readonly canStop: Signal<boolean>;
  protected readonly secretWaiting: Signal<string | null>;
  protected readonly isStopOff: Signal<boolean>;
  protected readonly activeResponderId: Signal<string | null>;
  protected readonly addressed: Signal<readonly Teammate[]>;
  protected readonly several: Signal<boolean>;
  protected readonly locked: Signal<boolean>;
  protected readonly asksMode: Signal<boolean>;
  protected readonly settingsLocked: Signal<boolean>;
  protected readonly modeNote: Signal<string | null>;
  protected readonly recipientModes: Signal<ReadonlyMap<string, RecipientMode>>;
  protected readonly warns: Signal<boolean>;
  private readonly unreadRecipients: Signal<readonly Teammate[]>;
  protected readonly chatPlanFirstOffered: Signal<boolean>;
  protected readonly chatPlanFirst: Signal<boolean>;
  private readonly openedId: WritableSignal<string | null> = signal(null);
  private readonly settingsId: Signal<string | null>;
  protected readonly responder: Signal<Teammate | null>;
  protected readonly isUnanswered: Signal<boolean>;
  protected readonly isUnknown: Signal<boolean>;
  protected readonly isPickerOff: Signal<boolean>;
  protected readonly firstTeammateStep: Signal<boolean>;
  private readonly isStepClosed: WritableSignal<boolean> = linkedSignal({ source: () => this.conversationId(), computation: () => false });
  protected readonly memberSettings: Signal<ChatMemberSettings | null>;
  private readonly responderSettings: Signal<ChatMemberSettings | null>;
  private readonly shownSettings: Signal<ChatMemberSettings | null>;
  protected readonly awayKind: Signal<string | null>;
  private readonly awayNames: Signal<readonly string[]>;
  protected readonly memberTeammates: Signal<readonly Teammate[]>;
  protected readonly candidates: Signal<readonly MentionCandidate[]>;
  protected readonly chosenKind: Signal<string | null>;
  protected readonly chosenDescriptor: Signal<ProviderKind | undefined>;
  protected readonly chosenProvider: Signal<string | null>;
  private readonly catalogProvider: Signal<string | null>;
  private readonly chosenStatus: Signal<AuthStatus | null>;
  private readonly isSignedOut: Signal<boolean>;
  private readonly isElsewhere: Signal<boolean>;
  protected readonly responderProvider: Signal<Provider | undefined>;
  private readonly stopReason: Signal<TeammateStopReason | null>;
  protected readonly chosenModel: Signal<string | null>;
  protected readonly chosenEffort: Signal<string | null>;
  protected readonly selectedModel: Signal<ProviderModel | undefined>;
  protected readonly providerDefaultChoice: Signal<string | null | undefined>;
  protected readonly effortLevels: Signal<readonly string[]>;
  protected readonly recommendedEffort: Signal<string | null>;
  protected readonly selectedEffort: Signal<string | null>;
  protected readonly effortName: Signal<string>;
  protected readonly speeds: Signal<readonly ProviderSpeed[]>;
  protected readonly chosenSpeed: Signal<string | null>;
  protected readonly defaultSpeed: Signal<string | null>;
  private readonly thread: Signal<ChatThread | null>;
  private readonly catalogFolder: Signal<string | null>;
  protected readonly speedNote: Signal<string | null>;
  private readonly memberMode: Signal<string | null>;
  protected readonly chosenMode: Signal<string | null>;
  protected readonly selectedMode: Signal<ProviderMode | undefined>;
  protected readonly modeName: Signal<string>;
  protected readonly defaultModeId: Signal<string | null>;
  protected readonly defaultModeName: Signal<string>;
  protected readonly defaultModeTag: Signal<string | null>;
  protected readonly offersDefaultMode: Signal<boolean>;
  protected readonly hasNoModes: Signal<boolean>;
  protected readonly unrestricted: Signal<boolean>;
  protected readonly planFirstOffered: Signal<boolean>;
  protected readonly planFirstRefusal: Signal<string | null>;
  protected readonly refusedModes: Signal<readonly RefusedMode[]>;
  protected readonly planFirst: Signal<boolean>;
  protected readonly accessName: Signal<string>;
  protected readonly accessGlyph: Signal<IconName>;
  protected readonly leftMode: Signal<ProviderMode | null>;
  protected readonly leftReply: Signal<Message | null>;
  protected readonly accessLeft: Signal<ProviderMode | null>;
  protected readonly accessText: Signal<string>;
  protected readonly accessTooltip: Signal<string>;
  protected readonly nextReplyFits: WritableSignal<boolean> = signal(false);
  protected readonly providers: Signal<readonly ProviderChoice[]>;
  protected readonly otherProviders: Signal<readonly ProviderChoice[]>;
  protected readonly selectedProvider: Signal<ProviderChoice | undefined>;
  protected readonly pickedProvider: Signal<ProviderChoice | undefined>;
  private readonly chosenProfileDir: Signal<string>;
  protected readonly chatContext: Signal<ChatContext | null>;
  protected readonly contextTeammate: Signal<string>;
  protected readonly imagesUnsupported: Signal<boolean>;
  protected readonly imagesLeftOut: Signal<readonly string[]>;
  protected readonly canCompose: Signal<boolean>;
  protected readonly sendHolds: Signal<readonly SendHold[]>;
  private readonly isReading: Signal<boolean>;
  protected readonly canSend: Signal<boolean>;
  protected readonly unavailableReason: Signal<string | null>;
  protected readonly startsUnprovided: Signal<boolean>;
  private readonly hasNoProvider: Signal<boolean>;
  protected readonly unlistedReason: Signal<string | null>;
  protected readonly defaultModelName: Signal<string | null>;
  protected readonly defaultModelLabel: Signal<string>;
  protected readonly planNote: Signal<string | null>;
  protected readonly summary: Signal<string>;
  protected readonly who: Signal<string>;
  protected readonly buttonLabel: Signal<string>;
  protected readonly providerLine: Signal<string | null>;
  protected readonly hasEfforts: Signal<boolean>;
  protected readonly effortRefusal: Signal<string | null>;
  protected readonly speedRefusal: Signal<string | null>;
  protected readonly modelName: Signal<string | null>;
  protected readonly fixedTeammateId: Signal<string | null>;
  private readonly catalogs: WritableSignal<ReadonlyMap<string, ModelCatalog>> = signal(new Map());
  private readonly accounts: Signal<TeammateAccounts | null>;

  public readonly conversationId: InputSignal<string> = input.required<string>();
  public readonly teammateId: InputSignal<string | null> = input<string | null>(null);
  public readonly fanOut: InputSignal<ComposerFanOut | null> = input<ComposerFanOut | null>(null);
  public readonly whileReplying: InputSignal<MessageDelivery | null> = input<MessageDelivery | null>(null);
  public readonly inPanel: InputSignal<boolean> = input<boolean>(false);

  protected readonly isFanOut: Signal<boolean> = computed(() => !Object.isNull(this.fanOut()));
  protected readonly replyingDelivery: Signal<MessageDelivery> = computed(() => this.whileReplying() ?? this.store.whileReplying());
  protected readonly reachId: string = `${Resources.composerReachIdPrefix}${ComposerComponent.count++}`;

  public constructor() {
    const store = this.store;
    this.fixedTeammateId = computed(() => this.teammateId()
      ?? store.teammate(store.conversation(this.conversationId())?.organizationChat?.teammateId ?? null)?.id ?? null);
    this.teammateMentions = computed(() => Object.isNull(this.fixedTeammateId()) && !this.isFanOut()
      ? store.teammates().map(t => new TeammateMention(t.id, t.name)) : []);
    this.namedText = computed(() => PickedMentions.named(this.value(), this.teammateMentions()));
    this.hasNoProvider = computed(() => store.loaded() && store.providers().length === 0);
    this.runningReply = computed(() => store.runningReplyOf(this.conversationId()));
    this.stopping = computed(() => this.fanOut()?.stopping() ?? store.isStopping(this.conversationId()));
    this.canStop = computed(() => this.fanOut()?.running() ?? store.canStop(this.conversationId()));
    this.isStopOff = computed(() => this.stopping() && Object.isNull(this.secretWaiting()));
    this.secretWaiting = computed(() => {
      if (Object.isNull(this.leaveWait()) || !this.sendHolds().includes(SendHold.ReadsModels))
        return null;
      const waits = store.modelListWaits();
      const chosen = this.catalogProvider();
      const read = this.unreadRecipients().map(t => new ModelListSource(t.providerId, null));
      if (this.modelsLoading() && !Object.isNull(chosen))
        read.push(new ModelListSource(chosen, this.catalogFolder()));
      return read.some(t => waits.has(t.key)) ? KeyringWait.textOf(navigator.platform, Resources.secretWaiting) : null;
    });
    this.activeResponderId = computed(() => {
      const id = this.fixedTeammateId() ?? store.answererOf(this.conversationId())?.id ?? null;
      return Object.isNull(store.teammate(id)) ? null : id;
    });
    const canAsk = (teammateId: string): boolean => [null, TeammateStopReason.SignedOut].includes(store.teammateStopReason(teammateId, this.conversationId()));
    this.addressed = computed(() => [...new Set(MentionResolver.resolve(this.namedText(), this.teammateMentions()).map(t => t.teammateId))]
      .filter(t => canAsk(t)).map(t => store.teammateIn(this.conversationId(), t)).filter((t): t is Teammate => !Object.isNull(t)),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
    this.several = computed(() => this.addressed().length > 1);
    this.settingsId = computed(() => {
      const addressed = this.addressed();
      return (addressed.find(t => t.id === this.openedId()) ?? addressed.at(0))?.id ?? this.activeResponderId();
    });
    this.responder = computed(() => store.teammateIn(this.conversationId(), this.settingsId()));
    this.isUnanswered = computed(() => Object.isNull(this.responder()) && !this.isFanOut());
    this.isUnknown = computed(() => this.isUnanswered()
      && (!store.loaded() || Object.isNull(store.conversation(this.conversationId())) || store.isGoingOn(this.conversationId())));
    this.isPickerOff = computed(() => this.isUnanswered() ? this.isUnknown() || this.hasNoProvider() : store.kinds().length === 0);
    this.firstTeammateStep = computed(() => this.isUnanswered() && !this.isUnknown() && !this.isStepClosed() && store.teammates().length === 0
      && store.enabledProviders().length > 0);
    this.isElsewhere = computed(() => store.teammate(this.settingsId())?.isOnAnotherProvider(this.memberSettings()) === true);
    this.responderProvider = computed(() => store.providers().find(t => t.id === this.responder()?.providerId));
    const responderStop = computed(() => {
      const responder = this.responder();
      return Object.isNull(responder) || !store.loaded() ? null : store.stopReasonOf(responder, this.conversationId());
    });
    this.stopReason = computed(() => responderStop() === TeammateStopReason.SignedOut ? null : responderStop());
    this.locked = computed(() => {
      const responder = this.responder();
      return !Object.isNull(responder) && !store.membersOf(this.conversationId()).some(t => t.teammateId === responder.id);
    });
    this.asksMode = computed(() => store.conversation(this.conversationId())?.asksModeOf(this.responder()?.id ?? null) === true);
    this.settingsLocked = computed(() => this.locked() || this.asksMode());
    this.modeNote = computed(() => this.asksMode() ? Resources.formatChooseMode(String(this.responder()?.name)) : null);
    this.memberSettings = computed(() => {
      const id = this.settingsId();
      return store.membersOf(this.conversationId()).find(t => t.teammateId === id)?.settings ?? null;
    });
    this.responderSettings = computed(() => this.responder()?.settingsWith(this.memberSettings()) ?? null);
    const accountReader = new TeammateAccountReader(store, this.clock);
    this.accounts = computed(() => {
      const responder = this.responder();
      const settings = this.responderSettings();
      return Object.isNull(responder) || Object.isNull(settings) ? null : accountReader.read(this.conversationId(), responder, settings);
    });
    const away = computed(() => {
      const responder = this.responder();
      const next = this.accounts()?.next ?? null;
      return Object.isNull(responder) || Object.isNull(next) || !accountReader.isOfAnotherKind(responder, next) ? null : next;
    });
    this.awayKind = computed(() => {
      const next = away();
      return Object.isNull(next) ? null : ProviderChoice.kindNameOf(next.provider, store.kinds());
    });
    this.awayNames = computed(() => {
      const next = away();
      if (Object.isNull(next))
        return [];
      const { provider, entry } = next;
      const catalog = store.modelCatalogs.loadedOf(provider.kind, provider.id);
      const effort = entry.effort ?? catalog?.selectedEffortOf(entry.model) ?? null;
      return [this.formatter.modelName(entry.model, provider.kind, store.kinds(), catalog, catalog?.defaultModelName ?? null),
        ...Object.isNull(effort) ? [] : [ModelCatalog.effortNameIn(catalog, entry.model, effort)]];
    });
    this.shownSettings = computed(() => {
      const responder = this.responder();
      const settings = this.responderSettings();
      return Object.isNull(responder) || Object.isNull(settings) || !Object.isNull(away()) ? settings
        : accountReader.nextSettings(this.conversationId(), responder, settings, this.accounts());
    });
    this.memberTeammates = computed(() => NameOrder.sort(store.membersOf(this.conversationId())
      .map(t => store.teammateIn(t.chatId, t.teammateId)).filter((t): t is Teammate => !Object.isNull(t)), t => t.name));
    this.candidates = computed(() => {
      if (!Object.isNull(this.fixedTeammateId()) || this.isFanOut())
        return [];
      const members = this.memberTeammates();
      const candidates = new TeammateCandidates();
      const options = (section: string) => (teammate: Teammate): IMentionCandidateOptions =>
        ({ initials: TeammateName.initials(teammate.name), color: store.teammateColorOf(teammate.id), section,
          unavailable: !Object.isNull(store.stopReasonOf(teammate, this.conversationId())) });
      return [
        ...candidates.of(members, options(Resources.conversationMembersLabel)),
        ...candidates.of(store.teammates().filter(t => !members.some(u => u.id === t.id)), options(Resources.otherTeammatesLabel))
      ];
    });
    this.chosenKind = computed(() => this.responderProvider()?.kind ?? null);
    this.chosenDescriptor = computed(() => store.kinds().find(t => t.id === this.chosenKind()));
    this.chosenProvider = computed(() => this.responder()?.providerId ?? null);
    this.catalogProvider = computed(() => {
      const next = this.accounts()?.next ?? null;
      return Object.isNull(next) || !Object.isNull(away()) ? this.chosenProvider() : next.provider.id;
    });
    this.chosenStatus = computed(() => store.providers().find(t => t.id === this.chosenProvider())?.authStatus ?? null);
    this.isSignedOut = computed(() => !this.several() && responderStop() === TeammateStopReason.SignedOut && this.catalog().saysSignedOut);
    this.chosenModel = computed(() => this.shownSettings()?.model ?? null);
    this.chosenEffort = computed(() => this.shownSettings()?.effort ?? null);
    this.thread = computed(() => this.threadOf(this.chosenKind(), this.catalogProvider(), this.responder()?.id ?? null, this.chosenModel(),
      this.chosenEffort()));
    this.catalogFolder = computed(() => this.chosenDescriptor()?.followsOwnConfig === true || this.chosenStatus() === AuthStatus.LoggedOut ? store.folderOf(this.conversationId()) : null);
    this.selectedModel = computed(() => ProviderModel.findIn(this.catalog().models, this.chosenModel()));
    this.providerDefaultChoice = computed(() => {
      const responder = this.responder();
      const own = this.isElsewhere() ? null : responder?.model ?? null;
      const catalog = this.catalog();
      if (Object.isNull(own) || catalog.isAlias(ProviderModel.findIn(catalog.models, own)))
        return own;
      return catalog.isAlias(this.selectedModel()) ? this.chosenModel() : undefined;
    });
    this.effortLevels = computed(() => this.catalog().effortLevelsOf(this.chosenModel()));
    this.recommendedEffort = computed(() => this.catalog().defaultEffortOf(this.chosenModel()));
    this.selectedEffort = computed(() => this.chosenEffort() ?? this.thread()?.effort ?? this.catalog().selectedEffortOf(this.chosenModel()));
    this.effortName = computed(() => {
      const thread = this.thread();
      return Object.isNull(thread) ? this.catalog().effortName(this.chosenModel(), this.chosenEffort()) : this.catalog().effortName(thread.model, thread.effort);
    });
    this.providers = computed(() => ProviderChoice.saved(store.enabledProviders(), store.kinds()).filter(t => t.kind === this.chosenKind()));
    this.otherProviders = computed(() => ProviderChoice.saved(store.enabledProviders().filter(t => t.kind !== this.chosenKind() && ![AuthStatus.LoggedOut, AuthStatus.Expired].includes(t.authStatus)), store.kinds()));
    this.selectedProvider = computed(() => this.providers().find(t => t.providerId === this.chosenProvider()));
    this.pickedProvider = computed(() => store.memberMoves().get(Resources.formatNoticeKey(this.conversationId(), String(this.responder()?.id))) ?? this.selectedProvider());
    this.chosenProfileDir = computed(() => String(this.responderProvider()?.profileDir));
    this.chatContext = computed(() => this.several() || this.isUnanswered() ? null : store.contextOf(this.conversationId(), this.settingsId()));
    this.contextTeammate = computed(() => String(this.responder()?.name));
    const hasImages = computed(() => this.attachments().some(t => t.isImage));
    const recipients = computed(() => {
      const mentioned = MentionResolver.resolve(this.namedText(), this.teammateMentions()).map(t => store.teammateIn(this.conversationId(), t.teammateId))
        .filter((t): t is Teammate => !Object.isNull(t));
      const responder = this.responder();
      return mentioned.length > 0 || Object.isNull(responder) ? mentioned : [responder];
    });
    const parties = computed(() => [...new Set([...this.memberTeammates(), ...recipients()])].filter(t => canAsk(t.id)));
    const takesImages = (teammate: Teammate): boolean | null => {
      const model = teammate.settingsWith(store.membersOf(this.conversationId()).find(t => t.teammateId === teammate.id)?.settings ?? null).model;
      return ProviderModel.findIn(this.catalogOf(teammate)?.models ?? [], model)?.supportsImages ?? null;
    };
    this.imagesUnsupported = computed(() => {
      const answers = parties().map(takesImages);
      return hasImages() && answers.length > 0 && answers.every(t => t === false);
    });
    this.imagesLeftOut = computed(() => hasImages() ? recipients().filter(t => takesImages(t) === false).map(t => t.name) : []);
    effect(() => {
      const members = this.memberTeammates().filter(t => Object.isNull(store.providerStopReason(t.providerId)));
      const next = this.accounts()?.next?.provider;
      const wanted = [...members, ...[...this.addressed(), ...hasImages() ? parties() : []].filter(t => this.isListable(t.providerId))]
        .map(t => new CatalogSource(store.providerOf(t).kind, t.providerId));
      if (!Object.isUndefined(next))
        wanted.push(new CatalogSource(next.kind, next.id));
      const loaded = untracked(() => this.catalogs());
      const resynced = this.resynced();
      const fresh = resynced !== this.catalogsResynced;
      this.catalogsResynced = resynced;
      for (const source of wanted) {
        const key = ComposerComponent.catalogKey(source.kind, source.providerId);
        if (fresh || !loaded.has(key))
          this.catalogReads.follow(key, store.modelCatalogs.load(source.kind, source.providerId), t => this.catalogs.update(u => new Map(u).set(key, t)));
      }
    });
    this.canCompose = computed(() => !this.preparing() && !this.restoring());
    this.sendHolds = computed(() => {
      const editing = this.editing();
      const isNew = Object.isNull(editing);
      const holds = new Map<SendHold, boolean>()
        .set(SendHold.Preparing, this.preparing())
        .set(SendHold.ReadsDraft, this.restoring())
        .set(SendHold.ReadsChat, store.isLoadingChat(this.conversationId()))
        .set(SendHold.Acting, this.fanOut()?.stopping() === true || store.isActingIn(this.conversationId()))
        .set(SendHold.NoKind, store.kinds().length === 0)
        .set(SendHold.GoesOn, store.isGoingOn(this.conversationId()))
        .set(SendHold.NoTeammate, isNew && this.isUnanswered() && recipients().length === 0 && !store.isGoingOn(this.conversationId()))
        .set(SendHold.AsksMode, isNew && recipients().some(t => store.conversation(this.conversationId())?.asksModeOf(t.id) === true))
        .set(SendHold.ReadsModels, isNew && (this.modelsLoading() || this.unreadRecipients().length > 0
          || recipients().some(t => store.memberMoves().has(Resources.formatNoticeKey(this.conversationId(), t.id)))))
        .set(SendHold.ImagesUnsupported, isNew && this.imagesUnsupported())
        .set(SendHold.SignedOut, isNew && this.isSignedOut() && !this.isCommand())
        .set(SendHold.TeammateStopped, isNew && !Object.isNull(this.stopReason()) && !this.isCommand())
        .set(SendHold.Empty, String.isNullOrWhitespace(this.text()) && this.attachments().length === 0 && (editing?.message.attachments.length ?? 0) === 0);
      return [...holds].filter(([, isHeld]) => isHeld).map(([hold]) => hold);
    });
    this.isReading = computed(() => this.sendHolds().some(t => ComposerComponent.isRead(t)));
    this.canSend = computed(() => this.sendHolds().every(t => ComposerComponent.isRead(t)
      || (t === SendHold.Acting && this.isReading() && store.isOnlyStoppingIn(this.conversationId()))));
    this.startsUnprovided = computed(() => {
      const chat = store.conversation(this.conversationId());
      return this.hasNoProvider() && Object.isNullOrUndefined(chat?.responder) && Object.isNullOrUndefined(chat?.inheritance);
    });
    this.unavailableReason = computed(() => {
      if (this.hasNoProvider())
        return Resources.formatNoProviderYet(store.foundKindNames());
      const responder = this.responder();
      const stopped = this.stopReason();
      if (!Object.isNull(responder) && !Object.isNull(stopped))
        return Resources.formatTeammateCannotAnswer(responder.name,
          Resources.formatStopReason(stopped, this.responderProvider()?.label ?? Resources.itsProviderLabel));
      const name = this.chosenDescriptor()?.displayName;
      if (Object.isUndefined(name))
        return null;
      const catalog = this.catalog();
      if (this.isSignedOut())
        return Resources.formatProviderNotSignedIn(name);
      return !this.modelsLoading() && catalog.failed && catalog.models.length === 0 ? Resources.formatProviderModelsUnavailable(name) : null;
    });
    this.unlistedReason = computed(() => {
      const descriptor = this.chosenDescriptor();
      const catalog = this.catalog();
      if (Object.isUndefined(descriptor) || this.modelsLoading() || !catalog.unlisted && !catalog.empty && !catalog.awaitsTurn)
        return null;
      if (catalog.empty)
        return Resources.formatWithPlanChange(Resources.formatModelsCameBackEmpty(descriptor.displayName), descriptor.id, this.chosenProfileDir());
      if (catalog.awaitsTurn)
        return Resources.formatModelsAwaitFirstReply(descriptor.displayName);
      return Resources.formatModelsNotListed(descriptor.displayName);
    });
    this.defaultModelName = computed(() => {
      const thread = this.thread();
      return Object.isNull(thread) ? this.chosenDescriptor()?.defaultModelName ?? this.catalog().defaultModelName
        : ProviderModel.findIn(this.catalog().models, thread.model)?.displayName ?? ProviderModel.nameOf(thread.model);
    });
    this.defaultModelLabel = computed(() => this.defaultModelName() ?? Resources.providerDefaultModel);
    this.planNote = computed(() => {
      const note = this.modelsLoading() ? null : this.catalog().planNote(this.defaultModelLabel());
      const kind = this.chosenKind();
      return Object.isNull(note) || Object.isNull(kind) ? null : Resources.formatWithPlanChange(note, kind, this.chosenProfileDir());
    });
    this.hasEfforts = computed(() => this.effortLevels().length > 0 || !Object.isNull(this.chosenEffort() ?? this.catalog().selectedEffortOf(this.chosenModel())));
    this.speeds = computed(() => this.catalog().speedsOf(this.chosenModel()));
    this.effortRefusal = computed(() => AbilityRefusal.of(this.chosenDescriptor(), ProviderAbility.ChooseEffort, Resources.changeEffortAction));
    this.speedRefusal = computed(() => AbilityRefusal.of(this.chosenDescriptor(), ProviderAbility.ChooseSpeed, Resources.changeSpeedAction));
    this.chosenSpeed = computed(() => this.shownSettings()?.speed ?? null);
    this.defaultSpeed = computed(() => this.catalog().defaultSpeedOf(this.thread()?.model ?? this.chosenModel()));
    this.speedNote = computed(() => {
      const speed = this.store.chatSpeedOf(this.conversationId(), String(this.responder()?.id));
      if (Object.isNull(speed) || Object.isNull(speed.unavailable) || Object.isNull(this.chosenSpeed()))
        return null;
      const served = speed.served;
      return Resources.formatSpeedUnavailable(speed.unavailable,
        Object.isNull(served) ? null : this.speeds().find(t => t.id === served)?.name ?? Resources.formatEffort(served));
    });
    this.memberMode = computed(() => store.membersOf(this.conversationId()).find(t => t.teammateId === this.responder()?.id)?.mode ?? null);
    this.chosenMode = computed(() => {
      const responder = this.responder();
      if (Object.isNull(responder) || this.asksMode())
        return null;
      return this.catalog().keptMode(this.memberMode(), this.chosenDescriptor()) ?? this.followedModeOf(responder);
    });
    this.selectedMode = computed(() => this.asksMode() ? undefined : this.catalog().modeOf(this.chosenMode()));
    this.modeName = computed(() => {
      const chosen = this.chosenMode();
      if (this.asksMode())
        return Resources.choosePermissionsLabel;
      return this.selectedMode()?.name ?? (Object.isNull(chosen) ? Resources.permissionsLabel : Resources.formatUnlisted(chosen));
    });
    this.defaultModeId = computed(() => this.followedModeOf(this.responder()) ?? this.catalog().defaultMode);
    this.defaultModeName = computed(() => this.followsDefaultMode(this.responder()) ? Resources.defaultModeTag
      : Resources.formatOwnDefaultMode(String(this.responder()?.name)));
    this.defaultModeTag = computed(() => this.asksMode() ? null : this.defaultModeName());
    this.offersDefaultMode = computed(() => !Object.isNull(this.memberMode()) && this.chosenMode() === this.memberMode()
      && Object.isUndefined(this.catalog().modeOf(this.defaultModeId())));
    this.hasNoModes = computed(() => this.catalog().modes.length === 0 && !this.offersDefaultMode());
    this.unrestricted = computed(() => this.selectedMode()?.unrestricted === true);
    this.planFirstOffered = computed(() => !this.several() && !Object.isNull(this.catalog().planMode) && this.selectedMode()?.readOnly !== true);
    this.refusedModes = computed(() => RefusedMode.of(this.chosenDescriptor(), this.catalog().modes));
    this.planFirstRefusal = computed(() => this.several() || this.selectedMode()?.readOnly === true ? null
      : AbilityRefusal.of(this.chosenDescriptor(), ProviderAbility.PlanMode, Resources.planFirstAction));
    this.planFirst = computed(() => this.planFirstOffered() && store.conversation(this.conversationId())?.plansFirst(String(this.responder()?.id)) === true);
    this.recipientModes = computed(() => {
      const modes = new Map<string, RecipientMode>();
      for (const teammate of this.addressed())
        modes.set(teammate.id, this.modeOf(teammate));
      return modes;
    });
    this.unreadRecipients = computed(() => this.addressed()
      .filter(t => this.isListable(t.providerId) && Object.isUndefined(this.catalogOf(t))));
    this.chatPlanFirstOffered = computed(() => this.addressed().map(t => this.catalogOf(t)).some(t => !Object.isUndefined(t) && !Object.isNull(t.planMode)));
    this.chatPlanFirst = computed(() => store.conversation(this.conversationId())?.planFirst === true);
    this.warns = computed(() => this.several() ? [...this.recipientModes().values()].some(t => t.unrestricted) : this.unrestricted() && !this.planFirst());
    this.accessName = computed(() => {
      if (!this.several())
        return this.planFirst() && !this.asksMode() ? Resources.planFirstLabel : this.modeName();
      const names = new Set([...this.recipientModes().values()].map(t => t.name));
      return names.size === 1 ? [...names].join(String.empty) : Resources.mixedPermissionsLabel;
    });
    this.leftMode = computed(() => {
      const responder = this.responder();
      return Object.isNull(responder) ? null : this.leftModeOf(responder, this.catalog(), this.selectedMode(), this.chosenDescriptor()?.id);
    });
    this.leftReply = computed(() => {
      const responder = this.responder();
      return Object.isNull(responder) || Object.isNull(this.leftMode()) ? null : this.store.startedReplyOf(this.conversationId(), responder.id);
    });
    this.accessLeft = computed(() => this.several() ? null : this.leftMode());
    this.accessText = computed(() => Object.isNull(this.accessLeft()) ? this.accessName() : `${this.accessName()}${Resources.nextReplySuffix}`);
    this.accessTooltip = computed(() => {
      const left = this.accessLeft();
      return Object.isNull(left) ? Resources.chatPermissionsLabel : Resources.formatReplyGoesOnIn(left.name);
    });
    this.accessGlyph = computed(() => !Object.isNull(this.accessLeft()) ? Resources.nextReplyModeGlyph : this.warns() ? Resources.unrestrictedModeGlyph
      : !this.several() && this.planFirst() ? Resources.planFirstGlyph : Resources.permissionsGlyph);
    this.modelName = computed(() => {
      const chosen = this.chosenModel();
      const fallback = this.defaultModelName();
      return Object.isNull(chosen) ? fallback : this.selectedModel()?.displayName
        ?? (!Object.isNull(fallback) && this.catalog().knowsModels ? Resources.formatModelNotAvailable(fallback, ProviderModel.nameOf(chosen)) : ProviderModel.nameOf(chosen));
    });
    this.who = computed(() => {
      if (this.several())
        return this.addressed().map(t => Resources.formatMention(t.name)).join(Resources.teammateNamesSeparator);
      const responder = this.responder();
      return !Object.isNull(responder) ? Resources.formatMention(responder.name)
        : this.isUnknown() ? String.empty : this.hasNoProvider() ? Resources.noProviderAddedLabel : Resources.chooseResponderLabel;
    });
    this.buttonLabel = computed(() => this.several() || this.isUnanswered() ? this.who()
      : !Object.isNull(this.awayKind()) ? [this.who(), ...this.awayNames()].join(Resources.titleSeparator)
      : [this.who(), this.modelName(), ...this.hasEfforts() && Object.isNull(this.effortRefusal()) ? [this.effortName()] : []]
        .filter(t => !Object.isNull(t)).join(Resources.titleSeparator));
    this.providerLine = computed(() => {
      const accounts = this.accounts();
      if (Object.isUndefined(this.chosenDescriptor()) || Object.isNull(accounts) || this.several())
        return null;
      const { provider, usage, hasRoom } = accounts.inUse;
      const left = hasRoom || accounts.areUsedUp ? this.usage.leftLabel(usage, this.store.poolNameOf(usage)) : null;
      const name = provider.id === this.chosenProvider() ? this.providerNameOf(provider) : ProviderChoice.ofProvider(provider, store.kinds()).menuLabel;
      return [name, left].filter(t => !Object.isNull(t)).join(Resources.titleSeparator);
    });
    this.summary = computed(() => {
      const responder = this.responder();
      if (this.several() || Object.isNull(responder))
        return this.who();
      const next = away();
      const provider = Object.isNull(next) ? this.selectedProvider() : ProviderChoice.ofProvider(next.provider, store.kinds());
      const model = Object.isNull(next) ? this.modelName() : null;
      const parts = [responder.name, ...this.awayNames()];
      if (!Object.isNull(model))
        parts.push(model);
      if (Object.isNull(next) && !Object.isNull(this.chosenEffort()))
        parts.push(this.effortName());
      if (!Object.isUndefined(provider))
        parts.push(provider.fullLabel);
      if (this.unrestricted())
        parts.push(this.modeName());
      return parts.join(Resources.titleSeparator);
    });

    const listsModels = computed(() => this.isListable(this.catalogProvider()));
    effect(() => {
      this.chosenKind();
      this.catalogProvider();
      this.catalogFolder();
      listsModels();
      untracked(() => this.loadModels());
    });
    effect(() => {
      if (this.hasNoProvider() && store.kinds().length > 0)
        untracked(() => void store.searchFoundKinds());
    });
    const goesOn = computed(() => this.shown() && store.canGoOn(this.conversationId()));
    effect(() => {
      const id = this.conversationId();
      if (goesOn())
        untracked(() => void store.goOn(id));
    });
    effect(() => {
      const id = this.conversationId();
      untracked(() => this.restore(id));
    });
    effect(() => {
      if (!this.showsEndedEdit() || this.preparing())
        return;
      untracked(() => {
        const left = this.editedDraft();
        if (Object.isNull(left)) {
          this.endEdit();
          return;
        }
        this.editingSignal.set(null);
        this.value.set(String.empty);
        this.chatDrafts.append(left);
      });
    });
    effect(onCleanup => {
      if (this.holdsEdit())
        onCleanup(this.context.registerUnsavedText());
    });
    effect(() => {
      const offer = store.rewoundDraft();
      if (!Object.isNull(offer) && !this.restoring() && !this.preparing() && offer.conversationId === this.conversationId())
        untracked(() => this.receive(offer));
    });
    effect(() => {
      const flag = this.flags.asked();
      if (!Object.isNull(flag) && !this.restoring() && !this.preparing() && flag.chatId === this.conversationId())
        untracked(() => {
          this.flags.ask(null);
          this.answerFlag(flag);
        });
    });
    const doubted = computed(() => this.chosenStatus() === AuthStatus.LoggedOut ? this.chosenProvider()
      : this.catalog().signedIn === false ? this.catalogProvider() : null);
    effect(() => {
      const id = doubted();
      if (!Object.isNull(id))
        untracked(() => void store.recheckSignIn(id));
    });
    let waiting: string | null = null;
    effect(() => {
      const id = this.chosenProvider();
      const status = this.chosenStatus();
      const isBack = status === AuthStatus.LoggedIn && !Object.isNull(id) && waiting === id;
      waiting = Object.isNull(status) || status === AuthStatus.LoggedIn ? null : id;
      if (isBack)
        untracked(() => this.loadModels(true, true));
    });
    const refocused = (): void => {
      const id = doubted();
      if (!Object.isNull(id))
        void store.recheckSignIn(id);
      if (this.catalog().signedIn === false || this.chosenDescriptor()?.followsOwnConfig === true)
        this.loadModels(true, true);
    };
    globalThis.addEventListener("focus", refocused);
    const unwatchReplies = store.onReplyEnded(t => {
      if ((this.catalog().awaitsTurn || this.chosenDescriptor()?.followsOwnConfig === true) && t.provenance?.requested.kind === this.chosenKind()
        && t.provenance.providerId === this.catalogProvider())
        this.loadModels(true, true);
    });
    const unwatchResync = EngineResync.on(this.context, () => {
      this.loadModels(true, true);
      this.resynced.update(t => t + 1);
    });
    const status = PlanUsageStatus.of(this.context);
    effect(() => {
      const conversationId = this.conversationId();
      if (store.shownConversationId() !== conversationId)
        return;
      const accounts = this.accounts();
      const shown = Object.isNull(accounts) ? UsageFormatterService.hidden : this.planStatusOf(accounts);
      const unread = accounts?.all.filter(t => Object.isNull(t.usage)) ?? [];
      untracked(() => {
        if (Object.isNull(this.stopReason()))
          for (const { provider } of unread)
            void store.readPlanUsage(provider.kind, provider.id);
        status?.show(conversationId, shown);
      });
    });
    afterNextRender(() => {
      this.fitObserver.observe(this.host);
      this.fitObserver.observe(this.addButton().nativeElement);
    });
    effect(() => {
      const gauge = this.gauge();
      untracked(() => {
        if (Object.isUndefined(gauge))
          afterNextRender(() => this.refold(), { injector: this.injector });
        else
          this.fitObserver.observe(gauge.labelElement);
      });
    });
    effect(() => {
      this.buttonLabel();
      this.accessText();
      this.providerLine();
      this.shownEnd();
      this.stopButton();
      this.editing();
      this.replyingDelivery();
      untracked(() => afterNextRender(() => this.refold(), { injector: this.injector }));
    });
    inject(DestroyRef).onDestroy(() => {
      this.leaveWait()?.();
      this.fitObserver.disconnect();
      this.catalogReads.release();
      this.chosenCatalogRead.release();
      status?.release(this.conversationId());
      globalThis.removeEventListener("focus", refocused);
      unwatchReplies();
      unwatchResync();
      this.close();
    });
    effect(onCleanup => {
      const conversationId = this.conversationId();
      onCleanup(untracked(() => CommandTargetsService.of(this.context).provideComposer(conversationId, () => this.focusBox(), () => this.isFresh(conversationId),
        () => this.openSettings(), () => this.isTyping(), t => this.quote(t))));
    });
    effect(() => {
      if (!this.shown() || !this.focusOnShow())
        return;
      this.focusOnShow.set(false);
      untracked(() => this.box().nativeElement.focus());
    });
    effect(() => {
      if (this.store.kindsFailed())
        return;
      untracked(() => {
        const retry = this.retry()?.nativeElement;
        if (!Object.isUndefined(retry) && retry === retry.ownerDocument.activeElement)
          this.box().nativeElement.focus();
      });
    });
  }

  public stopOnEscape(event: KeyboardEvent): void {
    const target = event.target;
    if (event.key !== Resources.escapeKey || event.defaultPrevented || event.isComposing || !(target instanceof Element) || this.ownsEscape(target))
      return;
    if (!Object.isNull(this.editing()) && this.card().nativeElement.contains(target)) {
      event.preventDefault();
      this.cancelEditing();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !this.canStop() && Object.isNull(this.secretWaiting()) || this.isStopOff())
      return;
    event.preventDefault();
    void this.stop();
  }

  private ownsEscape(target: Element): boolean {
    return target !== this.box().nativeElement && !Object.isNull(target.closest(Resources.escapeOwnersSelector));
  }

  private openSettings(): void {
    if (this.isPickerOff())
      return;
    this.opensAtRefresh.set(true);
    this.picker().openFocusing(Resources.programFocusOrigin);
    afterNextRender(() => this.opensAtRefresh.set(false), { injector: this.injector });
  }

  private isTyping(): boolean {
    return document.hasFocus() && document.activeElement === this.box().nativeElement && !String.isNullOrWhitespace(this.text());
  }

  private focusBox(): void {
    if (untracked(this.shown))
      this.box().nativeElement.focus();
    else
      this.focusOnShow.set(true);
  }

  private static catalogKey(kind: string, providerId: string | null): string {
    return JSON.stringify([kind, providerId]);
  }

  private static emptyCatalog(): ModelCatalog {
    return new ModelCatalog([], 0, false);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (!event.isComposing)
      this.endComposing();
    if (event.isComposing || this.box().nativeElement.getAttribute(Resources.expandedAttribute) === Resources.trueValue)
      return;
    if (event.key === Resources.arrowUpKey)
      this.editLastWaiting(event);
    if (event.key !== Resources.enterKey)
      return;
    const delivery = this.deliveryOf(event);
    if (Object.isUndefined(delivery))
      return;
    event.preventDefault();
    if (!event.repeat)
      void this.send(delivery);
  }

  protected sendAs(delivery: MessageDelivery | null): Promise<void> {
    return this.send(delivery);
  }

  protected submitShortcut(): string {
    return this.store.sendKey() === SendKey.ModEnter
      ? Resources.formatShortcut(this.isMac ? Resources.macModifierKey : Resources.ctrlModifierKey, Resources.enterKey) : Resources.enterKey;
  }

  protected shortcutOf(delivery: MessageDelivery): string | null {
    const modifier = this.isMac ? Resources.macModifierKey : Resources.ctrlModifierKey;
    const modEnter = this.store.sendKey() === SendKey.ModEnter;
    if (delivery === this.replyingDelivery())
      return this.submitShortcut();
    if (delivery === MessageDelivery.Queue)
      return Resources.formatShortcut(Resources.altModifierKey, Resources.enterKey);
    if (delivery === MessageDelivery.StopAndSend)
      return modEnter ? Resources.formatShortcut(modifier, Resources.shiftModifierKey, Resources.enterKey) : Resources.formatShortcut(modifier, Resources.enterKey);
    return null;
  }

  protected editWaiting(waiting: WaitingMessage): void {
    this.filesRefused.set(false);
    this.sentEdit.set(null);
    this.editingSignal.set(waiting);
    this.flags.answerWaiting(waiting.chatId, waiting.message.answeredFlagIds);
    this.fill(waiting.message.text);
    this.box().nativeElement.focus();
  }

  protected answerFlag(flag: PersonFlag): void {
    this.box().nativeElement.focus();
    if (this.preparing())
      return;
    if (this.editing()?.message.answersQuestion === true) {
      this.answerApart(flag);
      return;
    }
    const text = this.text();
    const tracked = this.flags.answeredIn(flag.chatId, text).map(t => Resources.formatFlagQuote(t));
    const isNew = this.flags.answer(flag, text);
    if (!isNew)
      return;
    if (Object.isNull(flag.suggestedAnswer))
      this.edit(this.flagAnswerOf(flag, tracked, this.namedText()));
    else
      this.suggest(this.suggestionOf(flag, flag.suggestedAnswer, text, this.namedText()));
  }

  private answerApart(flag: PersonFlag): void {
    const { conversationId, text, attachments } = this.draft.take();
    const answered = this.flags.answeredIn(flag.chatId, text);
    if (answered.some(t => t.id === flag.id))
      return;
    this.flags.answer(flag, this.text());
    const answer = Object.isNull(flag.suggestedAnswer) ? this.flagAnswerOf(flag, answered.map(t => Resources.formatFlagQuote(t)), text)
      : this.suggestionOf(flag, flag.suggestedAnswer, text, text).text;
    this.draft.edit(new ComposerDraft(conversationId, answer, attachments, this.flags.answeredIn(flag.chatId, answer)));
  }

  protected onInput(event: Event): void {
    if (!(event instanceof InputEvent) || !Resources.historyInputTypes.includes(event.inputType))
      return;
    this.flags.takeUp(this.shownConversationId, this.box().nativeElement.value, event.inputType === Resources.historyRedoInputType);
    this.changed();
  }

  private suggestionOf(flag: PersonFlag, answer: string, draft: string, sent: string): AnswerSuggestion {
    const name = this.teammateMentions().find(t => t.teammateId === flag.teammateId)?.name;
    if (Object.isUndefined(name) || this.reachesWithAndWithoutAnswer(flag, ComposerComponent.unnamedSuggestionOf(flag, answer, sent)))
      return ComposerComponent.unnamedSuggestionOf(flag, answer, draft);
    return this.reachesWithAndWithoutAnswer(flag, AnswerSuggestion.under(sent, flag, name, answer)) ? AnswerSuggestion.under(draft, flag, name, answer)
      : AnswerSuggestion.above(draft, flag, name, answer);
  }

  private static unnamedSuggestionOf(flag: PersonFlag, answer: string, draft: string): AnswerSuggestion {
    return AnswerSuggestion.endsInCode(draft) ? AnswerSuggestion.above(draft, flag, undefined, answer) : AnswerSuggestion.under(draft, flag, undefined, answer);
  }

  private suggest(suggestion: AnswerSuggestion): void {
    this.insert(suggestion.inserted, suggestion.position, suggestion.start, suggestion.end);
  }

  private quote(markdown: string): void {
    const quote = MessageQuote.of(markdown);
    this.focusBox();
    if (!this.canCompose() || !untracked(this.shown)) {
      this.chatDrafts.append(new ComposerDraft(this.conversationId(), quote, []));
      return;
    }
    const position = this.box().nativeElement.selectionEnd;
    const inserted = MessageQuote.at(this.text(), position, quote);
    this.insert(inserted, position, position + inserted.length, position + inserted.length);
  }

  private insert(inserted: string, position: number, start: number, end: number): void {
    const box = this.box().nativeElement;
    box.setSelectionRange(position, position);
    if (!box.ownerDocument.execCommand(Resources.insertTextCommand, false, inserted)) {
      box.setRangeText(inserted, position, position, Resources.selectionEnd);
      box.dispatchEvent(new Event(Resources.inputEvent, { bubbles: true }));
    }
    box.setSelectionRange(start, end);
    box.dispatchEvent(new KeyboardEvent(Resources.keyUpEvent));
    box.scrollTop = ComposerComponent.heightTo(box, end) - box.clientHeight;
  }

  private static isPictureOf(file: File, text: string): boolean {
    const written = text.trim();
    return file.name === Resources.pastedPictureName && written.length > 0 && written.split(Resources.slash).at(-1) !== file.name;
  }

  private static heightTo(box: HTMLTextAreaElement, end: number): number {
    const probe = box.ownerDocument.createElement(Resources.textAreaTag);
    probe.className = box.className;
    for (const { name, value } of box.attributes)
      if (name.startsWith(Resources.scopeAttributePrefix))
        probe.setAttribute(name, value);
    Object.assign(probe.style, { position: "absolute", width: `${box.clientWidth}px`, height: "0", minHeight: "0", visibility: "hidden" });
    probe.value = box.value.slice(0, end);
    box.after(probe);
    const height = probe.scrollHeight;
    probe.remove();
    return height;
  }

  private reachesWithAndWithoutAnswer(flag: PersonFlag, suggestion: AnswerSuggestion): boolean {
    return this.reaches(flag, suggestion.text) && this.reaches(flag, suggestion.rest);
  }

  private reaches(flag: PersonFlag, text: string): boolean {
    const named = MentionResolver.resolve(text, this.teammateMentions());
    const editing = this.editing();
    const responderId = Object.isNull(editing) || editing.message.answersQuestion ? this.activeResponderId() : editing.message.responderTeammateId;
    return named.length === 0 ? flag.teammateId === responderId : named.some(t => t.teammateId === flag.teammateId);
  }

  private flaggerToNameIn(text: string, flag: PersonFlag): string | undefined {
    return this.reaches(flag, text) ? undefined : this.teammateMentions().find(t => t.teammateId === flag.teammateId)?.name;
  }

  private flagAnswerOf(flag: PersonFlag, tracked: readonly string[], text: string): string {
    const lines = text.split(Resources.lineSeparator);
    let end = 0;
    for (const [index, line] of lines.entries()) {
      if (tracked.includes(line))
        end = index + 1;
      else if (line.trim().length > 0)
        break;
    }
    const kept = lines.slice(end);
    const first = kept.findIndex(t => t.trim().length > 0);
    const body = end === 0 ? text : first < 0 ? String.empty : kept.slice(first).join(Resources.lineSeparator);
    const quotes = end === 0 ? [Resources.formatFlagQuote(flag)] : [lines.slice(0, end).join(Resources.lineSeparator), Resources.formatFlagQuote(flag)];
    const unnamed = Resources.formatFlagAnswer(quotes, undefined, body);
    const name = this.flaggerToNameIn(unnamed, flag);
    return Object.isUndefined(name) ? unnamed : Resources.formatFlagAnswer(quotes, name, body);
  }

  protected cancelEditing(): void {
    this.endEdit();
    this.box().nativeElement.focus();
  }

  private showsEndedEdit(): boolean {
    return Object.isNull(this.editing()) && !Object.isNull(this.editingSignal());
  }

  private endEdit(): void {
    this.editingSignal.set(null);
    this.fill(String.empty);
    this.showArrived();
  }

  private editLastWaiting(event: KeyboardEvent): void {
    const last = this.store.waitingOf(this.conversationId()).at(-1);
    if (this.restoring() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || this.text().length > 0 || this.attachments().length > 0 || Object.isUndefined(last)
      || last.isGoing || last.clips.length > 0)
      return;
    event.preventDefault();
    this.editWaiting(last);
  }

  private deliveryOf(event: KeyboardEvent): MessageDelivery | null | undefined {
    const modified = event.ctrlKey || event.metaKey;
    const modEnter = this.store.sendKey() === SendKey.ModEnter;
    if (Object.isNull(this.runningReply()) || !Object.isNull(this.editing()))
      return event.shiftKey || (modEnter && !modified) ? undefined : null;
    if (event.altKey && !modified && !event.shiftKey)
      return MessageDelivery.Queue;
    if (modEnter)
      return !modified ? undefined : event.shiftKey ? MessageDelivery.StopAndSend : null;
    if (event.shiftKey)
      return undefined;
    return modified ? MessageDelivery.StopAndSend : null;
  }

  protected submit(event: globalThis.Event): Promise<void> {
    event.preventDefault();
    return this.send();
  }

  protected showProviders(): void {
    this.store.openProviders();
  }

  protected usedUpOf(providerId: string): string | null {
    const model = providerId === this.chosenProvider() ? this.responderSettings()?.model ?? null : null;
    const usage = this.store.planUsageOfProvider(providerId, model);
    return this.usage.usedUpLabel(usage, this.store.poolNameOf(usage));
  }

  protected editResponder(teammate: Teammate, initialFocus: string = ".nol-teamrun-teammate-name"): void {
    const dialog = this.dialogs.open(TeammateDialogComponent, initialFocus);
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("teammate", this.store.teammate(teammate.id));
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected async retryKinds(): Promise<void> {
    if (!this.store.loadingKinds())
      await this.store.initialize();
  }

  protected async stop(): Promise<void> {
    this.box().nativeElement.focus();
    const fanOut = this.fanOut();
    if (!this.canStop() || this.stopping()) {
      this.isTakenBack = true;
      this.leaveWait()?.();
      return;
    }
    if (Object.isNull(fanOut))
      await this.store.stopRunning(this.conversationId());
    else {
      this.isTakenBack = true;
      this.leaveWait()?.();
      await fanOut.stop();
    }
  }

  protected pickFiles(input: HTMLInputElement): void {
    const files = input.files;
    if (!Object.isNull(files))
      this.addFiles(Array.from(files));
    input.value = String.empty;
  }

  protected paste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData(Resources.pastedTextMediaType) ?? String.empty;
    const pasted = Array.from(event.clipboardData?.files ?? []);
    const files = text.length > ProtocolResources.contentClipLength
      ? [new File([text], Resources.pastedTextName, { type: Resources.pastedTextMediaType })]
      : pasted.filter(t => pasted.length > 1 || !ComposerComponent.isPictureOf(t, text));
    if (files.length === 0 || !this.canCompose())
      return;
    event.preventDefault();
    this.addFiles(files);
  }

  protected dragOver(event: DragEvent): void {
    if (!this.canCompose() || !Array.from(event.dataTransfer?.types ?? []).includes(Resources.filesTransferType))
      return;
    event.preventDefault();
    this.dropping.set(Object.isNull(this.editingSignal()));
  }

  protected dragLeave(): void {
    this.dropping.set(false);
  }

  protected drop(event: DragEvent): void {
    this.dropping.set(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length === 0)
      return;
    event.preventDefault();
    this.addFiles(files);
  }

  protected openAttachment(attachment: ComposerAttachment, frame: HTMLElement, mode: ImageOpenMode = this.viewer.openMode()): void {
    for (const tooltip of this.frameTooltips())
      tooltip.hide();
    const data = ImageViewerData.of(attachment.key, this.viewedImages());
    if (mode === ImageOpenMode.Tab) {
      this.viewer.openTab(data.image);
      return;
    }
    ImageDialogComponent.open(this.dialogs, this.viewer, data, frame);
  }

  protected async copyAttachment(attachment: ComposerAttachment): Promise<void> {
    this.reportImage(await this.viewer.copyAsync(ImageViewerData.of(attachment.key, this.viewedImages()).image), Resources.imageCopyFailed);
  }

  protected async saveAttachment(attachment: ComposerAttachment): Promise<void> {
    this.reportImage(await this.viewer.saveAsync(ImageViewerData.of(attachment.key, this.viewedImages()).image), Resources.imageSaveFailed);
  }

  protected removeAttachment(attachment: ComposerAttachment): void {
    attachment.dispose();
    this.attachments.update(t => t.filter(u => u !== attachment));
    this.clearAttachmentError();
    this.changed();
  }

  protected startComposing(): void {
    this.isComposing = true;
  }

  protected endComposing(): void {
    if (!this.isComposing)
      return;
    this.isComposing = false;
    this.showArrived();
  }

  protected edit(value: string): void {
    this.fill(value);
    this.changed();
    this.changes.detectChanges();
  }

  protected selectOtherProvider(teammate: Teammate, choice: ProviderChoice): void {
    void this.store.moveMember(this.conversationId(), teammate.id, choice);
  }

  protected addProvider(): void {
    const dialog = this.dialogs.open(ProviderDialogComponent, ".nol-teamrun-provider-name");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("chooseFolder", () => this.context.chooseFolderAsync());
    dialog.componentRef?.setInput("startingKind", this.chosenKind());
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected selectProvider(teammate: Teammate, choice: ProviderChoice): void {
    if (choice.key !== this.pickedProvider()?.key || this.store.isWorkingElsewhere(this.conversationId(), teammate, this.memberSettings()))
      void this.store.moveMember(this.conversationId(), teammate.id, choice);
  }

  protected selectModel(teammate: Teammate, model: string | null): void {
    const own = !this.isElsewhere() && model === teammate.model;
    if (model !== this.chosenModel() || (own && !Object.isNull(this.memberSettings())))
      void this.chooseForChat(teammate, model, own ? teammate.effort : null, own ? teammate.speed : null, false, false);
  }

  protected selectEffort(teammate: Teammate, effort: string | null): void {
    void this.chooseForChat(teammate, this.chosenModel(), effort, this.chosenSpeed(), false, this.shownSettings()?.usesDefaultSpeed === true);
  }

  protected selectSpeed(teammate: Teammate, speed: string | null): void {
    void this.chooseForChat(teammate, this.chosenModel(), this.chosenEffort(), speed, this.shownSettings()?.usesDefaultEffort === true,
      Object.isNull(speed) && !Object.isNull(teammate.speed) && !this.isElsewhere());
  }

  protected providerNameOf(provider: Provider): string {
    return this.pickedProvider()?.menuLabel ?? Resources.formatDisabledProviderOption(ProviderChoice.ofProvider(provider, this.store.kinds()).menuLabel);
  }

  protected hasSpeed(id: string): boolean {
    return this.speeds().some(t => t.id === id);
  }

  protected makeDefault(teammate: Teammate): void {
    void this.store.makeDefault(this.conversationId(), teammate.id);
  }

  protected useOwnSettings(teammate: Teammate): void {
    void this.store.useOwnSettings(this.conversationId(), teammate.id);
  }

  private chooseForChat(teammate: Teammate, model: string | null, effort: string | null, speed: string | null, usesDefaultEffort: boolean,
    usesDefaultSpeed: boolean): Promise<boolean> {
    const providerId = this.isElsewhere() ? teammate.providerId : null;
    const chosen = new ChatMemberSettings(model, effort, speed, providerId, usesDefaultEffort, usesDefaultSpeed);
    return this.store.chooseInChat(this.conversationId(), teammate.id, this.catalog().chatChoiceOf(teammate, chosen),
      !Object.isNull(this.accounts()?.next ?? null));
  }

  protected selectMode(teammate: Teammate, id: string, providerName: string): void {
    const catalog = this.catalog();
    if (id === this.selectedMode()?.id)
      return;
    const conversationId = this.conversationId();
    UnrestrictedModeConfirmation.choose(this.dialogs, catalog.modeOf(id), providerName, () => void this.store.setMemberMode(conversationId, teammate.id, id));
  }

  protected followDefaultMode(teammate: Teammate): void {
    void this.store.setMemberMode(this.conversationId(), teammate.id, null);
  }

  protected stopAndGoOn(teammate: Teammate, reply: Message): void {
    void this.store.stopAndGoOn(reply, teammate.id);
  }

  protected togglePlanFirst(): void {
    void this.store.setPlanFirst(this.conversationId(), !this.planFirst());
  }

  protected toggleChatPlanFirst(): void {
    void this.store.setPlanFirst(this.conversationId(), !this.chatPlanFirst());
  }

  protected chooseResponder(teammate: Teammate): void {
    if (teammate.id !== this.activeResponderId())
      void this.store.chooseResponder(this.conversationId(), teammate.id);
  }

  protected newTeammate(): void {
    const conversationId = this.conversationId();
    const inherited = this.store.conversation(conversationId)?.inheritance ?? null;
    const dialog = this.dialogs.open(TeammateDialogComponent, ".nol-teamrun-teammate-name");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("inheritance", this.store.enabledProviders().some(t => t.id === inherited?.providerId) ? inherited : null);
    dialog.componentInstance?.created.subscribe(t => void this.store.chooseResponder(conversationId, t.id));
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected closeFirstTeammateStep(): void {
    this.isStepClosed.set(true);
  }

  protected loadModels(refresh: boolean = false, quiet: boolean = false): void {
    this.chosenCatalogRead.release();
    const kind = this.chosenKind();
    const provider = this.catalogProvider();
    if (!refresh)
      this.catalog.set(ComposerComponent.emptyCatalog());
    if (Object.isNull(kind) || !this.isListable(provider)) {
      this.modelsLoading.set(false);
      return;
    }
    if (!quiet)
      this.modelsLoading.set(true);
    const key = ComposerComponent.catalogKey(kind, provider);
    this.chosenCatalogRead.follow(key, this.store.modelCatalogs.load(kind, provider, refresh, this.catalogFolder()), t => {
      this.modelsLoading.set(false);
      if (quiet && t.failed && this.catalog().knowsModels)
        return;
      this.catalog.set(t);
      if (!t.failed)
        this.catalogs.update(u => new Map(u).set(key, t));
    });
  }

  private threadOf(kind: string | null, providerId: string | null, teammateId: string | null, model: string | null, effort: string | null): ChatThread | null {
    return this.store.followedThreadOf(this.conversationId(), teammateId, kind, providerId, model, effort);
  }

  private planStatusOf(accounts: TeammateAccounts): StatusBarItemState {
    const { provider, usage } = accounts.inUse;
    const isOneOfSeveral = this.store.enabledProviders().filter(t => t.kind === provider.kind).length > 1;
    const isUnread = accounts.all.every(t => Object.isNull(t.usage));
    return this.usage.planStatus(usage, this.accountLabelOf(provider), isOneOfSeveral ? provider.label : null,
      isUnread ? [] : accounts.all.map(t => this.usage.accountLine(t.usage, t === accounts.inUse ? Resources.formatProviderInUse(this.accountNameOf(t, accounts))
        : this.accountNameOf(t, accounts), this.isPoolNamed(t, accounts) ? null : this.store.poolNameOf(t.usage))), this.store.poolNameOf(usage));
  }

  private accountNameOf(account: AccountUse, accounts: TeammateAccounts): string {
    const { provider } = account;
    const isOneKind = accounts.all.every(t => t.provider.kind === provider.kind);
    const name = isOneKind ? provider.label : ProviderChoice.ofProvider(provider, this.store.kinds()).menuLabel;
    const pool = this.isPoolNamed(account, accounts) ? this.store.limitPoolNameOf(provider.kind, account.pool) : null;
    const label = Object.isNull(pool) ? name : Resources.formatProviderChoice(name, pool);
    return provider.enabled ? label : Resources.formatDisabledProviderOption(label);
  }

  private isPoolNamed(account: AccountUse, accounts: TeammateAccounts): boolean {
    return accounts.all.filter(t => t.provider.id === account.provider.id).length > 1;
  }

  private accountLabelOf(provider: Provider): string {
    const label = ProviderChoice.ofProvider(provider, this.store.kinds()).fullLabel;
    return provider.enabled ? label : Resources.formatDisabledProviderOption(label);
  }

  private isListable(providerId: string | null): boolean {
    return [null, TeammateStopReason.SignedOut].includes(this.store.providerStopReason(providerId));
  }

  private catalogOf(teammate: Teammate): ModelCatalog | undefined {
    const provider = this.store.providers().find(t => t.id === teammate.providerId);
    return Object.isUndefined(provider) ? undefined : this.catalogs().get(ComposerComponent.catalogKey(provider.kind, provider.id));
  }

  private addFiles(files: readonly File[]): void {
    if (!this.canCompose())
      return;
    if (!Object.isNull(this.editing())) {
      this.filesRefused.set(true);
      return;
    }
    const existing = this.attachments();
    if (existing.length + files.length > ProtocolResources.maximumAttachments
      || files.some(t => t.size > ProtocolResources.maximumAttachmentBytes
        || (ProtocolResources.attachmentImageMediaTypes.includes(t.type) && t.size > ProtocolResources.maximumAttachmentImageBytes))) {
      this.attachmentError.set(Resources.attachmentLimitExceeded);
      return;
    }
    const added = files.map(t => new PickedAttachment(t));
    this.attachments.set([...existing, ...added]);
    this.showPreviews(added);
    this.clearAttachmentError();
    this.changed();
  }

  private isFresh(conversationId: string): boolean {
    return new ComposerDraft(conversationId, this.value(), this.attachments()).isEmpty
      && (this.restoring() || this.store.isHistoryLoaded(conversationId) && this.store.messageIndexOf(conversationId).length === 0);
  }

  private modeOf(teammate: Teammate): RecipientMode {
    const catalog = this.catalogOf(teammate);
    if (Object.isUndefined(catalog))
      return new RecipientMode(Resources.permissionsLabel, false);
    const member = this.store.membersOf(this.conversationId()).find(t => t.teammateId === teammate.id)?.mode ?? null;
    const kind = this.store.kinds().find(t => t.id === this.store.providers().find(u => u.id === teammate.providerId)?.kind);
    const kept = catalog.keptMode(member, kind);
    if (catalog.failed && catalog.modes.length === 0)
      return new RecipientMode(Object.isNull(kept) ? Resources.permissionsLabel : Resources.formatUnlisted(kept), true);
    const id = kept ?? this.followedModeOf(teammate);
    const mode = catalog.modeOf(id);
    if (!Object.isNull(catalog.planMode) && mode?.readOnly !== true && this.store.conversation(this.conversationId())?.plansFirst(teammate.id) === true)
      return new RecipientMode(Resources.planFirstLabel, false);
    return new RecipientMode(mode?.name ?? (Object.isNull(id) ? Resources.permissionsLabel : Resources.formatUnlisted(id)), mode?.unrestricted === true,
      !Object.isNull(this.leftModeOf(teammate, catalog, mode, kind?.id)));
  }

  private leftModeOf(teammate: Teammate, catalog: ModelCatalog, chosen: ProviderMode | undefined, kind: string | undefined): ProviderMode | null {
    const conversationId = this.conversationId();
    if (Object.isUndefined(chosen) || this.store.isChoosingMode(conversationId)
      || !Object.isNull(catalog.planMode) && !chosen.readOnly && this.store.conversation(conversationId)?.plansFirst(teammate.id) === true)
      return null;
    const requested = this.store.startedReplyOf(conversationId, teammate.id)?.provenance?.requested;
    if (Object.isUndefined(requested) || requested.kind !== kind)
      return null;
    const running = catalog.modeOf(requested.mode ?? catalog.defaultMode);
    return Object.isUndefined(running) || running.id === chosen.id || AutomationModes.isStricter(chosen, running) ? null : running;
  }

  private followsDefaultMode(teammate: Teammate | null): boolean {
    return this.store.membersOf(this.conversationId()).some(t => t.teammateId === teammate?.id && t.followsDefaultMode);
  }

  private followedModeOf(teammate: Teammate | null): string | null {
    return this.followsDefaultMode(teammate) ? null : teammate?.mode ?? null;
  }

  protected openRecipient(teammate: Teammate): void {
    this.openedId.set(teammate.id);
  }

  private refold(): void {
    if (!Object.isNull(this.editing()))
      return;
    const form = this.form().nativeElement;
    const card = this.card().nativeElement;
    const bar = this.bar().nativeElement;
    const access = this.accessButton().nativeElement;
    const picker = this.pickerButton().nativeElement;
    const style = getComputedStyle(form);
    const inset = (Number.parseFloat(style.paddingInlineStart) || 0) + (Number.parseFloat(style.paddingInlineEnd) || 0);
    const width = (element: Element): number => element.getBoundingClientRect().width;
    const natural = (element: Element): number => {
      const text = document.createRange();
      text.selectNodeContents(element);
      return Math.max(width(element), text.getBoundingClientRect().width);
    };
    const length = (element: Element, read: (style: CSSStyleDeclaration) => string, otherwise: number = 0): number => {
      const value = Number.parseFloat(read(getComputedStyle(element)));
      return Number.isNaN(value) ? otherwise : value;
    };
    const gauge = this.gauge();
    const summary = this.pickerSummary().nativeElement;
    const chrome = length(picker, t => t.paddingInlineStart) + length(picker, t => t.paddingInlineEnd) + length(picker, t => t.borderInlineStartWidth)
      + length(picker, t => t.borderInlineEndWidth) + length(summary, t => t.columnGap) + width(this.pickerGlyph().nativeElement);
    if (this.fold() < ComposerBar.accessIcon)
      this.accessMinimum = length(access, t => t.minWidth);
    if (this.fold() < ComposerBar.accessInMenu)
      this.accessNeeds = new AccessWidths(this.accessMinimum + natural(this.accessLabel().nativeElement), this.accessMinimum,
        length(access, t => t.paddingInlineStart) + length(access, t => t.paddingInlineEnd) + length(access, t => t.borderInlineStartWidth)
        + length(access, t => t.borderInlineEndWidth) + width(this.accessMark().nativeElement));
    const line = this.line()?.nativeElement;
    const gap = length(bar, t => t.columnGap);
    const stop = this.stopButton()?.nativeElement;
    const ends = width(this.addButton().nativeElement) + width(this.barEnd().nativeElement)
      + (Object.isUndefined(stop) ? 0 : width(stop) + length(stop, t => t.marginInlineEnd) + gap);
    const measured = new ComposerBar(width(this.host), inset, length(card, t => t.maxWidth, Infinity), width(card) - width(bar),
      gap, ends, this.accessNeeds,
      Object.isUndefined(gauge) ? null : new FoldWidths(gauge.fullWidth(), gauge.textWidth()),
      new FoldWidths(chrome + natural(this.pickerLabel().nativeElement), chrome + natural(this.pickerShort().nativeElement)),
      chrome + ComposerBar.shortestName * length(summary, t => t.fontSize),
      Object.isUndefined(line) ? null : natural(line));
    const fold = measured.fold();
    const next = this.accessNext()?.nativeElement;
    this.nextReplyFits.set(!Object.isUndefined(next) && measured.hasRoomBesideAccess(natural(next)));
    if (fold >= ComposerBar.accessInMenu && this.accessMenu().isOpen())
      this.accessMenu().close();
    if (fold >= ComposerBar.accessInMenu && document.activeElement === access)
      picker.focus();
    if (fold < ComposerBar.accessInMenu && this.permissionsRow()?.nativeElement.contains(document.activeElement) === true)
      afterNextRender(() => this.picker().openFocusing(Resources.programFocusOrigin), { injector: this.injector });
    if (fold !== this.fold())
      afterNextRender(() => this.refold(), { injector: this.injector });
    this.fold.set(fold);
  }

  private changed(): void {
    if (Object.isNull(this.editingSignal()))
      this.draft.edit(this.composed(this.attachments()));
  }

  private composed(attachments: readonly ComposerAttachment[] = []): ComposerDraft {
    return new ComposerDraft(this.shownConversationId, this.value(), attachments, this.flags.answeredIn(this.shownConversationId, this.text()));
  }

  private close(): void {
    const edited = this.editedDraft();
    if (Object.isNull(edited) && !Object.isNull(this.editingSignal()))
      this.fill(String.empty);
    this.editingSignal.set(null);
    this.draft.release();
    this.draft = new ClosedDraft();
    if (!Object.isNull(edited))
      this.chatDrafts.append(edited);
  }

  private leaveEdit(): void {
    const edited = this.editedDraft();
    if (Object.isNull(edited))
      return;
    this.editingSignal.set(null);
    this.chatDrafts.append(edited);
  }

  private editedDraft(): ComposerDraft | null {
    const editing = this.editingSignal();
    return Object.isNull(editing) || this.sending === this.draft || this.value().trim() === editing.message.text.trim() ? null : this.composed();
  }

  private restore(conversationId: string): void {
    this.close();
    this.shownConversationId = conversationId;
    this.draft = this.drafts.open(conversationId, this.draftView);
    this.preparing.set(false);
    this.sending = null;
    const { text, attachments, answeredFlags } = this.draft.take();
    this.value.set(MessageQuote.withoutMentions(text));
    this.flags.restoreAnswered(conversationId, answeredFlags, this.text());
    this.attachments.set(attachments);
    this.attachmentError.set(null);
    this.clearSignOutNotes();
    this.showPreviews(attachments);
    void this.follow(this.draft);
  }

  private async follow(draft: IComposerDraft): Promise<void> {
    this.restoring.set(draft.isReading);
    const done = this.tasks.add();
    let failure: string | null = null;
    try {
      await draft.ready;
    }
    catch (error) {
      if (!(error instanceof DraftUnreadableException))
        throw error;
      failure = error.message;
    }
    finally {
      done();
    }
    if (draft !== this.draft)
      return;
    this.showArrived();
    this.attachmentError.update(t => failure ?? t);
  }

  private fill(value: string): void {
    const before = this.text();
    this.value.set(MessageQuote.withoutMentions(value));
    this.flags.dropRemoved(this.shownConversationId, before, this.text());
  }

  private isBusy(): boolean {
    return this.isComposing || this.sending === this.draft || !Object.isNull(this.editingSignal());
  }

  private showArrived(): void {
    this.restoring.set(this.draft.isReading);
    if (this.isBusy())
      return;
    const box = this.box().nativeElement;
    const { selectionStart, selectionEnd, selectionDirection } = box;
    const length = box.value.length;
    const below = box.scrollHeight - box.clientHeight - box.scrollTop;
    const shown = this.attachments();
    const { text, attachments, answeredFlags } = this.draft.take();
    const missing = this.draft.takeMissing();
    this.attachments.set(attachments);
    this.showPreviews(attachments.filter(t => !shown.includes(t) && Object.isNull(t.previewUrl())));
    if (!Object.isNull(missing))
      this.attachmentError.set(missing.length === 0 ? null : Resources.formatDraftFilesMissing(missing));
    const before = this.text();
    this.value.set(MessageQuote.withoutMentions(text));
    this.flags.takeArrived(this.shownConversationId, answeredFlags, before, this.text());
    this.changes.detectChanges();
    const added = box.value.length - length;
    if (added === 0)
      return;
    box.setSelectionRange(Math.max(0, selectionStart + added), Math.max(0, selectionEnd + added), selectionDirection);
    if (length > 0 || box === box.ownerDocument.activeElement)
      box.scrollTop = box.scrollHeight - box.clientHeight - below;
    if (box.getAttribute(Resources.expandedAttribute) === Resources.trueValue)
      box.dispatchEvent(new KeyboardEvent(Resources.keyUpEvent));
  }

  private receive(offer: RewoundDraft): void {
    this.store.clearRewoundDraft();
    const isEditing = !Object.isNull(this.editingSignal());
    if (!isEditing && String.isNullOrWhitespace(this.text()) && this.attachments().length === 0) {
      this.take(offer);
      return;
    }

    const draft = this.draft;
    if (!isEditing)
      this.startSending(draft);
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel", this.box().nativeElement);
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.replaceDraftTitle, Resources.replaceDraftText, Resources.replaceDraftLabel, null, true));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      const isReplaced = confirmed && draft === this.draft;
      if (!isEditing)
        this.endSending(draft, isReplaced);
      else if (isReplaced)
        this.cancelEditing();
      if (isReplaced)
        this.take(offer);
    });
  }

  private take(offer: RewoundDraft): void {
    const attachments = offer.attachments.map(t => new SavedAttachment(t));
    this.attachments.update(t => [...t, ...attachments]);
    this.clearAttachmentError();
    this.chatDrafts.append(new ComposerDraft(offer.conversationId, offer.text, attachments));
    void this.draft.flush().then(() => this.showPreviews(attachments, offer.conversationId));
    this.box().nativeElement.focus();
  }

  private showPreviews(attachments: readonly ComposerAttachment[], conversationId: string = this.shownConversationId): void {
    for (const attachment of attachments)
      void attachment.loadPreview(path => this.store.shareAttachment(conversationId, path));
  }

  private clearAttachmentError(): void {
    this.attachmentError.set(null);
    this.sendFailures.clear(this.shownConversationId);
  }

  private startSending(draft: IComposerDraft): void {
    this.preparing.set(true);
    this.sending = this.draft;
    draft.startSending();
  }

  private endSending(draft: IComposerDraft, isSent: boolean, shown: IComposerDraft = draft): void {
    if (this.sending === shown) {
      this.preparing.set(false);
      this.sending = null;
    }
    draft.endSending(isSent);
    this.showArrived();
  }

  private get drafts(): IComposerDrafts {
    return this.isFanOut() ? this.keptDrafts : this.chatDrafts;
  }

  private viewedImages(): readonly ViewedImage[] {
    const conversationId = this.conversationId();
    return this.attachments().map(t => t.viewedImageIn(conversationId)).filter(t => !Object.isNull(t));
  }

  private async send(delivery: MessageDelivery | null = null): Promise<void> {
    const conversationId = this.conversationId();
    if (!this.canSend() || this.showsEndedEdit())
      return;

    this.clearSignOutNotes();
    const resets = this.resetTargetsOf();
    if (!Object.isNull(resets) && this.isFanOut()) {
      this.signOutNote.set(Resources.resetFanOutRefused);
      return;
    }
    if (!Object.isNull(resets)) {
      await this.resetAsync(conversationId, resets);
      return;
    }
    const signsOut = this.signOutProviderOf();
    if (!Object.isUndefined(signsOut)) {
      await this.signOutAsync(signsOut);
      return;
    }
    this.box().nativeElement.focus();
    const text = this.namedText().trim();
    const drafted = this.attachments();
    const prepared: MessageAttachment[] = [];
    const editing = this.editing();
    const draft = Object.isNull(editing) ? this.draft : new ClosedDraft();
    const answersQuestion = editing?.message.answersQuestion === true;
    const answered = answersQuestion ? [] : this.flags.takeAnswered(conversationId, text);
    const shown = this.draft;
    const mentions = answersQuestion ? [] : MentionResolver.resolve(text, this.teammateMentions());
    const target = new SendTarget(conversationId, this.activeResponderId(), delivery ?? this.replyingDelivery(), this.fanOut()?.start() ?? null, editing, shown,
      new ComposerDraft(conversationId, this.value(), [], answered));
    const place = Object.isNull(target.fanOut) && Object.isNull(editing) ? this.sendOrder.reserve(conversationId) : null;
    let preparing: Promise<readonly AttachmentInput[]> | null = null;
    let isSent = false;
    this.clearAttachmentError();
    this.startSending(draft);
    if (Object.isNull(editing))
      CommandTargetsService.of(this.context).messageSent();
    try {
      const heldBack = this.isReading() ? await this.waitForReads() : null;
      if (!Object.isNull(heldBack)) {
        if (!this.isTakenBack)
          this.store.reportHeldBack(conversationId, heldBack);
        return;
      }
      preparing = this.prepare(draft, drafted, prepared, target.fanOut);
      const attachments = await (Object.isNull(target.fanOut) ? preparing : Promise.race([preparing, target.fanOut.ended]));
      if (Object.isNull(attachments))
        return;
      const earlier = place?.earlier ?? null;
      if (!Object.isNull(earlier))
        await earlier;
      if (await this.deliver(target, text, attachments, drafted.map(t => t.key), mentions.map(t => t.teammateId), answered.map(t => t.id))) {
        if (Object.isNull(target.fanOut))
          this.context.keepDocument(Resources.conversationDocumentName, conversationId);
        const last = mentions.at(-1)?.teammateId;
        if (!Object.isUndefined(last) && this.store.answererOf(conversationId)?.id !== last)
          await this.store.chooseResponder(conversationId, last);
        this.store.dismissHeldBack(conversationId);
        isSent = true;
      }
    }
    catch (error) {
      this.sendFailures.note(conversationId, ChatStoreService.refusesAttachmentLink(error) ? Resources.attachmentLinkRefused : Resources.attachmentReadFailed);
    }
    finally {
      if (!isSent)
        this.flags.answerAgain(conversationId, answered);
      this.endSending(draft, isSent, shown);
      place?.leave();
      target.fanOut?.leave();
      await Promise.allSettled([preparing]);
      for (const attachment of prepared)
        await this.store.discardAttachment(attachment);
    }
  }

  private async prepare(draft: IComposerDraft, drafted: readonly ComposerAttachment[], prepared: MessageAttachment[],
    fanOut: FanOutSend | null): Promise<readonly AttachmentInput[]> {
    if (drafted.some(t => !t.isSaved))
      await draft.flush();
    for (const attachment of drafted) {
      if (fanOut?.isOver === true)
        break;
      prepared.push(await this.store.prepareAttachment(await attachment.toInput(t => this.store.grantFile(t))));
    }
    return prepared.map(t => new AttachmentInput(t.name, t.mediaType, null, t.path));
  }

  private static isRead(hold: SendHold): boolean {
    return hold === SendHold.ReadsModels || hold === SendHold.ReadsChat;
  }

  private async waitForReads(): Promise<string | null> {
    const conversationId = this.conversationId();
    const destination = this.destination();
    const shown = this.recipientChoices();
    let isLoaded = this.store.areMembersLoaded(conversationId);
    const isHeld = this.store.holdsMembers(conversationId);
    let choices = JSON.stringify(shown);
    let failed = this.failedLists();
    const warned = this.warnedRecipients();
    const isStopping = this.stopping();
    const stopped = this.stoppedReplies();
    const watches: (() => void)[] = isHeld ? [this.store.keepMembers(conversationId)] : [];
    const first = this.store.membersReadsOf(conversationId);
    let earlier: MembersReads | null = null;
    let isUnread = false;
    let isInterrupted = false;
    let isLeft = false;
    const isRead = await new Promise<boolean>(resolve => {
      const watching = effect(() => {
        const holds = this.sendHolds();
        const failing = this.failedLists();
        if (holds.includes(SendHold.ReadsModels))
          failed = failed.filter(t => failing.includes(t));
        if (!isLoaded && this.store.areMembersLoaded(conversationId)) {
          isLoaded = true;
          choices = JSON.stringify(this.recipientChoices());
        }
        isInterrupted ||= (this.stopping() && !isStopping) || this.stoppedReplies().some(t => !stopped.includes(t));
        if (isInterrupted || this.destination() !== destination || JSON.stringify(this.recipientChoices()) !== choices)
          resolve(false);
        else if (!this.isReading() && !holds.includes(SendHold.Acting)) {
          const reads = this.store.membersReadsOf(conversationId);
          earlier ??= reads;
          const isKnown = !isHeld || shown.length === 0 || this.store.areMembersKnown(conversationId) || reads.hasSucceededSince(earlier);
          if (isKnown || reads.isOverSince(earlier)) {
            isUnread = !isKnown;
            resolve(true);
          }
        }
      }, { injector: this.injector });
      watches.push(() => watching.destroy(), this.store.onReplyEnded(t => {
        if (t.chatId === conversationId && t.status === MessageStatus.Cancelled && !stopped.includes(t.id)) {
          isInterrupted = true;
          resolve(false);
        }
      }));
      this.isTakenBack = false;
      this.leaveWait.set(() => {
        isLeft = true;
        resolve(false);
      });
    });
    this.leaveWait.set(null);
    for (const unwatch of watches)
      unwatch();
    if (isLeft || this.conversationId() !== conversationId)
      return Resources.heldMessageLeft;
    if (isInterrupted)
      return Resources.heldMessageStopped;
    if (isUnread)
      return this.store.holdsMembers(conversationId) || this.store.membersReadsOf(conversationId).hasFailedSince(first)
        ? Resources.heldMessageTeammatesUnread : Resources.heldMessageLeft;
    if (this.failedLists().some(t => !failed.includes(t)))
      return Resources.heldMessageModelsUnread;
    if (this.sendHolds().includes(SendHold.ImagesUnsupported))
      return Resources.modelImagesUnsupported;
    if (this.sendHolds().includes(SendHold.SignedOut))
      return this.unavailableReason();
    if (isRead && this.destination() === destination && JSON.stringify(this.recipientChoices()) === choices && !shown.some(t => this.allowsMoreThan(t))
      && this.sendHolds().every(t => t === SendHold.Preparing) && this.warnedRecipients().every(t => warned.includes(t)))
      return null;
    return Resources.heldMessageChanged;
  }

  private destination(): string {
    const chat = this.store.conversation(this.conversationId());
    return JSON.stringify([this.conversationId(), this.activeResponderId(), this.chosenProvider(),
      this.recipients().map(t => [t.id, t.providerId, t.settingsWith(null).toJson(), t.mode, chat?.plansFirst(t.id) === true])]);
  }

  private recipients(): readonly Teammate[] {
    const addressed = this.addressed();
    const responder = this.responder();
    return addressed.length > 0 || Object.isNull(responder) ? addressed : [responder];
  }

  private recipientChoices(): readonly RecipientChoice[] {
    const members = this.store.membersOf(this.conversationId());
    return this.recipients().map(t => {
      const member = members.find(u => u.teammateId === t.id);
      return new RecipientChoice(t.id, member?.settings ?? null, member?.mode ?? null, this.followedModeOf(t));
    });
  }

  private allowsMoreThan(shown: RecipientChoice): boolean {
    const teammate = this.store.teammateIn(this.conversationId(), shown.teammateId);
    const choice = this.recipientChoices().find(t => t.teammateId === shown.teammateId);
    const [mode, followedMode] = [choice?.mode ?? null, choice?.followedMode ?? null];
    if (Object.isNull(teammate) || mode === shown.mode && followedMode === shown.followedMode)
      return false;
    const catalog = this.catalogOf(teammate);
    return Object.isUndefined(catalog) || this.widens(catalog, teammate, catalog.resolveMode(shown.mode) ?? shown.followedMode,
      catalog.resolveMode(mode) ?? followedMode);
  }

  private widens(catalog: ModelCatalog, teammate: Teammate, from: string | null, to: string | null): boolean {
    const before = catalog.modeOf(from);
    const after = catalog.modeOf(to);
    if (!Object.isNull(catalog.planMode) && after?.readOnly !== true && this.store.conversation(this.conversationId())?.plansFirst(teammate.id) === true)
      return false;
    return after?.id !== before?.id && UnaskedLevel.of(after, UnaskedLevel.UNRESTRICTED) > UnaskedLevel.of(before, UnaskedLevel.READS);
  }

  private stoppedReplies(): readonly string[] {
    return this.store.runningRepliesOf(this.conversationId()).map(t => t.id).filter(t => this.store.isCancelling(t));
  }

  private failedLists(): readonly (string | null)[] {
    const isReading = this.modelsLoading();
    const failed = this.addressed().filter(t => this.catalogOf(t)?.failed === true && !(isReading && t.providerId === this.catalogProvider())).map(t => t.id);
    return this.catalog().failed && !isReading ? [null, ...failed] : failed;
  }

  private warnedRecipients(): readonly string[] {
    return this.several() ? [...this.recipientModes()].filter(([, mode]) => mode.unrestricted).map(([id]) => id) : this.warns() ? [this.who()] : [];
  }

  private deliver(target: SendTarget, text: string, attachments: readonly AttachmentInput[], sources: readonly string[],
    mentioned: readonly string[], answered: readonly string[]): Promise<boolean> {
    const { conversationId, responderId, delivery, fanOut, editing } = target;
    if (!Object.isNull(fanOut))
      return fanOut.deliver(new FanOutMessage(text, attachments, sources));
    if (!Object.isNull(editing))
      return this.saveEdit(editing, target, text, mentioned, answered);
    return this.watchSend(conversationId, Object.isNull(this.store.runningReplyOf(conversationId))
      ? this.store.send(text, conversationId, attachments, mentioned, responderId, answered)
      : this.store.addWaiting(text, conversationId, delivery, attachments, mentioned, responderId, answered));
  }

  private async watchSend(conversationId: string, sending: Promise<boolean>): Promise<boolean> {
    const unwatch = this.clock.after(Resources.slowSendMilliseconds, () => this.store.markSlowSend(conversationId));
    try {
      return await sending;
    }
    finally {
      unwatch();
      this.store.clearSlowSend(conversationId);
    }
  }

  private async saveEdit(editing: WaitingMessage, { typed, draft }: SendTarget, text: string, mentioned: readonly string[],
    answered: readonly string[]): Promise<boolean> {
    const saving = this.store.editWaiting(editing, text, editing.message.attachments, mentioned, answered);
    const isUnchanged = typed.text.trim() === editing.message.text.trim();
    this.chatDrafts.watchEdit(typed, saving.then(t => t === EditOutcome.Saved || t === EditOutcome.Sent && isUnchanged), () => draft !== this.draft);
    const outcome = await saving;
    if (outcome === EditOutcome.Sent)
      this.sentEdit.set(editing.id);
    if (outcome === EditOutcome.Saved && this.editingSignal() === editing)
      this.editingSignal.set(null);
    return outcome === EditOutcome.Saved;
  }

  private commandMentionsOf(command: string): readonly MentionSpan[] | null {
    const text = this.namedText();
    const spans = MentionResolver.find(text, this.teammateMentions());
    let rest = String.empty;
    let last = 0;
    for (const span of spans) {
      rest += text.slice(last, span.start);
      last = span.end;
    }
    return !Object.isNull(this.editing()) || this.attachments().length > 0 || (rest + text.slice(last)).trim().toLowerCase() !== command ? null : spans;
  }

  private isCommand(): boolean {
    return [Resources.resetCommand, Resources.logoutCommand].some(t => !Object.isNull(this.commandMentionsOf(t)));
  }

  private resetTargetsOf(): readonly (string | null)[] | null {
    const spans = this.commandMentionsOf(Resources.resetCommand);
    if (Object.isNull(spans))
      return null;
    return spans.length === 0 ? [this.activeResponderId()] : [...new Set(spans.map(t => t.mention.teammateId))];
  }

  private async resetAsync(conversationId: string, teammateIds: readonly (string | null)[]): Promise<void> {
    this.startSending(this.draft);
    this.endSending(this.draft, true);
    for (const teammateId of teammateIds)
      await this.store.resetSession(conversationId, teammateId);
  }

  private signOutProviderOf(): string | null | undefined {
    const spans = this.commandMentionsOf(Resources.logoutCommand);
    if (Object.isNull(spans))
      return undefined;
    const mentioned = spans.at(-1)?.mention.teammateId;
    return this.store.teammateIn(this.conversationId(), mentioned ?? null)?.providerId ?? this.chosenProvider();
  }

  private clearSignOutNotes(): void {
    this.signOutNote.set(null);
    this.signOutFailure.set(null);
  }

  private async signOutAsync(providerId: string | null): Promise<void> {
    const provider = this.store.providers().find(t => t.id === providerId && this.store.canSignOut(t));
    if (Object.isUndefined(provider)) {
      this.signOutFailure.set(Resources.logoutUnavailable);
      return;
    }
    const conversationId = this.shownConversationId;
    const report = (message: string): void => {
      if (conversationId === this.shownConversationId)
        this.signOutFailure.set(message);
    };
    const draft = this.draft;
    let isConfirmed = false;
    this.startSending(draft);
    try {
      isConfirmed = await ProviderSignOut.confirmAsync(this.dialogs, this.store, provider, report);
    }
    finally {
      this.endSending(draft, isConfirmed);
    }
    if (!isConfirmed)
      return;
    const isSignedOut = await ProviderSignOut.signOutAsync(this.store, provider, report);
    if (conversationId !== this.shownConversationId)
      return;
    if (Object.isNull(isSignedOut))
      this.signOutNote.set(Resources.formatSignOutUnknown(provider.label));
    else
      this.signOutNote.set(isSignedOut ? Resources.formatSignedOut(provider.label) : Resources.formatStillSignedIn(provider.label));
  }

  private reportImage(succeeded: boolean, failure: string): void {
    if (!succeeded)
      this.attachmentError.set(failure);
    else if (this.attachmentError() === failure)
      this.attachmentError.set(null);
  }
}
