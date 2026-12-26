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
  signal,
  untracked,
  viewChild,
  viewChildren
} from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  AttachmentInput,
  AuthStatus,
  ChatMemberSettings,
  type ChatResponder,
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
import { AnswerSuggestion } from "../../models/answer-suggestion";
import { CatalogReads } from "../../models/catalog-reads";
import { CatalogSource } from "../../models/catalog-source";
import type { ChatContext } from "../../models/chat-context";
import { ChatThread } from "../../models/chat-thread";
import { ClosedDraft } from "../../models/closed-draft";
import type { ComposerAttachment } from "../../models/composer-attachment";
import { ComposerBar } from "../../models/composer-bar";
import { ComposerDraft } from "../../models/composer-draft";
import type { ComposerFanOut } from "../../models/composer-fan-out";
import { ComposerSettings } from "../../models/composer-settings";
import { ConfirmRequest } from "../../models/confirm-request";
import { FoldWidths } from "../../models/fold-widths";
import { ImageViewerData } from "../../models/image-viewer-data";
import { KeyringWait } from "../../models/keyring-wait";
import type { MembersReads } from "../../models/members-reads";
import { MessageQuote } from "../../models/message-quote";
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
import type { ViewedImage } from "../../models/viewed-image";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { CommandTargetsService } from "../../services/command-targets.service";
import { ComposerChoicesService } from "../../services/composer-choices.service";
import { ComposerDefaultService } from "../../services/composer-default.service";
import { ComposerDraftService } from "../../services/composer-draft.service";
import { EngineResync } from "../../services/engine-resync";
import { ImageViewerService } from "../../services/image-viewer.service";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { KeptComposerDraftService } from "../../services/kept-composer-draft.service";
import { PlanUsageStatus } from "../../services/plan-usage-status";
import { ProviderSignOut } from "../../services/provider-sign-out";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { UnrestrictedModeConfirmation } from "../../services/unrestricted-mode-confirmation";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";
import { ContextGaugeComponent } from "../context-gauge/context-gauge.component";
import { ImageDialogComponent } from "../image-dialog/image-dialog.component";
import { ProviderDialogComponent } from "../provider-dialog/provider-dialog.component";
import { TeammateDialogComponent } from "../teammate-dialog/teammate-dialog.component";
import { NotPutBackComponent } from "../not-put-back/not-put-back.component";
import { PersonFlagsComponent } from "../person-flags/person-flags.component";
import { WaitingMessagesComponent } from "../waiting-messages/waiting-messages.component";

@Component({
  selector: "nol-teamrun-composer",
  imports: [
    ButtonComponent,
    ContextGaugeComponent,
    ContextMenuTriggerDirective,
    FieldMessageComponent,
    FileBadgeComponent,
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
    TooltipDirective,
    NotPutBackComponent,
    PersonFlagsComponent,
    WaitingMessagesComponent
  ],
  providers: [ChatStoreService.provider, ComposerDefaultService.provider, ComposerDraftService.provider, KeptComposerDraftService, ImageViewerService.provider],
  templateUrl: "./composer.component.html",
  styleUrls: ["../column.css", "./composer.component.css"],
  host: {
    "class": "nol-type-scope",
    "[class.nol-teamrun-composer-fan-out]": "isFanOut()"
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
  private readonly choices: ComposerChoicesService = inject(ComposerChoicesService);
  private readonly defaults: ComposerDefaultService = inject(ComposerDefaultService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly shown: Signal<boolean> = inject(WindowPartTokens.shown, { optional: true }) ?? signal(true);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly flags: PersonFlagStoreService = PersonFlagStoreService.of(inject(WindowPartTokens.context));
  private readonly focusOnShow: WritableSignal<boolean> = signal(false);
  private readonly chatDrafts: ComposerDraftService = inject(ComposerDraftService);
  private readonly keptDrafts: KeptComposerDraftService = inject(KeptComposerDraftService);
  private readonly draftView: IDraftView = {
    leaveEdit: () => this.leaveEdit(),
    show: () => this.showArrived()
  };
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly viewer: ImageViewerService = inject(ImageViewerService);
  private readonly tasks: PendingTasks = inject(PendingTasks);
  private readonly clock: ClockService = inject(ClockService);
  private readonly ownChoice: Signal<ComposerSettings | null>;
  private readonly keptChoice: Signal<ChatResponder | null | undefined>;
  private readonly resynced: WritableSignal<number> = signal(0);
  private readonly catalogReads: CatalogReads = new CatalogReads();
  private readonly chosenCatalogRead: CatalogReads = new CatalogReads();
  private catalogsResynced: number = 0;
  private reconcileProvider: string | null = null;
  private keptConversationId: string | null = null;
  private lastKept: ChatResponder | null | undefined = undefined;
  private shownConversationId: string = String.empty;
  private draft: IComposerDraft = new ClosedDraft();
  private sending: IComposerDraft | null = null;
  private readonly leaveWait: WritableSignal<(() => void) | null> = signal(null);
  private isTakenBack: boolean = false;
  private isComposing: boolean = false;
  private isArriving: boolean = false;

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
  private readonly holdsEdit: Signal<boolean> = computed(() => {
    const editing = this.editingSignal();
    return !Object.isNull(editing) && !String.isNullOrWhitespace(this.value()) && this.value().trim() !== editing.message.text.trim();
  });
  protected readonly editing: Signal<WaitingMessage | null> = computed(() => {
    const editing = this.editingSignal();
    return !Object.isNull(editing) && this.store.waitingOf(this.conversationId()).some(t => t.id === editing.id) ? editing : null;
  });
  protected readonly deliveries: readonly MessageDelivery[] = Object.values(MessageDelivery);
  protected readonly isMac: boolean = navigator.platform.startsWith(Resources.macPlatformPrefix);
  protected readonly text: Signal<string> = computed(() => MentionValue.parse(this.value()).text);
  protected readonly attachments: WritableSignal<readonly ComposerAttachment[]> = signal([]);
  protected readonly attachmentError: WritableSignal<string | null> = signal(null);
  protected readonly filesRefused: WritableSignal<boolean> = signal(false);
  protected readonly signOutNote: WritableSignal<string | null> = signal(null);
  protected readonly signOutFailure: WritableSignal<string | null> = signal(null);
  protected readonly preparing: WritableSignal<boolean> = signal(false);
  protected readonly restoring: WritableSignal<boolean> = signal(true);
  protected readonly dropping: WritableSignal<boolean> = signal(false);
  protected readonly kind: WritableSignal<string | null> = signal(null);
  protected readonly model: WritableSignal<string | null> = signal(null);
  protected readonly effort: WritableSignal<string | null> = signal(null);
  protected readonly speed: WritableSignal<string | null> = signal(null);
  protected readonly mode: WritableSignal<string | null> = signal(null);
  protected readonly providerId: WritableSignal<string | null> = signal(null);
  protected readonly responderId: WritableSignal<string | null> = signal(null);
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
  protected readonly recipientModes: Signal<ReadonlyMap<string, RecipientMode>>;
  protected readonly warns: Signal<boolean>;
  private readonly unreadRecipients: Signal<readonly Teammate[]>;
  protected readonly chatPlanFirstOffered: Signal<boolean>;
  protected readonly chatPlanFirst: Signal<boolean>;
  private readonly openedId: WritableSignal<string | null> = signal(null);
  private readonly settingsId: Signal<string | null>;
  protected readonly responder: Signal<Teammate | null>;
  protected readonly memberSettings: Signal<ChatMemberSettings | null>;
  private readonly responderSettings: Signal<ChatMemberSettings | null>;
  protected readonly memberTeammates: Signal<readonly Teammate[]>;
  protected readonly candidates: Signal<readonly MentionCandidate[]>;
  protected readonly chosenKind: Signal<string | null>;
  protected readonly chosenDescriptor: Signal<ProviderKind | undefined>;
  protected readonly chosenProvider: Signal<string | null>;
  private readonly ownProvider: Signal<string | null>;
  protected readonly needsProvider: Signal<boolean>;
  private readonly chosenStatus: Signal<AuthStatus | null>;
  private readonly isSignedOut: Signal<boolean>;
  private readonly isElsewhere: Signal<boolean>;
  private readonly responderProvider: Signal<Provider | undefined>;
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
  protected readonly chosenMode: Signal<string | null>;
  protected readonly selectedMode: Signal<ProviderMode | undefined>;
  protected readonly modeName: Signal<string>;
  protected readonly defaultModeId: Signal<string | null>;
  protected readonly defaultModeTag: Signal<string>;
  protected readonly unrestricted: Signal<boolean>;
  protected readonly planFirstOffered: Signal<boolean>;
  protected readonly planFirstRefusal: Signal<string | null>;
  protected readonly refusedModes: Signal<readonly RefusedMode[]>;
  protected readonly planFirst: Signal<boolean>;
  protected readonly accessName: Signal<string>;
  protected readonly accessGlyph: Signal<IconName>;
  protected readonly providers: Signal<readonly ProviderChoice[]>;
  protected readonly otherProviders: Signal<readonly ProviderChoice[]>;
  protected readonly selectedProvider: Signal<ProviderChoice | undefined>;
  protected readonly pickedProvider: Signal<ProviderChoice | undefined>;
  private readonly chosenProfileDir: Signal<string | null>;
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
  private readonly defaultLabel: Signal<string>;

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
    this.ownChoice = computed(() => this.choices.choiceOf(this.conversationId()), { equal: (a, b) => a === b || (!Object.isNull(a) && a.equals(b)) });
    this.hasNoProvider = computed(() => store.loaded() && store.providers().length === 0);
    this.keptChoice = computed(() => store.conversation(this.conversationId())?.responder, { equal: ComposerComponent.sameResponder });
    this.runningReply = computed(() => store.runningReplyOf(this.conversationId()));
    this.stopping = computed(() => this.fanOut()?.stopping() ?? store.isStopping(this.conversationId()));
    this.canStop = computed(() => this.fanOut()?.running() ?? store.canStop(this.conversationId()));
    this.isStopOff = computed(() => this.stopping() && Object.isNull(this.secretWaiting()));
    this.secretWaiting = computed(() => {
      if (Object.isNull(this.leaveWait()) || !this.sendHolds().includes(SendHold.ReadsModels))
        return null;
      const waits = store.modelListWaits();
      const chosen = this.chosenProvider();
      const read = this.unreadRecipients().map(t => new ModelListSource(t.providerId, null));
      if (this.modelsLoading() && !Object.isNull(chosen))
        read.push(new ModelListSource(chosen, this.catalogFolder()));
      return read.some(t => waits.has(t.key)) ? KeyringWait.textOf(navigator.platform, Resources.secretWaiting) : null;
    });
    this.activeResponderId = computed(() => {
      const id = this.responderId();
      return Object.isNull(id) || Object.isNull(store.teammate(id)) ? null : id;
    });
    const canAsk = (teammateId: string): boolean => [null, TeammateStopReason.SignedOut].includes(store.teammateStopReason(teammateId, this.conversationId()));
    this.addressed = computed(() => [...new Set(MentionResolver.resolve(this.text(), this.teammateMentions()).map(t => t.teammateId))]
      .filter(t => canAsk(t)).map(t => store.teammateIn(this.conversationId(), t)).filter((t): t is Teammate => !Object.isNull(t)),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
    this.several = computed(() => this.addressed().length > 1);
    this.settingsId = computed(() => {
      const addressed = this.addressed();
      return (addressed.find(t => t.id === this.openedId()) ?? addressed.at(0))?.id ?? this.activeResponderId();
    });
    this.responder = computed(() => store.teammateIn(this.conversationId(), this.settingsId()));
    this.isElsewhere = computed(() => store.teammate(this.settingsId())?.isOnAnotherProvider(this.memberSettings()) === true);
    this.responderProvider = computed(() => store.providers().find(t => t.id === this.responder()?.providerId));
    this.stopReason = computed(() => {
      const responder = this.responder();
      if (Object.isNull(responder) || !store.loaded())
        return null;
      const reason = store.providerStopReason(responder.providerId);
      return reason === TeammateStopReason.SignedOut ? null : reason;
    });
    this.locked = computed(() => {
      const responder = this.responder();
      return !Object.isNull(responder) && !store.membersOf(this.conversationId()).some(t => t.teammateId === responder.id);
    });
    this.memberSettings = computed(() => {
      const id = this.settingsId();
      return store.membersOf(this.conversationId()).find(t => t.teammateId === id)?.settings ?? null;
    });
    this.responderSettings = computed(() => this.responder()?.settingsWith(this.memberSettings()) ?? null);
    this.memberTeammates = computed(() => NameOrder.sort(store.membersOf(this.conversationId())
      .map(t => store.teammateIn(t.chatId, t.teammateId)).filter((t): t is Teammate => !Object.isNull(t)), t => t.name));
    this.candidates = computed(() => {
      if (!Object.isNull(this.fixedTeammateId()) || this.isFanOut())
        return [];
      const members = this.memberTeammates();
      const candidates = new TeammateCandidates();
      const options = (section: string) => (teammate: Teammate): IMentionCandidateOptions =>
        ({ initials: TeammateName.initials(teammate.name), color: store.teammateColorOf(teammate.id), section,
          unavailable: !Object.isNull(store.providerStopReason(teammate.providerId)) });
      return [
        ...candidates.of(members, options(Resources.conversationMembersLabel)),
        ...candidates.of(store.teammates().filter(t => !members.some(u => u.id === t.id)), options(Resources.otherTeammatesLabel))
      ];
    });
    this.chosenKind = computed(() => Object.isNull(this.responder()) ? this.kind() : this.responderProvider()?.kind ?? null);
    this.chosenDescriptor = computed(() => store.kinds().find(t => t.id === this.chosenKind()));
    this.ownProvider = computed(() => this.providerId() ?? store.usualProviderOf(this.kind()));
    this.chosenProvider = computed(() => {
      const responder = this.responder();
      return Object.isNull(responder) ? this.ownProvider() : responder.providerId;
    });
    this.chosenStatus = computed(() => store.providers().find(t => t.id === this.chosenProvider())?.authStatus ?? null);
    this.isSignedOut = computed(() => !this.several() && this.chosenStatus() === AuthStatus.LoggedOut && this.catalog().saysSignedOut);
    this.needsProvider = computed(() => Object.isNull(this.responder()) && !Object.isNull(this.kind()) && Object.isNull(this.ownProvider()));
    this.chosenModel = computed(() => {
      const settings = this.responderSettings();
      return Object.isNull(settings) ? this.model() : settings.model;
    });
    this.chosenEffort = computed(() => {
      const settings = this.responderSettings();
      return Object.isNull(settings) ? this.effort() : settings.effort;
    });
    this.thread = computed(() => this.threadOf(this.chosenKind(), this.chosenProvider(), this.responder()?.id ?? this.responderId(), this.chosenModel(),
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
    this.pickedProvider = computed(() => {
      const responder = this.responder();
      const move = Object.isNull(responder) ? undefined : store.memberMoves().get(Resources.formatNoticeKey(this.conversationId(), responder.id));
      return move ?? this.selectedProvider();
    });
    this.chosenProfileDir = computed(() => store.providers().find(t => t.id === this.chosenProvider())?.profileDir ?? null);
    this.defaultLabel = computed(() => {
      const disabled = store.providers().find(t => t.id === this.chosenProvider() && !t.enabled);
      return Object.isUndefined(disabled) ? this.selectedProvider()?.fullLabel ?? store.kinds().find(t => t.id === this.kind())?.displayName ?? this.unnamedLabel()
        : Resources.formatDisabledProviderOption(ProviderChoice.ofProvider(disabled, store.kinds()).fullLabel);
    });
    this.chatContext = computed(() => this.several() ? null : store.contextOf(this.conversationId(), this.settingsId()));
    this.contextTeammate = computed(() => this.responder()?.name ?? store.kinds().find(t => t.id === this.kind())?.displayName ?? Resources.teamRunLabel);
    const hasImages = computed(() => this.attachments().some(t => t.isImage));
    const recipients = computed(() => {
      const mentioned = MentionResolver.resolve(this.text(), this.teammateMentions()).map(t => store.teammateIn(this.conversationId(), t.teammateId))
        .filter((t): t is Teammate => !Object.isNull(t));
      const responder = this.responder();
      return mentioned.length > 0 ? mentioned : Object.isNull(responder) ? null : [responder];
    });
    const parties = computed(() => [...new Set([...this.memberTeammates(), ...recipients() ?? []])].filter(t => canAsk(t.id)));
    const takesImages = (teammate: Teammate): boolean | null => {
      const model = teammate.settingsWith(store.membersOf(this.conversationId()).find(t => t.teammateId === teammate.id)?.settings ?? null).model;
      return ProviderModel.findIn(this.catalogOf(teammate)?.models ?? [], model)?.supportsImages ?? null;
    };
    this.imagesUnsupported = computed(() => {
      const answers = [...parties().map(takesImages), ...Object.isNull(recipients()) ? [this.selectedModel()?.supportsImages] : []];
      return hasImages() && answers.length > 0 && answers.every(t => t === false);
    });
    this.imagesLeftOut = computed(() => {
      const named = recipients();
      if (!hasImages())
        return [];
      if (Object.isNull(named))
        return this.selectedModel()?.supportsImages === false ? [this.defaultLabel()] : [];
      return named.filter(t => takesImages(t) === false).map(t => t.name);
    });
    effect(() => {
      const members = this.memberTeammates().filter(t => Object.isNull(store.providerStopReason(t.providerId)));
      const teammates = [...members, ...this.addressed(), ...hasImages() ? parties() : []].map(t => new CatalogSource(store.providerOf(t).kind, t.providerId));
      const kind = this.kind();
      const wanted: readonly CatalogSource[] = Object.isNull(this.responder()) || Object.isNull(kind) ? teammates : [...teammates, new CatalogSource(kind, this.ownProvider())];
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
        .set(SendHold.NoKind, Object.isNull(this.kind()))
        .set(SendHold.ReadsModels, isNew && (this.modelsLoading() || this.unreadRecipients().length > 0))
        .set(SendHold.ImagesUnsupported, isNew && this.imagesUnsupported())
        .set(SendHold.NeedsProvider, isNew && this.needsProvider())
        .set(SendHold.SignedOut, isNew && this.isSignedOut() && !this.isCommand())
        .set(SendHold.TeammateStopped, isNew && !Object.isNull(this.stopReason()) && !this.isCommand())
        .set(SendHold.Empty, String.isNullOrWhitespace(this.text()) && this.attachments().length === 0 && (editing?.message.attachments.length ?? 0) === 0);
      return [...holds].filter(([, isHeld]) => isHeld).map(([hold]) => hold);
    });
    this.isReading = computed(() => this.sendHolds().some(t => ComposerComponent.isRead(t)));
    this.canSend = computed(() => this.sendHolds().every(t => ComposerComponent.isRead(t)
      || (t === SendHold.Acting && this.isReading() && store.isOnlyStoppingIn(this.conversationId()))));
    this.startsUnprovided = computed(() => this.hasNoProvider() && Object.isNull(this.kind()) && Object.isNullOrUndefined(this.keptChoice()));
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
      if (this.needsProvider())
        return store.loaded() ? Resources.formatProviderNeeded(name) : null;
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
    this.chosenSpeed = computed(() => {
      const settings = this.responderSettings();
      return Object.isNull(settings) ? this.speed() : settings.speed;
    });
    this.defaultSpeed = computed(() => this.catalog().defaultSpeedOf(this.thread()?.model ?? this.chosenModel()));
    this.speedNote = computed(() => {
      const speed = this.store.chatSpeedOf(this.conversationId(), this.responder()?.id ?? this.responderId());
      if (Object.isNull(speed) || Object.isNull(speed.unavailable) || Object.isNull(this.chosenSpeed()))
        return null;
      const served = speed.served;
      return Resources.formatSpeedUnavailable(speed.unavailable,
        Object.isNull(served) ? null : this.speeds().find(t => t.id === served)?.name ?? Resources.formatEffort(served));
    });
    this.chosenMode = computed(() => {
      const responder = this.responder();
      if (Object.isNull(responder))
        return this.mode();
      const member = store.membersOf(this.conversationId()).find(t => t.teammateId === responder.id)?.mode ?? null;
      return this.catalog().resolveMode(member) ?? responder.mode;
    });
    this.selectedMode = computed(() => this.catalog().modeOf(this.chosenMode()));
    this.modeName = computed(() => {
      const chosen = this.chosenMode();
      return this.selectedMode()?.name ?? (Object.isNull(chosen) ? Resources.permissionsLabel : Resources.formatUnlisted(chosen));
    });
    this.defaultModeId = computed(() => this.responder()?.mode ?? this.catalog().defaultMode);
    this.defaultModeTag = computed(() => {
      const responder = this.responder();
      return Object.isNull(responder) ? Resources.defaultModeTag : Resources.formatOwnDefaultMode(responder.name);
    });
    this.unrestricted = computed(() => this.selectedMode()?.unrestricted === true);
    this.planFirstOffered = computed(() => !this.several() && !Object.isNull(this.catalog().planMode) && this.selectedMode()?.readOnly !== true);
    this.refusedModes = computed(() => RefusedMode.of(this.chosenDescriptor(), this.catalog().modes));
    this.planFirstRefusal = computed(() => this.several() || this.selectedMode()?.readOnly === true ? null
      : AbilityRefusal.of(this.chosenDescriptor(), ProviderAbility.PlanMode, Resources.planFirstAction));
    this.planFirst = computed(() => this.planFirstOffered() && store.conversation(this.conversationId())?.plansFirst(this.responder()?.id ?? null) === true);
    this.recipientModes = computed(() => {
      const modes = new Map<string, RecipientMode>();
      for (const teammate of this.addressed())
        modes.set(teammate.id, this.modeOf(teammate));
      return modes;
    });
    this.unreadRecipients = computed(() => this.addressed()
      .filter(t => store.providers().some(u => u.id === t.providerId) && Object.isUndefined(this.catalogOf(t))));
    this.chatPlanFirstOffered = computed(() => this.addressed().map(t => this.catalogOf(t)).some(t => !Object.isUndefined(t) && !Object.isNull(t.planMode)));
    this.chatPlanFirst = computed(() => store.conversation(this.conversationId())?.planFirst === true);
    this.warns = computed(() => this.several() ? [...this.recipientModes().values()].some(t => t.unrestricted) : this.unrestricted() && !this.planFirst());
    this.accessName = computed(() => {
      if (!this.several())
        return this.planFirst() ? Resources.planFirstLabel : this.modeName();
      const names = new Set([...this.recipientModes().values()].map(t => t.name));
      return names.size === 1 ? [...names].join(String.empty) : Resources.mixedPermissionsLabel;
    });
    this.accessGlyph = computed(() => this.warns() ? Resources.unrestrictedModeGlyph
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
      return Object.isNull(responder) ? this.chosenDescriptor()?.displayName ?? this.unnamedLabel() : Resources.formatMention(responder.name);
    });
    this.buttonLabel = computed(() => this.several() ? this.who()
      : [this.who(), this.modelName(), ...this.hasEfforts() && Object.isNull(this.effortRefusal()) ? [this.effortName()] : []]
        .filter(t => !Object.isNull(t)).join(Resources.titleSeparator));
    this.providerLine = computed(() => {
      const kind = this.chosenDescriptor();
      if (Object.isUndefined(kind) || this.several())
        return null;
      const left = this.usage.leftLabel(store.planUsageOf(kind.id, this.chosenProvider(), this.chosenModel()));
      const name = this.providerNameOf(kind);
      const own = `${Resources.titleSeparator}${kind.displayName}`;
      const shown = !Object.isNull(this.responder()) ? name : name === kind.displayName ? null : name.endsWith(own) ? name.slice(0, -own.length) : name;
      const parts = [shown, left].filter(t => !Object.isNull(t));
      return parts.length === 0 ? null : parts.join(Resources.titleSeparator);
    });
    this.summary = computed(() => {
      if (this.several())
        return this.who();
      const responder = this.responder();
      const provider = this.selectedProvider();
      const model = this.modelName();
      const parts = [responder?.name ?? this.defaultLabel()];
      if (!Object.isNull(model))
        parts.push(model);
      if (!Object.isNull(this.chosenEffort()))
        parts.push(this.effortName());
      if (!Object.isNull(responder) && !Object.isUndefined(provider))
        parts.push(provider.fullLabel);
      if (this.unrestricted())
        parts.push(this.modeName());
      return parts.join(Resources.titleSeparator);
    });

    effect(() => {
      this.chosenKind();
      this.chosenProvider();
      this.catalogFolder();
      this.stopReason();
      untracked(() => this.loadModels());
    });
    effect(() => {
      if (this.hasNoProvider() && store.kinds().length > 0)
        untracked(() => void store.searchFoundKinds());
    });
    effect(() => {
      const kinds = store.kinds();
      const own = this.ownChoice();
      const kept = this.keptChoice();
      const conversationId = this.conversationId();
      const preferred = store.defaultTeammate();
      const only = store.onlyTeammateChoice();
      const starting = store.startingKind();
      untracked(() => {
        if (kinds.length === 0)
          return;
        const follows = !Object.isNullOrUndefined(kept) && (conversationId !== this.keptConversationId || !ComposerComponent.sameResponder(kept, this.lastKept));
        const fresh = Object.isNullOrUndefined(kept) ? ComposerSettings.startingWith(preferred, null) ?? only : null;
        const current = this.currentSettings();
        const carried = Object.isNull(current) ? this.defaults.defaultChoice()
          : conversationId === this.keptConversationId ? null : current.withResponder(null);
        const found = own ?? store.inheritedChoiceOf(fresh ?? carried?.withMode(null) ?? null);
        if (Object.isNull(found) && Object.isNullOrUndefined(kept) && conversationId !== this.keptConversationId)
          this.applySettings(null);
        const opens = Object.isNull(own) && Object.isNullOrUndefined(kept) && (!Object.isNull(found) || Object.isNull(this.kind()));
        const local = opens ? this.store.startingChoiceOf(this.store.membersOf(conversationId).map(t => t.teammateId), found) : found;
        const listed = Object.isNull(local) || !kinds.some(t => t.id === local.kind) ? null : local;
        const base = listed ?? this.currentSettings() ?? (Object.isNull(starting) ? null : new ComposerSettings(starting, null, null, null));
        const remembered = !follows ? local : Object.isNull(base) ? ComposerSettings.fromResponder(kept) : base.following(kept);
        const applies = !Object.isNull(remembered) && kinds.some(t => t.id === remembered.kind);
        if (applies) {
          if (!remembered.equals(this.currentSettings()))
            this.applySettings(remembered);
          if (follows && !remembered.equals(own))
            this.choices.remember(conversationId, remembered);
        }
        else if (Object.isNull(this.kind()) && !Object.isNull(starting))
          this.selectKind(starting, false);
        if (!follows || applies) {
          this.keptConversationId = conversationId;
          this.lastKept = kept;
        }
        if (!follows)
          this.keepChoice();
      });
    });
    effect(() => {
      const id = this.conversationId();
      untracked(() => this.restore(id));
    });
    effect(() => {
      if (!Object.isNull(this.editing()) || Object.isNull(this.editingSignal()) || this.preparing())
        return;
      untracked(() => {
        const text = this.value();
        this.editingSignal.set(null);
        this.value.set(String.empty);
        this.chatDrafts.append(new ComposerDraft(this.shownConversationId, text, []));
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
    const doubted = computed(() => this.chosenStatus() === AuthStatus.LoggedOut || this.catalog().signedIn === false ? this.chosenProvider() : null);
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
      if ((this.catalog().awaitsTurn || this.chosenDescriptor()?.followsOwnConfig === true) && t.provenance?.requested.kind === this.chosenKind() && t.provenance.providerId === this.chosenProvider())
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
      const kind = this.chosenKind();
      const provider = this.chosenProvider();
      const plan = Object.isNull(kind) ? null : store.planUsageOf(kind, provider, this.chosenModel());
      const shown = this.usage.planStatus(plan, this.defaultLabel());
      untracked(() => {
        if (!Object.isNull(kind) && Object.isNull(plan) && Object.isNull(this.stopReason()))
          void store.readPlanUsage(kind, provider);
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
      this.accessName();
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
    effect(() => {
      const id = this.responderId();
      if (Object.isNull(this.fixedTeammateId()) && !Object.isNull(id) && store.screenConversationId() === this.conversationId()
        && store.areMembersLoaded(this.conversationId()) && !this.memberTeammates().some(t => t.id === id))
        untracked(() => this.selectResponder(null, false));
    });
    effect(() => {
      const fixed = this.fixedTeammateId();
      if (!Object.isNull(fixed) && this.responderId() !== fixed)
        untracked(() => this.responderId.set(fixed));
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
    if (Object.isNull(this.kind()))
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
    this.editingSignal.set(waiting);
    this.flags.answerAgain(waiting.chatId, waiting.message.answeredFlagIds);
    this.fill(waiting.message.text);
    this.box().nativeElement.focus();
  }

  protected answerFlag(flag: PersonFlag): void {
    this.box().nativeElement.focus();
    if (this.preparing())
      return;
    const text = this.text();
    const tracked = this.flags.answeredIn(flag.chatId, text).map(t => Resources.formatFlagQuote(t));
    const isNew = this.flags.answer(flag, text);
    if (!isNew)
      return;
    if (Object.isNull(flag.suggestedAnswer))
      this.edit(this.flagAnswerOf(flag, tracked, text));
    else
      this.suggest(this.suggestionOf(flag, flag.suggestedAnswer, text));
  }

  protected onInput(event: Event): void {
    if (event instanceof InputEvent && Resources.historyInputTypes.includes(event.inputType))
      this.flags.takeUp(this.shownConversationId, this.box().nativeElement.value);
  }

  private suggestionOf(flag: PersonFlag, answer: string, draft: string): AnswerSuggestion {
    const name = this.teammateMentions().find(t => t.teammateId === flag.teammateId)?.name;
    const unnamed = AnswerSuggestion.endsInCode(draft) ? AnswerSuggestion.above(draft, flag, undefined, answer)
      : AnswerSuggestion.under(draft, flag, undefined, answer);
    if (Object.isUndefined(name) || this.reachesWithAndWithoutAnswer(flag, unnamed))
      return unnamed;
    const named = AnswerSuggestion.under(draft, flag, name, answer);
    return this.reachesWithAndWithoutAnswer(flag, named) ? named : AnswerSuggestion.above(draft, flag, name, answer);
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
    const responderId = Object.isNull(editing) ? this.activeResponderId() : editing.message.responderTeammateId;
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
    this.editingSignal.set(null);
    this.fill(String.empty);
    this.showArrived();
    this.box().nativeElement.focus();
  }

  private editLastWaiting(event: KeyboardEvent): void {
    const last = this.store.waitingOf(this.conversationId()).at(-1);
    if (this.restoring() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || this.text().length > 0 || this.attachments().length > 0 || Object.isUndefined(last)
      || last.clips.length > 0)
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
    return this.usage.usedUpLabel(this.store.planUsageOfProvider(providerId, providerId === this.chosenProvider() ? this.chosenModel() : null));
  }

  protected editResponder(teammate: Teammate): void {
    const dialog = this.dialogs.open(TeammateDialogComponent, ".nol-teamrun-teammate-name");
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
    else
      await fanOut.stop();
  }

  protected pickFiles(input: HTMLInputElement): void {
    const files = input.files;
    if (!Object.isNull(files))
      this.addFiles(Array.from(files));
    input.value = String.empty;
  }

  protected paste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData(Resources.pastedTextMediaType) ?? String.empty;
    const files = text.length > ProtocolResources.contentClipLength
      ? [new File([text], Resources.pastedTextName, { type: Resources.pastedTextMediaType })] : Array.from(event.clipboardData?.files ?? []);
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
    this.attachmentError.set(null);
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

  protected selectKind(kind: string, chosen: boolean = true): void {
    if (kind === this.kind())
      return;
    this.catalog.set(ComposerComponent.emptyCatalog());
    this.modelsLoading.set(true);
    this.applySettings(new ComposerSettings(kind, null, null, this.store.startingProviderOf(kind)));
    this.keepChoice(this.conversationId(), this.currentSettings(), chosen);
  }

  protected selectOtherProvider(choice: ProviderChoice): void {
    const teammate = this.responder();
    if (!Object.isNull(teammate)) {
      void this.store.moveMember(this.conversationId(), teammate.id, choice);
      return;
    }
    this.catalog.set(ComposerComponent.emptyCatalog());
    this.modelsLoading.set(true);
    this.applySettings(new ComposerSettings(choice.kind, null, null, choice.providerId));
    this.keepChoice(this.conversationId(), this.currentSettings(), true);
  }

  protected addProvider(): void {
    const dialog = this.dialogs.open(ProviderDialogComponent, ".nol-teamrun-provider-name");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("chooseFolder", () => this.context.chooseFolderAsync());
    dialog.componentRef?.setInput("startingKind", this.chosenKind());
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected selectProvider(choice: ProviderChoice): void {
    if (choice.key === this.pickedProvider()?.key)
      return;
    const teammate = this.responder();
    if (!Object.isNull(teammate)) {
      void this.store.moveMember(this.conversationId(), teammate.id, choice);
      return;
    }
    this.reconcileProvider = choice.key;
    this.catalog.set(ComposerComponent.emptyCatalog());
    this.modelsLoading.set(true);
    this.kind.set(choice.kind);
    this.providerId.set(choice.providerId);
    this.keepChoice(this.conversationId(), this.currentSettings(), true);
  }

  protected selectModel(model: string | null): void {
    const teammate = this.responder();
    if (!Object.isNull(teammate)) {
      const own = !this.isElsewhere() && model === teammate.model;
      if (model !== this.chosenModel() || (own && !Object.isNull(this.memberSettings())))
        void this.chooseForChat(teammate, model, own ? teammate.effort : null, own ? teammate.speed : null);
      return;
    }
    this.effort.set(model === this.model() ? this.effort() : null);
    this.speed.set(model === this.model() ? this.speed() : null);
    this.model.set(model);
    this.keepChoice(this.conversationId(), this.currentSettings(), true);
  }

  protected selectEffort(effort: string | null): void {
    const teammate = this.responder();
    if (Object.isNull(teammate)) {
      this.effort.set(effort);
      this.keepChoice(this.conversationId(), this.currentSettings(), true);
    }
    else
      void this.chooseForChat(teammate, this.chosenModel(), effort, this.chosenSpeed());
  }

  protected selectSpeed(speed: string | null): void {
    const teammate = this.responder();
    if (Object.isNull(teammate)) {
      this.speed.set(speed);
      this.keepChoice(this.conversationId(), this.currentSettings(), true);
    }
    else
      void this.chooseForChat(teammate, this.chosenModel(), this.chosenEffort(), speed);
  }

  protected providerNameOf(kind: ProviderKind): string {
    const id = this.pickedProvider()?.providerId ?? this.chosenProvider();
    const provider = this.store.providers().find(t => t.id === id);
    if (Object.isUndefined(provider))
      return kind.displayName;
    const name = ProviderChoice.ofProvider(provider, this.store.kinds()).menuLabel;
    return provider.enabled ? name : Resources.formatDisabledProviderOption(name);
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

  private chooseForChat(teammate: Teammate, model: string | null, effort: string | null, speed: string | null): Promise<boolean> {
    const providerId = this.isElsewhere() ? teammate.providerId : null;
    return this.store.chooseInChat(this.conversationId(), teammate.id, new ChatMemberSettings(model, effort, speed, providerId));
  }

  protected selectMode(id: string, providerName: string): void {
    const catalog = this.catalog();
    const mode = id === this.defaultModeId() ? null : id;
    const teammate = this.responder();
    if (id === this.selectedMode()?.id)
      return;
    const conversationId = this.conversationId();
    UnrestrictedModeConfirmation.choose(this.dialogs, catalog.modeOf(id), providerName, () => {
      if (!Object.isNull(teammate)) {
        void this.store.setMemberMode(conversationId, teammate.id, mode);
        return;
      }
      this.mode.set(mode);
      this.keepChoice(this.conversationId(), this.currentSettings(), true);
    });
  }

  protected togglePlanFirst(): void {
    void this.store.setPlanFirst(this.conversationId(), !this.planFirst());
  }

  protected toggleChatPlanFirst(): void {
    void this.store.setPlanFirst(this.conversationId(), !this.chatPlanFirst());
  }

  protected selectResponder(id: string | null, chosen: boolean = true): void {
    this.responderId.set(id);
    const settings = this.currentSettings();
    if (!Object.isNull(settings))
      this.choices.remember(this.conversationId(), settings);
    this.keepChoice(this.conversationId(), settings, chosen);
  }

  protected loadModels(refresh: boolean = false, quiet: boolean = false): void {
    this.chosenCatalogRead.release();
    const kind = this.chosenKind();
    const provider = this.chosenProvider();
    if (!refresh)
      this.catalog.set(ComposerComponent.emptyCatalog());
    if (Object.isNull(kind) || !Object.isNull(this.stopReason()) || (Object.isNull(provider) && Object.isNull(this.responder()))) {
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
      if (Object.isNull(this.responder()) && t.exactModelOf(this.model()) !== this.model()) {
        this.model.set(t.exactModelOf(this.model()));
        this.keepChoice();
      }
      if (!t.failed && Object.isNull(this.responder()) && this.reconcileProvider === this.selectedProvider()?.key) {
        const previous = this.model();
        const model = t.resolveModel(previous);
        this.model.set(model);
        this.effort.set(model === previous ? t.resolveEffort(model, this.effort()) : null);
        this.speed.set(model === previous ? t.resolveSpeed(model, this.speed()) : null);
        this.mode.set(t.resolveMode(this.mode()));
        this.reconcileProvider = null;
        this.keepChoice();
      }
    });
  }

  private threadOf(kind: string | null, providerId: string | null, teammateId: string | null, model: string | null, effort: string | null): ChatThread | null {
    return this.store.followedThreadOf(this.conversationId(), teammateId, kind, providerId, model, effort);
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
    this.attachmentError.set(null);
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
    if (catalog.failed && catalog.modes.length === 0)
      return new RecipientMode(Resources.permissionsLabel, true);
    const member = this.store.membersOf(this.conversationId()).find(t => t.teammateId === teammate.id)?.mode ?? null;
    const id = catalog.resolveMode(member) ?? teammate.mode;
    const mode = catalog.modeOf(id);
    if (!Object.isNull(catalog.planMode) && mode?.readOnly !== true && this.store.conversation(this.conversationId())?.plansFirst(teammate.id) === true)
      return new RecipientMode(Resources.planFirstLabel, false);
    return new RecipientMode(mode?.name ?? (Object.isNull(id) ? Resources.permissionsLabel : Resources.formatUnlisted(id)), mode?.unrestricted === true);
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
    const fold = new ComposerBar(width(this.host), inset, length(card, t => t.maxWidth, Infinity), width(card) - width(bar),
      gap, ends, this.accessNeeds,
      Object.isUndefined(gauge) ? null : new FoldWidths(gauge.fullWidth(), gauge.textWidth()),
      new FoldWidths(chrome + natural(this.pickerLabel().nativeElement), chrome + natural(this.pickerShort().nativeElement)),
      chrome + ComposerBar.shortestName * length(summary, t => t.fontSize),
      Object.isUndefined(line) ? null : natural(line)).fold();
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
      this.draft.edit(new ComposerDraft(this.shownConversationId, this.value(), this.attachments()));
  }

  private close(): void {
    const edited = this.editedText();
    if (Object.isNull(edited) && !Object.isNull(this.editingSignal()))
      this.fill(String.empty);
    this.editingSignal.set(null);
    this.draft.release();
    this.draft = new ClosedDraft();
    if (!Object.isNull(edited))
      this.chatDrafts.append(new ComposerDraft(this.shownConversationId, edited, []));
  }

  private leaveEdit(): void {
    const edited = this.editedText();
    if (Object.isNull(edited))
      return;
    this.editingSignal.set(null);
    this.chatDrafts.append(new ComposerDraft(this.shownConversationId, edited, []));
  }

  private editedText(): string | null {
    const editing = this.editingSignal();
    const text = this.value();
    return Object.isNull(editing) || this.sending === this.draft || text.trim() === editing.message.text.trim() ? null : text;
  }

  private restore(conversationId: string): void {
    this.close();
    this.shownConversationId = conversationId;
    this.draft = this.drafts.open(conversationId, this.draftView);
    this.preparing.set(false);
    this.sending = null;
    this.isArriving = this.draft.isReading;
    if (this.isArriving)
      this.flags.startReading(conversationId);
    const { text, attachments } = this.draft.take();
    this.value.set(MessageQuote.withoutMentions(text));
    if (!this.isArriving && this.flags.isReading(conversationId))
      this.flags.endReading(conversationId, this.text());
    this.attachments.set(attachments);
    this.attachmentError.set(null);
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
    const { text, attachments } = this.draft.take();
    const missing = this.draft.takeMissing();
    this.attachments.set(attachments);
    this.showPreviews(attachments.filter(t => !shown.includes(t) && Object.isNull(t.previewUrl())));
    if (!Object.isNull(missing))
      this.attachmentError.set(missing.length === 0 ? null : Resources.formatDraftFilesMissing(missing));
    this.fill(text);
    if (this.isArriving && !this.draft.isReading) {
      this.isArriving = false;
      this.flags.endReading(this.shownConversationId, this.text());
    }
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
    this.attachmentError.set(null);
    this.chatDrafts.append(new ComposerDraft(offer.conversationId, offer.text, attachments));
    void this.draft.flush().then(() => this.showPreviews(attachments, offer.conversationId));
    this.box().nativeElement.focus();
  }

  private showPreviews(attachments: readonly ComposerAttachment[], conversationId: string = this.shownConversationId): void {
    for (const attachment of attachments)
      void attachment.loadPreview(path => this.store.shareAttachment(conversationId, path));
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

  private unnamedLabel(): string {
    return this.hasNoProvider() ? Resources.noProviderAddedLabel : Resources.teamRunLabel;
  }

  private viewedImages(): readonly ViewedImage[] {
    const conversationId = this.conversationId();
    return this.attachments().map(t => t.viewedImageIn(conversationId)).filter(t => !Object.isNull(t));
  }

  private currentSettings(): ComposerSettings | null {
    const kind = this.kind();
    return Object.isNull(kind) ? null : new ComposerSettings(kind, this.model(), this.effort(), this.ownProvider(), this.responderId(), this.speed(), this.mode());
  }

  private keepChoice(conversationId: string = this.conversationId(), settings: ComposerSettings | null = this.currentSettings(), chosen: boolean = false): void {
    const conversation = this.store.conversation(conversationId);
    if (Object.isNull(settings) || Object.isNull(conversation) || !Object.isNull(conversation.organizationChat))
      return;
    const responder = settings.toResponder();
    if (!ComposerComponent.sameResponder(responder, conversation.responder))
      void this.store.setResponder(conversationId, responder, chosen, !chosen && Object.isNull(responder.teammateId) && Object.isNull(conversation.responder));
  }

  private static sameResponder(a: ChatResponder | null | undefined, b: ChatResponder | null | undefined): boolean {
    return a === b || (!Object.isNullOrUndefined(a) && !Object.isNullOrUndefined(b) && JSON.stringify(a.toJson()) === JSON.stringify(b.toJson()));
  }

  private applySettings(settings: ComposerSettings | null): void {
    this.reconcileProvider = null;
    this.kind.set(settings?.kind ?? null);
    this.model.set(settings?.model ?? null);
    this.effort.set(settings?.effort ?? null);
    this.speed.set(settings?.speed ?? null);
    this.mode.set(settings?.mode ?? null);
    this.providerId.set(settings?.providerId ?? null);
    this.responderId.set(settings?.responderTeammateId ?? null);
  }

  private async send(delivery: MessageDelivery | null = null): Promise<void> {
    const kind = this.kind();
    const conversationId = this.conversationId();
    if (!this.canSend() || Object.isNull(kind))
      return;

    this.signOutNote.set(null);
    this.signOutFailure.set(null);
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
    const text = this.text().trim();
    const drafted = this.attachments();
    const prepared: MessageAttachment[] = [];
    const editing = this.editing();
    const draft = Object.isNull(editing) ? this.draft : new ClosedDraft();
    const answered = this.flags.takeAnswered(conversationId, text).map(t => t.id);
    const shown = this.draft;
    let isSent = false;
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
      const settings = new ComposerSettings(kind, this.model(), this.effort(), this.ownProvider(), this.responderId(), this.speed(), this.mode());
      const target = new SendTarget(conversationId, this.activeResponderId(), delivery ?? this.replyingDelivery(), this.fanOut(), editing, shown,
        new ComposerDraft(conversationId, this.value(), []));
      const mentions = MentionResolver.resolve(text, this.teammateMentions());
      if (drafted.some(t => !t.isSaved))
        await draft.flush();
      const attachments: AttachmentInput[] = [];
      for (const attachment of drafted) {
        const saved = await this.store.prepareAttachment(await attachment.toInput(t => this.store.grantFile(t)));
        prepared.push(saved);
        attachments.push(new AttachmentInput(saved.name, saved.mediaType, null, saved.path));
      }
      if (await this.deliver(target, text, settings, attachments, drafted.map(t => t.key), mentions.map(t => t.teammateId), answered)) {
        if (Object.isNull(target.fanOut)) {
          this.context.keepDocument(Resources.conversationDocumentName, conversationId);
          this.choices.remember(conversationId, settings);
          this.defaults.remember(settings);
        }
        const last = mentions.at(-1);
        const current = this.currentSettings();
        if (!Object.isUndefined(last)) {
          this.choices.remember(conversationId, settings.withResponder(last.teammateId));
          this.keepChoice(conversationId, settings.withResponder(last.teammateId));
        }
        else if (conversationId === this.conversationId() && !Object.isNull(current) && !settings.equals(current))
          this.choices.remember(conversationId, current);
        this.store.dismissHeldBack(conversationId);
        isSent = true;
      }
    }
    catch (error) {
      this.attachmentError.set(ChatStoreService.refusesAttachmentLink(error) ? Resources.attachmentLinkRefused : Resources.attachmentReadFailed);
    }
    finally {
      if (!isSent)
        this.flags.answerAgain(conversationId, answered);
      this.endSending(draft, isSent, shown);
      for (const attachment of prepared)
        await this.store.discardAttachment(attachment);
    }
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
    return JSON.stringify([this.conversationId(), this.kind(), this.ownProvider(), this.activeResponderId(), this.chosenProvider(),
      this.recipients().map(t => [t.id, t.providerId, t.settingsWith(null).toJson(), t.mode, chat?.plansFirst(t.id) === true]),
      this.model(), this.effort(), this.speed(), this.mode()]);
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
      return new RecipientChoice(t.id, member?.settings ?? null, member?.mode ?? null);
    });
  }

  private allowsMoreThan(shown: RecipientChoice): boolean {
    const teammate = this.store.teammateIn(this.conversationId(), shown.teammateId);
    const mode = this.recipientChoices().find(t => t.teammateId === shown.teammateId)?.mode ?? null;
    if (Object.isNull(teammate) || mode === shown.mode)
      return false;
    const catalog = this.catalogOf(teammate);
    return Object.isUndefined(catalog) || this.widens(catalog, teammate, shown.mode, mode);
  }

  private widens(catalog: ModelCatalog, teammate: Teammate, from: string | null, to: string | null): boolean {
    const before = catalog.modeOf(catalog.resolveMode(from) ?? teammate.mode);
    const after = catalog.modeOf(catalog.resolveMode(to) ?? teammate.mode);
    if (!Object.isNull(catalog.planMode) && after?.readOnly !== true && this.store.conversation(this.conversationId())?.plansFirst(teammate.id) === true)
      return false;
    return after?.id !== before?.id && UnaskedLevel.of(after, UnaskedLevel.UNRESTRICTED) > UnaskedLevel.of(before, UnaskedLevel.READS);
  }

  private stoppedReplies(): readonly string[] {
    return this.store.runningRepliesOf(this.conversationId()).map(t => t.id).filter(t => this.store.isCancelling(t));
  }

  private failedLists(): readonly (string | null)[] {
    const isReading = this.modelsLoading();
    const failed = this.addressed().filter(t => this.catalogOf(t)?.failed === true && !(isReading && t.providerId === this.chosenProvider())).map(t => t.id);
    return this.catalog().failed && !isReading ? [null, ...failed] : failed;
  }

  private warnedRecipients(): readonly string[] {
    return this.several() ? [...this.recipientModes()].filter(([, mode]) => mode.unrestricted).map(([id]) => id) : this.warns() ? [this.who()] : [];
  }

  private deliver(target: SendTarget, text: string, settings: ComposerSettings, attachments: readonly AttachmentInput[], sources: readonly string[],
    mentioned: readonly string[], answered: readonly string[]): Promise<boolean> {
    const { conversationId, responderId, delivery, fanOut, editing } = target;
    if (!Object.isNull(fanOut))
      return fanOut.send(text, settings, attachments, sources);
    if (!Object.isNull(editing))
      return this.saveEdit(editing, target, text, mentioned, answered);
    return this.watchSend(conversationId, Object.isNull(this.store.runningReplyOf(conversationId))
      ? this.store.send(text, settings, conversationId, attachments, mentioned, responderId, answered)
      : this.store.addWaiting(text, settings, conversationId, delivery, attachments, mentioned, responderId, answered));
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
    this.chatDrafts.watchEdit(typed, saving, () => draft !== this.draft);
    const saved = await saving;
    if (saved && this.editingSignal() === editing)
      this.editingSignal.set(null);
    return saved;
  }

  private commandMentionsOf(command: string): readonly MentionSpan[] | null {
    const text = this.text();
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

  private async signOutAsync(providerId: string | null): Promise<void> {
    const provider = this.store.providers().find(t => t.id === providerId && this.store.canSignOut(t));
    if (Object.isUndefined(provider)) {
      this.signOutFailure.set(Resources.logoutUnavailable);
      return;
    }
    const report = (message: string): void => this.signOutFailure.set(message);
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
