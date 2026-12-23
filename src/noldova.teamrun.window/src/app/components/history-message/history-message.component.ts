/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  type InputSignal,
  linkedSignal,
  type OnInit,
  output,
  type OutputEmitterRef,
  type Signal,
  signal,
  untracked,
  viewChild,
  type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  ApprovalKind, ApprovalStatus, AuthStatus, ContentClip, type Chat, DetailKind, type FileChangeSummary, type FileEdit, MentionResolver,
  type Message, type MessageAttachment, MessageAuthor, type MessageDetail, type MessageSender, MessageStatus,
  AbilityAnswer, type Page, PermissionPayload, ProviderAbility, type ReplyPlan, Resources as ProtocolResources, type Teammate, TeammateMention,
  WrittenImageReader
} from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonSize,
  ButtonVariant,
  ChipComponent,
  ChipKind,
  ContextMenuTriggerDirective,
  DialogService,
  FileBadgeComponent,
  IconButtonComponent,
  type ILinkReferenceSource,
  type LinkReference,
  LinkReferenceCardComponent,
  type LinkMenuEvent,
  LinkOpenEvent,
  MarkdownLinkSchemes,
  type MentionCandidate,
  MenuComponent,
  MenuItemComponent,
  MessageActionDirective,
  MessageAuthor as Author,
  type MessageBlock,
  MessageBlockKind,
  MessageComponent,
  MessageFooterEndDirective,
  MessageFooterPlacement,
  MessageImageDirective,
  MessageLayout,
  MessageSlot,
  MessageSlotDirective,
  MessageStatus as Status,
  MessageText,
  MessageTimeFormat,
  OverlayAlignment,
  OverlaySide,
  PopoverTriggerDirective,
  type ShellRun,
  ShellRunOutputDirective,
  type ShellRunState,
  type ToolCall,
  ToolCallOutputState,
  ToolCallStatus,
  TooltipDirective,
  VirtualRowEndDirective
} from "@noldova/ui.components.angular";

import { ChatAction } from "../../enums/chat-action";
import { ReplyActivity } from "../../enums/reply-activity";
import { RunChoice } from "../../enums/run-choice";
import { SegmentKind } from "../../enums/segment-kind";
import { ActivityEntry } from "../../models/activity-entry";
import { ApprovalGroup } from "../../models/approval-group";
import { FooterFocus } from "../../models/footer-focus";
import type { HeaderGroups } from "../../models/header-groups";
import type { NameFolds } from "../../models/name-folds";
import { MessageHeaders } from "../../models/message-headers";
import { CardFile } from "../../models/card-file";
import { JoinedFileEdit } from "../../models/joined-file-edit";
import type { ReplyExpansion } from "../../models/reply-expansion";
import type { ReplyFiles } from "../../models/reply-files";
import { LinePlace } from "../../models/line-place";
import { LinkCard } from "../../models/link-card";
import { FileMenuTarget } from "../../models/file-menu-target";
import { FolderShowLabel } from "../../models/folder-show-label";
import type { IRowReveal } from "../../interfaces/i-row-reveal";
import type { IShellRunAt } from "../../interfaces/i-shell-run-at";
import type { ActivityStep } from "../../models/activity-step";
import { PendingMoves } from "../../models/pending-moves";
import { RowBody } from "../../models/row-body";
import { ScrollReveal } from "../../models/scroll-reveal";
import { ChatIds } from "../../models/chat-ids";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import { KeyedImage } from "../../models/keyed-image";
import { KeyedMissingImage } from "../../models/keyed-missing-image";
import { MarkdownImageSource } from "../../models/markdown-image-source";
import { MessageControlState } from "../../models/message-control-state";
import { NoteRows } from "../../models/note-rows";
import { OrganizationPlace } from "../../models/organization-place";
import type { ModelCatalog } from "../../models/model-catalog";
import { ReplyFold } from "../../models/reply-fold";
import { ReplyFoldSource } from "../../models/reply-fold-source";
import type { ReplyGroups } from "../../models/reply-groups";
import type { ReplySegment } from "../../models/reply-segment";
import { LabelledStats } from "../../models/labelled-stats";
import { OpenFilePart } from "../../models/open-file-part";
import { OpenStats } from "../../models/open-stats";
import type { ReplyStats } from "../../models/reply-stats";
import { SentMessage } from "../../models/sent-message";
import { SingleStep } from "../../models/single-step";
import type { SourceRows } from "../../models/source-rows";
import type { StepRoster } from "../../models/step-roster";
import type { SustainHandover } from "../../models/sustain-handover";
import { TimedSegment } from "../../models/timed-segment";
import { TitleReveal } from "../../models/title-reveal";
import type { WaitingEntry } from "../../models/waiting-entry";
import { WaitingNote } from "../../models/waiting-note";
import type { WakeReceived } from "../../models/wake-received";
import { WorkLines } from "../../models/work-lines";

import { Resources } from "../../../resources";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatFileReferences } from "../../services/chat-file-references";
import { ShownCardReferences } from "../../services/shown-card-references";
import { ChatLinkReferences } from "../../services/chat-link-references";
import { ChatStoreService } from "../../services/chat-store.service";
import { ChatTerminals } from "../../services/chat-terminals";
import { ConversationActions } from "../../services/conversation-actions";
import { ClippedContentService } from "../../services/clipped-content.service";
import { ClockService } from "../../services/clock.service";
import { FormatterService } from "../../services/formatter.service";
import { GroupActivityService } from "../../services/group-activity.service";
import { MotionPreferenceService } from "../../services/motion-preference.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { ReplyPart } from "../../models/reply-part";
import { ReplySection } from "../../models/reply-section";
import { ReplyTools } from "../../models/reply-tools";
import { PaintPacerService } from "../../services/paint-pacer.service";
import { TimeFormatService } from "../../services/time-format.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { ViewedImage } from "../../models/viewed-image";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { ActivityBlockComponent } from "../activity-block/activity-block.component";
import { AloneImageDirective } from "../alone-image.directive";
import { CutNamesDirective } from "../cut-names.directive";
import { EditedFilesComponent } from "../edited-files/edited-files.component";
import { ImagePreviewComponent } from "../image-preview/image-preview.component";
import { InlineTerminalComponent } from "../inline-terminal/inline-terminal.component";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { PageCardComponent } from "../pages/page-card/page-card.component";
import { PlanCardComponent } from "../plan-card/plan-card.component";
import { ReplyApprovalsComponent } from "../reply-approvals/reply-approvals.component";
import { ReplyStatsComponent } from "../reply-stats/reply-stats.component";
import { RewindDialogComponent } from "../rewind-dialog/rewind-dialog.component";
import { RowStartDirective } from "../row-start.directive";
import { RunningWorkComponent } from "../running-work/running-work.component";
import { RowWords } from "../row-words";
import { SentMessageComponent } from "../sent-message/sent-message.component";
import { StatsWidthDirective } from "../stats-width.directive";
import { TextClickDirective } from "../text-click.directive";
import { UsageHandOffLineComponent } from "../usage-hand-off-line/usage-hand-off-line.component";
import { WaitingCountComponent } from "../waiting-count/waiting-count.component";
import { WaitingLineComponent } from "../waiting-line/waiting-line.component";
import { WakeLineComponent } from "../wake-line/wake-line.component";

@Component({
  selector: "nol-teamrun-history-message",
  imports: [
    FileBadgeComponent,
    ActivityBlockComponent, AloneImageDirective, ButtonComponent, ChipComponent, ContextMenuTriggerDirective, CutNamesDirective, EditedFilesComponent, IconButtonComponent, ImagePreviewComponent,
    InlineTerminalComponent, KeepsTabDirective, LinkReferenceCardComponent, MenuComponent, MenuItemComponent, MessageActionDirective, MessageComponent,
    MessageFooterEndDirective, MessageImageDirective, MessageSlotDirective, NgTemplateOutlet, RowStartDirective,
    PageCardComponent, PlanCardComponent, PopoverTriggerDirective, ReplyApprovalsComponent, ReplyStatsComponent, RunningWorkComponent, SentMessageComponent,
    ShellRunOutputDirective, StatsWidthDirective, TextClickDirective, TooltipDirective, UsageHandOffLineComponent, VirtualRowEndDirective, WaitingCountComponent, WaitingLineComponent,
    WakeLineComponent
  ],
  providers: [ImageViewerService.provider, BackgroundTaskStoreService.provider, ClippedContentService.provider, ReplyLinksService],
  host: {
    "[attr.data-message-id]": "rowKey()", "[class.inline]": "replyRow() !== null", "[class.nol-teamrun-column]": "replyRow() === null",
    "[class.from-person]": "isPerson()", "[class.empty-reply-shown]": "isEmptyReply()",
    "[class.blank]": "isBlank()", "[class.follows-text]": "followsText()", "[class.is-followed]": "isFollowed()",
    "[class.name-only]": "showsNameOnly()", "[class.in-work-line]": "isInLine()",
    "[class.ends-folded]": "endsWithoutFooter()", "[class.holds-tools-only]": "holdsToolsOnly() || section() !== null",
    "[class.ends-part]": "endsPart()", "[class.name-active]": "isNameActive()", "[class.waits-for-turn]": "waitsForTurn()", "[class.folds-line]": "isFolded()",
    "[class.yields-time]": "yieldsTime()", "(focusin)": "followApproval()"
  },
  templateUrl: "./history-message.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../gutter-inset.css", "../fold-line.css", "../jump-mark.css",
    "../running-dot.css", "./history-message.component.css"]
})
export class HistoryMessageComponent implements OnInit {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);
  private readonly groupActivity: GroupActivityService | null = inject(GroupActivityService, { optional: true });
  private readonly clock: ClockService = inject(ClockService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  private readonly terminals: ChatTerminals | null = ChatTerminals.of(this.context);
  private readonly injector: Injector = inject(Injector);
  private readonly headers: MessageHeaders = new MessageHeaders(this.store, this.formatter, this.tasks);
  private readonly fileMenu: Signal<ContextMenuTriggerDirective> = viewChild.required(ContextMenuTriggerDirective);
  protected readonly fileMenuTarget: WritableSignal<FileMenuTarget | null> = signal<FileMenuTarget | null>(null);
  protected readonly folderShowLabel: string = FolderShowLabel.of(navigator.platform);
  private readonly rowReveal: IRowReveal | null = inject(ScrollReveal.rows, { optional: true });
  private readonly hasStepLine: Signal<boolean> = computed(() => !Object.isNull(this.latestStep()));
  private readonly motion: MotionPreferenceService = inject(MotionPreferenceService);
  private readonly pacer: PaintPacerService = inject(PaintPacerService);
  private stopSlots: () => void = () => undefined;
  private readonly stepFrame: WritableSignal<number> = signal(0);
  private readonly stepReveal: TitleReveal = new TitleReveal(() => this.stepFrame.update(t => t + 1));
  private readonly shownSteps: Set<string> = new Set();
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private shownApprovals: readonly string[] = [];
  private focusedApprovalId: string | null = null;
  private focusingApprovalId: string | null = null;
  private readonly chatIds: Map<number, ChatIds> = new Map();
  private readonly now: WritableSignal<number> = signal(this.clock.now());
  private initialKeys: ReadonlySet<number> = new Set();
  private filePaths: readonly string[] = [];

  public readonly sourceMessage: InputSignal<Message> = input.required<Message>({ alias: "message" });
  public readonly joinedGroup: InputSignal<ReplyPart | null> = input<ReplyPart | null>(null);
  private readonly startsJoined: Signal<boolean> = computed(() => !Object.isNull(this.joinedGroup()));
  protected readonly groupBeforeSteer: Signal<ReplyPart | null> = computed(() => this.headerGroups()?.partBeforeSteer(this.sourceMessage()) ?? null);
  public readonly sectionFolds: InputSignal<NameFolds | null> = input<NameFolds | null>(null);
  public readonly section: InputSignal<ReplySection | null> = input<ReplySection | null>(null);
  private readonly sections: Signal<readonly ReplySection[]> = computed(() => {
    const source = this.sourceMessage();
    const steers = Object.isNull(this.section()) && source.author === MessageAuthor.Provider ? this.store.steersOf(source.id) : [];
    return steers.length === 0 ? [] : ReplySection.of(source, steers);
  });
  protected readonly earlierSections: Signal<readonly ReplySection[]> = computed(() => this.sections().slice(0, -1));
  protected readonly currentPart: Signal<ReplySection | undefined> = computed(() => this.section() ?? this.sections().at(-1));
  protected readonly callSource: Signal<Message> = computed(() => this.currentPart()?.source ?? this.message());
  public readonly message: Signal<Message> = computed(() => this.sections().at(-1)?.reply ?? this.sourceMessage());
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);
  public readonly groups: InputSignal<ReplyGroups | null> = input<ReplyGroups | null>(null);
  public readonly headerGroups: InputSignal<HeaderGroups | null> = input<HeaderGroups | null>(null);
  public readonly nameFolds: InputSignal<NameFolds | null> = input<NameFolds | null>(null);
  public readonly rows: InputSignal<SourceRows | null> = input<SourceRows | null>(null);
  public readonly noteRows: InputSignal<NoteRows | null> = input<NoteRows | null>(null);
  public readonly flashStart: InputSignal<Date | null> = input<Date | null>(null);
  public readonly revealsPlan: InputSignal<boolean> = input<boolean>(false);
  public readonly revealsStep: InputSignal<number | null> = input<number | null>(null);
  public readonly revealsText: InputSignal<string | null> = input<string | null>(null);
  public readonly awaitsFlash: InputSignal<boolean> = input<boolean>(false);
  public readonly flashedSteerId: InputSignal<string | null> = input<string | null>(null);
  public readonly replyRow: InputSignal<number | null> = input<number | null>(null);
  public readonly isReaderAtEnd: InputSignal<boolean> = input<boolean>(true);
  public readonly flashReady: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  protected readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly loading: ToolCallOutputState = ToolCallOutputState.Loading;
  protected readonly failed: ToolCallOutputState = ToolCallOutputState.Failed;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly endSide: OverlaySide = OverlaySide.end;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly start: OverlayAlignment = OverlayAlignment.Start;
  protected readonly footerEnd: MessageFooterPlacement = MessageFooterPlacement.End;
  protected readonly clockTime: MessageTimeFormat = MessageTimeFormat.Clock;
  private readonly controlKey: Signal<string> = computed(() => this.currentPart()?.key ?? this.message().id);
  private readonly local: Signal<MessageControlState> = computed(() => {
    this.controlKey();
    return new MessageControlState();
  });
  protected readonly state: Signal<MessageControlState> = computed(() => !Object.isNull(this.replyRow()) ? this.local()
    : this.store.messageControlsOf(this.message().chatId, this.controlKey()) ?? this.local());
  protected readonly isPerson: Signal<boolean> = computed(() => this.message().author === MessageAuthor.User);
  protected readonly isOwnWords: Signal<boolean> = computed(() => MessageHeaders.isOwnWords(this.message()));
  protected readonly layout: Signal<MessageLayout> = computed(() => this.isOwnWords() ? MessageLayout.Column : MessageLayout.Gutter);
  protected readonly runsShell: Signal<boolean> = computed(() => !this.isPerson() && !Object.isNull(this.terminals)
    && (Object.isNull(this.section()) || !this.formatter.isActive(this.callSource())));
  protected readonly terminalOwner: Signal<string> = computed(() => ChatTerminals.ownerFor(this.message().chatId));
  protected readonly runBlocks: Signal<ReadonlyMap<string, ReadonlySet<number>>> = computed(() =>
    this.terminals?.inlineTerminals?.blocksOf(this.terminalOwner(), this.message().id) ?? new Map());
  protected readonly bodySite: Signal<string> = computed(() => {
    const preceding = this.currentPart()?.preceding;
    return Object.isNullOrUndefined(preceding) ? Resources.runBodySite : Resources.formatSteerSlot(preceding.id);
  });
  protected readonly bodyRunOutputs: Signal<ReadonlySet<number>> = computed(() => this.runBlocks().get(this.bodySite()) ?? new Set());
  protected readonly planRunOutputs: Signal<ReadonlySet<number>> = computed(() => this.runBlocks().get(Resources.runPlanSite) ?? new Set());
  protected readonly runStates: Signal<ReadonlyMap<string, ReadonlyMap<number, ShellRunState>>> = computed(() =>
    this.terminals?.inlineTerminals?.statesOf(this.terminalOwner(), this.message().id) ?? new Map());
  protected readonly bodyRunStates: Signal<ReadonlyMap<number, ShellRunState>> = computed(() => this.runStates().get(this.bodySite()) ?? new Map());
  protected readonly planRunStates: Signal<ReadonlyMap<number, ShellRunState>> = computed(() => this.runStates().get(Resources.runPlanSite) ?? new Map());
  protected readonly isActive: Signal<boolean> = computed(() => this.formatter.isActive(this.message()));
  private readonly groupLive: Signal<Message | null> = computed(() => {
    return this.formatter.liveOf(this.lineHead(), this.lineFollowers());
  });
  private readonly shownWorkers: Signal<readonly Message[]> = computed(() =>
    this.hasNameWork() ? this.nameMembers() : this.hasWorkLine() ? [this.lineHead(), ...this.lineFollowers()] : []);
  protected readonly isWorkActive: Signal<boolean> = computed(() => this.shownWorkers().some(t => this.formatter.isActive(t)));
  protected readonly isWorkWaiting: Signal<boolean> = computed(() => !Object.isNull(this.formatter.askingIn(this.shownWorkers())));
  protected readonly showsWorkDot: Signal<boolean> = computed(() => this.isWorkActive()
    && (this.isWorkWaiting() || !this.hasStepDot() && !this.shownWorkers().some(t => this.groupActivity?.hasStepDot(t.id) === true)));
  private readonly stoppable: Signal<readonly Message[]> = computed(() => {
    if (!Object.isNull(this.section()))
      return [];
    const reply = this.sourceMessage();
    const workers = this.shownWorkers().filter(t => !this.isJoinedStart(t));
    if (this.earlierSections().length === 0)
      return this.formatter.stoppableOf(workers);
    return this.formatter.stoppableOf(workers.length === 0 ? [reply] : workers.map(t => t.id === reply.id ? reply : t));
  });
  protected readonly canStop: Signal<boolean> = computed(() => this.stoppable().length > 0);
  protected readonly stopping: Signal<boolean> = computed(() => this.canStop() && this.stoppable().every(t => this.store.isCancelling(t.id)));
  private readonly isStopAsked: Signal<boolean> = computed(() => this.stoppable().some(t => this.store.isCancelling(t.id)));
  protected readonly isAsking: Signal<boolean> = computed(() => this.headers.isAsking(this.message()));
  protected readonly askers: Signal<ReadonlySet<string | null> | null> = computed(() => this.headers.askersOf(this.message()));
  protected readonly asked: Signal<readonly PermissionPayload[]> = computed(() => this.store.pendingApprovalsOf(this.message().id)
    .filter(t => t.kind === ApprovalKind.Permission).map(t => PermissionPayload.fromJson(t.payload)));
  protected readonly segments: Signal<readonly ReplySegment[]> = computed(() => this.isPerson() ? []
    : this.formatter.segments(this.message()).filter(t => t.key !== this.emptyText()));
  protected readonly activitySegments: Signal<readonly ReplySegment[]> = computed(() => this.segments().filter(t => t.kind === SegmentKind.Activity));
  protected readonly isInLine: Signal<boolean> = computed(() => Object.isNull(this.replyRow()) && !Object.isNull(this.rows()?.work.lineWith(this.message()) ?? null));
  private readonly isListedInLine: Signal<boolean> = computed(() => this.isInLine() && this.isFolded());
  private readonly returned: Signal<SentMessage | null> = computed(() => SentMessage.returnedBy(this.message()));
  protected readonly sentMessages: Signal<readonly SentMessage[]> = computed(() => {
    const returned = this.returned();
    return Object.isNull(returned) || this.isListedInLine() ? [] : [returned];
  });
  protected readonly unsentMessages: Signal<readonly SentMessage[]> = computed(() =>
    this.formatter.isActive(this.callSource()) ? [] : this.formatter.unsentOf(this.callSource(), this.activitySegments().flatMap(t => t.entries), this.store.teammates()));
  protected readonly errorSegments: Signal<readonly ReplySegment[]> = computed(() => this.segments().filter(t => t.detail?.kind === DetailKind.Error));
  protected readonly stoppedErrors: Signal<ReadonlySet<MessageDetail | null>> = computed(() =>
    new Set(this.message().details.filter(t => t.kind === DetailKind.Error && FormatterService.stopsSustain(t))));
  protected readonly timedSegments: Signal<readonly TimedSegment[]> = computed(() => this.segments().flatMap(t =>
    (Object.isNull(t.detail) ? t.entries.map(u => u.detail) : [t.detail]).slice(0, 1).map(u => new TimedSegment(t.key, Date.parse(u.createdAt)))));
  protected readonly targetStep: Signal<number | null> = computed(() => this.revealsStep() ?? this.formatter.textStepOf(this.callSource(), this.revealsText()));
  protected readonly revealedStep: Signal<number | null> = computed(() => {
    const target = this.targetStep();
    return Object.isUndefined(this.currentPart()) || this.message().details.some(t => t.sequence === target) ? target : null;
  });
  protected readonly hasActivity: Signal<boolean> = computed(() => this.activitySegments().length > 0 && this.stepEntries().length > 0);
  protected readonly isActivityOpen: Signal<boolean> = computed(() => {
    const section = this.section();
    const owner = this.sectionFolds();
    if (!Object.isNull(section) && !Object.isNull(owner))
      return owner.isSectionOpen(section.key);
    const folds = this.nameFolds();
    return Object.isNull(folds) ? this.state().activityChoice() === true : folds.isOpen(this.message());
  });
  private readonly foldable: Signal<ReplyFold> = computed(() => {
    const part = this.currentPart();
    return this.formatter.foldOf(this.message(), this.segments(), part?.prompts ?? []);
  });
  protected readonly fold: Signal<ReplyFold> = linkedSignal<ReplyFoldSource, ReplyFold>({
    source: () => new ReplyFoldSource(this.message().id, this.foldable(), this.isReaderAtEnd(), this.segments().at(-1)?.key ?? -1),
    computation: (source, previous) => source.isReaderAtEnd || Object.isUndefined(previous) || previous.source.id !== source.id
      || previous.source.fold.isLastTextOnly !== source.fold.isLastTextOnly ? source.fold
      : previous.value.withNewFolds(source.fold, previous.source.lastKey)
  });
  private readonly isFolded: Signal<boolean> = computed(() => this.fold().isLastTextOnly && !this.isActivityOpen());
  private readonly isLeftOut: Signal<boolean> = computed(() => this.nameFolds()?.leavesOut(this.message()) === true);
  private readonly textsBeforeOpening: Signal<ReadonlySet<number>> = linkedSignal<boolean, ReadonlySet<number>>({
    source: () => this.isFolded(),
    computation: (isFolded, previous) => isFolded || Object.isUndefined(previous) ? new Set() : untracked(() => new Set(this.segments().map(t => t.key)))
  });
  private readonly textsHiddenClosed: Signal<ReadonlySet<number>> = computed(() => !this.fold().isLastTextOnly ? new Set()
    : this.nameFolds()?.foldsWhole(this.message()) === true ? new Set(this.segments().map(t => t.key)) : this.fold().foldedKeys);
  protected readonly stepEntries: Signal<readonly ActivityEntry[]> = computed(() => this.segments().flatMap(t =>
    t.kind === SegmentKind.Activity ? t.entries : t.key !== this.returned()?.sequence && this.fold().foldedKeys.has(t.key)
      ? [new ActivityEntry(t.requiredDetail, null)] : []));
  private readonly singleSteps: Signal<ReadonlyMap<number, SingleStep>> = computed(() => new Map(this.activitySegments().flatMap(t =>
    this.singleStepsOf(t).map(single => [t.key, single] as const))));
  private readonly wholeRuns: Signal<readonly number[]> = computed(() => [...this.singleSteps()].flatMap(([key, single]) => single.opensWhenCut && !single.opens ? [key] : []),
    { equal: (a, b) => a.join() === b.join() });
  private readonly cutRuns: WritableSignal<ReadonlySet<number>> = signal(new Set(), { equal: (a, b) => [...a].join() === [...b].join() });
  private readonly cutTitles: WritableSignal<ReadonlySet<number>> = signal(new Set(), { equal: (a, b) => [...a].join() === [...b].join() });
  private readonly openTitles: Signal<readonly number[]> = computed(() => [...this.singleSteps()].flatMap(([key, single]) =>
    single.opensWhenCut && this.isShownOpen(key) ? [key] : []), { equal: (a, b) => a.join() === b.join() });
  private readonly isLiveTitleCut: WritableSignal<boolean> = signal(false);
  protected readonly liveHeadline: Signal<string | null> = computed(() => this.isLiveTitleCut() ? null : this.latestStep()?.title ?? null);
  private readonly resizes: WritableSignal<number> = signal(0);
  private readonly isLiveRunOpen: Signal<boolean> = computed(() => {
    const last = this.segments().at(-1);

    return last?.kind === SegmentKind.Activity && last.entries.length > 1 && this.state().isRunOpen(last.key, ChatDetails.openFailedSteps());
  });
  private readonly allowsLiveLine: Signal<boolean> = computed(() => {
    const running = this.runningMember();
    return !this.isInLine() && !Object.isNull(running) && this.activeRows().includes(running) && ChatDetails.liveStep();
  });
  private readonly hasLiveLine: Signal<boolean> = computed(() => this.allowsLiveLine()
    && (this.isFolded() || !(this.runningMember() === this.message() && this.isLiveRunOpen())));
  private readonly runningEntries: Signal<readonly ActivityEntry[]> = computed(() => {
    const running = this.runningMember();
    if (Object.isNull(running) || running === this.message())
      return this.stepEntries();

    const emptyText = this.tools.emptyTextIn(running);
    const { foldedKeys } = this.foldOf(running);
    return this.formatter.segments(running).filter(t => t.key !== emptyText).flatMap(t => t.kind === SegmentKind.Activity ? t.entries
      : this.isFolded() && foldedKeys.has(t.key) ? [new ActivityEntry(t.requiredDetail, null)] : []);
  });
  private readonly isLineYielded: Signal<boolean> = computed(() => this.endsWithShownText(this.message(), this.segments(), this.isFolded() ? this.fold() : null));
  protected readonly latestStep: Signal<ActivityStep | null> = computed(() => {
    const running = this.runningMember();
    if (Object.isNull(running) || !this.hasLiveLine())
      return null;
    if (running === this.message())
      return this.isLineYielded() ? null : this.formatter.latestStepOf(running, this.runningEntries(), this.rootPath(), this.areStepsGrowing(), this.rosterOf(running));

    if (this.isFolded() && this.endsWithShownText(running, this.formatter.segments(running), this.foldOf(running)))
      return null;
    return this.formatter.latestStepOf(running, this.runningEntries(), this.rootPath(), this.formatter.segments(running).at(-1)?.kind === SegmentKind.Activity,
      this.rosterOf(running));
  });
  private readonly ownFiles: Signal<ReplyFiles> = computed(() => this.filesOf(this.sourceMessage()));
  private readonly hasOwnFiles: Signal<boolean> = computed(() => Object.isNull(this.section())
    && (this.ownFiles().hasChanges || this.changesLeftOf(this.ownFiles()).length > 0));
  private readonly otherReplies: Signal<readonly Message[]> = computed(() => {
    if (!this.holdsFiles())
      return [];
    const group = this.joinedGroup() ?? this.part();
    const members = group.members.filter(t => t.id !== this.message().id && t !== group.joinedStart?.reply);
    const folds = this.sectionFolds() ?? this.nameFolds();
    return [...members, ...folds?.repliesFoldedWith(group.first) ?? []];
  }, { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly loadedOthers: Signal<readonly Message[]> = computed(() => this.otherReplies().map(t => this.clipped.withLoaded(t)),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly otherFiles: Signal<readonly ReplyFiles[]> = computed(() => this.loadedOthers().map(t => this.filesOf(t)));
  private readonly cardFiles: Signal<readonly ReplyFiles[]> = computed(() => {
    if (!this.holdsFiles())
      return [];
    const files = this.startsJoined() ? this.otherFiles() : [...this.otherFiles(), this.ownFiles()];
    return files.toSorted((a, b) => a.reply.sequence - b.reply.sequence);
  });
  private readonly cardRows: Signal<readonly CardFile[]> = computed(() =>
    CardFile.of(this.cardFiles().map(t => t.files), this.cardFiles().map(t => t.reply.id)));
  protected readonly edits: Signal<readonly (FileEdit | FileChangeSummary)[]> = computed(() => this.cardRows().map(t => t.edit));
  protected readonly filesExpansion: Signal<ReplyExpansion> = computed(() => {
    const own = this.state().expansion;
    return this.otherReplies().map(t => this.store.messageControlsOf(t.chatId, this.keyOf(t))?.expansion).find(t => t?.hasFileChanges === true) ?? own;
  });
  private readonly openFiles: Signal<readonly CardFile[]> = computed(() => {
    const expansion = this.filesExpansion();
    const open = expansion.fileList() ? expansion.openOf(this.edits()) : [];
    return this.cardRows().filter(t => open.includes(t.edit));
  });
  private readonly openParts: Signal<readonly OpenFilePart[]> = linkedSignal<readonly OpenFilePart[], readonly OpenFilePart[]>({
    source: () => this.openFiles().flatMap(file => this.cardFiles().filter(t => file.pathsIn(t).length > 0).map(t => {
      const paths = file.pathsIn(t);
      const isWhole = !t.reply.hasEarlierDetails && paths.every(path => this.clipped.changesLeftOf(t.reply, path).length === 0);
      return new OpenFilePart(file.edit.past.identity, t.reply.id, isWhole ? t.linesOf(paths) : [], isWhole);
    })),
    computation: (parts, previous) => {
      const shown = previous?.value ?? [];
      return OpenFilePart.shownOf(parts, shown.length > 0 ? shown : untracked(() => this.filesExpansion().fileParts()));
    }
  });
  protected readonly openEdits: Signal<readonly FileEdit[]> = computed(() =>
    this.openFiles().flatMap(({ edit }) => {
      const parts = this.openParts().filter(t => t.file === edit.past.identity);
      return parts.length === 0 ? [] : [new JoinedFileEdit(edit, parts.map(t => t.lines))];
    }));
  protected readonly clippedNotes: Signal<readonly ClippedNote[]> = computed(() => this.message().details.flatMap(t => {
    if (t.kind === DetailKind.Plan && t.clips.length > 0)
      return [new ClippedNote(t.sequence, Resources.clippedPlanNote)];
    const image = this.formatter.isGeneratedImage(t) ? this.formatter.clippedImageOf(this.message(), t, this.rootPath()) : null;
    if (!Object.isNull(image))
      return [new ClippedNote(t.sequence, Resources.formatImageLoadFailed(image.name))];
    const clip = t.kind === DetailKind.Text || t.kind === DetailKind.Error ? t.clips.find(u => u.path === ContentClip.pathOf([ProtocolResources.textField])) : undefined;
    return Object.isUndefined(clip) ? [] : [new ClippedNote(t.sequence, Resources.formatOutputShown(t.text.length, clip.length))];
  }));
  private readonly cutReplies: Signal<readonly Message[]> = computed(() =>
    this.otherFiles().filter(t => t.reply.hasEarlierDetails && this.openFiles().some(file => file.pathsIn(t).length > 0)).map(t => t.reply));
  protected readonly clippedChangesState: Signal<ToolCallOutputState> = computed(() => {
    const states = [...this.cardFiles().map(t => this.clipped.stateOf(t.reply.id, this.changesLeftOf(t))),
      ...this.cutReplies().map(t => this.store.hasUnreadRest(t.id) ? ToolCallOutputState.Failed : ToolCallOutputState.Loading)];
    return [ToolCallOutputState.Loading, ToolCallOutputState.Failed].find(t => states.includes(t)) ?? ToolCallOutputState.Idle;
  });
  protected readonly rootPath: Signal<string | null> = computed(() => this.store.folderOf(this.message().chatId));
  private readonly fileReferences: Signal<ILinkReferenceSource | null> = computed(() => {
    const rootPath = this.rootPath();
    return this.isPerson() || Object.isNull(rootPath) ? null : new ChatFileReferences(this.store, this.message().chatId, rootPath);
  });
  protected readonly references: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.rootPath, this.fileReferences);
  private readonly rowBody: Signal<RowBody> = computed(() => new RowBody(this.chatTitleOf, this.references()));
  protected readonly linkCard: Signal<LinkCard | null> = computed(() => HistoryMessageComponent.cardOf(this.onlyLinkRead()));
  protected readonly pageCards: Signal<readonly { readonly pageId: string; readonly page: Page | null }[]> = computed(() => {
    const message = this.message();
    const cards = new Map<string, { readonly pageId: string; readonly page: Page | null }>();
    for (const entry of this.formatter.activity(message)) {
      const step = PageCardComponent.stepOf(entry.detail.payload, entry.detail.text, entry.result?.text ?? null);
      if (Object.isNull(step))
        continue;
      if (Object.isNull(step.page) && !this.formatter.isStepRunning(message, entry))
        continue;
      cards.delete(step.pageId);
      cards.set(step.pageId, step);
    }
    return [...cards.values()];
  });
  protected readonly writtenImages: Signal<readonly ViewedImage[]> = computed(() => {
    const message = this.message();
    const rootPath = this.rootPath();
    return this.isPerson() || this.isActive() || Object.isNull(rootPath) ? []
      : new WrittenImageReader().shownPathsOf(message, rootPath).slice(0, Resources.maximumShownImages)
        .map(t => ViewedImage.written(message.chatId, message.id, t, null, message.pictureSizeOf(t)));
  });
  private readonly otherFolders: Signal<readonly string[]> = computed(() => this.store.otherFoldersOf(this.message().chatId));
  private readonly hasOutsideImage: Signal<boolean> = computed(() => !this.isPerson() && !this.isActive()
    && new WrittenImageReader().markdownImageSourcesOf(this.message()).some(t => !Object.isNull(this.outsidePathOf(t))));
  protected readonly markdownImageSources: Signal<readonly MarkdownImageSource[]> = computed(() => {
    const message = this.message();
    const rootPath = this.rootPath();
    const reader = new WrittenImageReader();
    return this.isPerson() || this.isActive() ? [] : reader.markdownImageSourcesOf(message).flatMap((t, i) => {
      const path = Object.isNull(rootPath) ? null : reader.markdownImagePathIn(t, rootPath, this.otherFolders());
      const image = Object.isNull(path) ? ViewedImage.fromDataUrl(message.chatId, message.id, i, t)
        : ViewedImage.written(message.chatId, message.id, path, null, message.pictureSizeOf(path));
      return Object.isNull(image) ? [] : [new MarkdownImageSource(t, image)];
    });
  });
  protected readonly markdownImages: Signal<readonly ViewedImage[]> = computed(() => this.markdownImageSources().map(t => t.image)
    .filter((t, i, all) => all.findIndex(u => u.key === t.key) === i));
  protected readonly generatedImages: Signal<ReadonlyMap<number, ViewedImage>> = computed(() => {
    const message = this.message();
    const rootPath = this.rootPath();
    const images = new Map<number, ViewedImage>();
    for (const t of this.segments().filter(u => u.kind === SegmentKind.Image)) {
      const image = this.formatter.generatedImageOf(message, t.requiredDetail, rootPath);
      if (!Object.isNull(image) && Object.isNull(this.formatter.clippedImageOf(message, t.requiredDetail, rootPath)))
        images.set(t.key, image);
    }
    return images;
  });
  protected readonly missingImages: Signal<readonly KeyedMissingImage[]> = computed(() => {
    const message = this.message();
    const rootPath = this.rootPath();
    return this.segments().filter(t => t.kind === SegmentKind.Image).flatMap(t => {
      const missing = this.formatter.missingImageOf(message, t.requiredDetail, rootPath);
      return Object.isNull(missing) ? [] : [new KeyedMissingImage(t.key, missing)];
    });
  });
  protected readonly plan: Signal<ReplyPlan | null> = computed(() => this.formatter.planOf(this.message(), this.callSource()));
  protected readonly ownsPlanFocus: Signal<boolean> = computed(() => {
    if (!this.revealsPlan())
      return false;
    const target = this.callSource().details.findLast(t => t.kind === DetailKind.Plan && !t.isNested);
    return !Object.isUndefined(target) && this.message().details.includes(target);
  });
  protected readonly planSegment: Signal<ReplySegment | undefined> = computed(() => this.segments().find(t => t.kind === SegmentKind.Plan));
  protected readonly isPlanOpen: Signal<boolean> = computed(() => this.state().expansion.plan() ?? this.awaitsPlanApproval());
  protected readonly approvalGroups: Signal<readonly ApprovalGroup[]> = computed(() => {
    const timed = this.timedSegments();
    const part = this.currentPart();
    const groups = new Map<number, string[]>();
    for (const approval of this.store.approvalsOf(this.message().id).filter(t => t.kind === ApprovalKind.Question || t.status === ApprovalStatus.Pending)) {
      const createdAt = Date.parse(approval.createdAt);
      if (part?.containsTime(createdAt) === false)
        continue;
      const key = timed.findLast(t => t.at <= createdAt)?.key ?? -1;
      groups.set(key, [...(groups.get(key) ?? []), approval.id]);
    }
    const shown: ApprovalGroup[] = [];
    groups.forEach((ids, key) => shown.push(new ApprovalGroup(key, ids)));
    return shown;
  });
  protected readonly awaitsPlanApproval: Signal<boolean> = computed(() => this.store.awaitsPlanApproval(this.message()));
  protected readonly approvingPlan: WritableSignal<boolean> = signal(false);
  protected readonly movesCommands: Signal<boolean> = computed(() => this.formatter.isActive(this.callSource()) && this.movesCommandsOf(this.callSource()));
  protected readonly pendingMoves: WritableSignal<PendingMoves> = signal(new PendingMoves());
  protected readonly movingSteps: Signal<ReadonlySet<number>> = computed(() => this.pendingMoves().sequencesOf(this.message().id));
  protected readonly folderLinks: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly generatedImageEntries: Signal<readonly KeyedImage[]> = computed(() => {
    const entries: KeyedImage[] = [];
    this.generatedImages().forEach((image, key) => entries.push(new KeyedImage(key, image)));
    return entries;
  });
  protected readonly generatedImageList: Signal<readonly ViewedImage[]> = computed(() => [...this.generatedImages().values()]);
  protected readonly attachedImages: Signal<readonly ViewedImage[]> = computed(() => {
    const message = this.message();
    return message.attachments.filter(t => t.isImage).map(t => ViewedImage.of(message.chatId, t));
  });
  protected readonly author: Signal<Author> = computed(() => this.headers.authorOf(this.message()));
  protected readonly rowKey: Signal<string> = computed(() => {
    const end = this.section()?.end;
    return Object.isNullOrUndefined(end) ? this.message().id : Resources.formatSteerSlot(end.id);
  });
  protected readonly time: Signal<Date> = computed(() => new Date(this.message().createdAt));
  protected readonly timeTooltipSide: Signal<OverlaySide> = computed(() =>
    this.rows()?.work.isAfterRun(this.message()) === true ? OverlaySide.below : OverlaySide.above);
  protected readonly catalog: Signal<ModelCatalog | undefined> = computed(() => this.store.loadedCatalogOf(this.message()));
  protected readonly authorDescription: Signal<string | null> = computed(() => this.isPerson() ? null
    : this.formatter.authorDescription(this.message(), this.store.kinds(), this.catalog()));
  private readonly keptStats: Signal<OpenStats | null> = computed(() => {
    if (!Object.isNull(this.section()))
      return null;
    const open = this.groupActivity?.openStats() ?? null;
    return !Object.isNull(open) && this.namesPart() && this.sharers().some(t => t.id === open.openedId && !this.isJoinedStart(t)) ? open : null;
  });
  protected readonly shownStats: Signal<ReplyStats | null> = computed(() =>
    (this.namesPart() && Object.isNull(this.section()) ? this.tools.stats() : null) ?? this.keptStats()?.stats ?? null);
  private readonly statsTrigger: Signal<PopoverTriggerDirective | undefined> = viewChild<PopoverTriggerDirective>("statsTrigger");
  private readonly statsLabel: Signal<string | null> = computed(() => ReplyTools.labelOf(this.shownStats()));
  protected readonly labelledStats: Signal<LabelledStats | null> = computed(() => {
    const stats = this.shownStats();
    const label = this.statsLabel();
    return Object.isNull(stats) || Object.isNull(label) ? null : new LabelledStats(label, stats);
  });
  protected readonly footerStats: Signal<ReplyStats | null> = computed(() => this.shownStats());
  protected readonly footerLabelled: Signal<LabelledStats | null> = computed(() => this.labelledStats());
  protected readonly statusLabel: Signal<string | null> = computed(() => this.headers.statusLabelOf(this.message()));
  protected readonly statusKind: Signal<ChipKind> = computed(() => this.message().status === MessageStatus.Failed ? ChipKind.Failed : ChipKind.Status);
  protected readonly taskKind: ChipKind = ChipKind.Status;
  protected readonly isOutside: Signal<boolean> = computed(() => this.message().sender?.outside === true);
  protected readonly isUrgent: Signal<boolean> = computed(() => FormatterService.isUrgent(this.message()));
  protected readonly workingMembers: Signal<readonly Message[]> = computed(() =>
    this.isPerson() || this.continued() ? [] : this.withOwn(this.headerGroups()?.countedAt(this.message()) ?? [this.message(), ...this.followers()]));
  protected readonly joinedStart: Signal<ReplySection | undefined> = computed(() => this.part().joinedStart);
  protected readonly hasRunningWork: Signal<boolean> = computed(() =>
    this.headers.runningWorkOf(this.workingMembers(), this.currentPart(), this.joinedStart()).length > 0);
  protected readonly teammates: Signal<readonly Teammate[]> = this.store.teammates;
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() => {
    const candidates = new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) }));
    const message = this.message();
    if (message.author === MessageAuthor.User && Object.isNull(message.sender))
      return candidates;
    const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.lineSeparator);
    const named = new Set(MentionResolver.resolveTeammateText(text, candidates.map(t => new TeammateMention(t.id, t.name))).map(t => t.teammateId));
    return candidates.filter(t => named.has(t.id) && t.id !== message.sender?.teammateId);
  });
  protected readonly status: Signal<Status> = computed(() => HistoryMessageComponent.statusOf(this.message().status));
  protected readonly head: Signal<Message | null> = computed(() => {
    const groups = this.groups();
    return Object.isNull(groups) || !groups.continues(this.message()) ? null : groups.headOf(this.message());
  });
  protected readonly continued: Signal<boolean> = computed(() => !Object.isNull(this.head()));
  protected readonly isEmptyReply: Signal<boolean> = computed(() => this.rows()?.isEmptyReply(this.message()) === true);
  private readonly emptyText: Signal<number | null> = computed(() => this.tools.unshownTextOf(this.message()));
  protected readonly grouped: Signal<boolean> = computed(() => this.startsJoined() || this.isEmptyReply() || this.joins(this.message()));
  private readonly hasOwnHeader: Signal<boolean> = computed(() => !Object.isNull(this.statusLabel()) || this.hasRunningWork() || this.isOutside() || this.isUrgent());
  private readonly part: Signal<ReplyPart> = computed(() =>
    this.headerGroups()?.partOf(this.message()) ?? new ReplyPart([this.message()], [this.message()]), { equal: (a, b) => a.equals(b) });
  private readonly sharers: Signal<readonly Message[]> = computed(() => this.withOwn(this.part().members),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly tools: ReplyTools = new ReplyTools(this.part, this.rows, this.sharers);
  private readonly workers: Signal<readonly Message[]> = computed(() => this.withOwn(this.part().workers),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly isSharing: Signal<boolean> = computed(() => this.sharers().length > 1);
  private readonly offLineSharers: Signal<readonly Message[]> = computed(() => this.sharers().filter(t => this.isOffLine(t)));
  private readonly partWork: Signal<readonly Message[]> = computed(() => {
    const head = this.offLineSharers().reduce(first => first);
    const inView = new Set(this.nameFolds()?.repliesInView(this.message()).map(t => t.id));
    return [head, ...this.workers().filter(t => t.id !== head.id && !inView.has(t.id) && this.isOffLine(t))];
  });
  private readonly namedRunner: Signal<Message | null> = computed(() => this.sharers().find(t => this.formatter.isActive(t) && this.hasNameRow(t)) ?? null);
  private readonly lastShown: Signal<Message> = computed(() => this.lastVisible(true));
  private readonly holdsFiles: Signal<boolean> = computed(() => Object.isNull(this.section())
    ? this.holdsFooter() : this.startsJoined() && this.hasVisibleDetails(this.message()));
  private readonly holdsFooter: Signal<boolean> = computed(() => this.lastShown().id === this.message().id);
  private readonly holdsTools: Signal<boolean> = computed(() =>
    this.part().first.id === this.message().id);
  private readonly namesPart: Signal<boolean> = computed(() => !this.startsJoined() && this.part().isNamedBy(this.message()));
  protected readonly followsText: Signal<boolean> = computed(() => this.startsJoined() || !this.part().isNamedBy(this.message()));
  protected readonly isFollowed: Signal<boolean> = computed(() => this.isSharing() && !this.holdsFooter());
  protected readonly followers: Signal<readonly Message[]> = computed(() => this.groups()?.followersOf(this.message()) ?? []);
  protected readonly groupHasActivity: Signal<boolean> = computed(() => !this.isPerson()
    && [this.lineHead(), ...this.lineFollowers()].some(t => this.formatter.segments(t).some(segment => segment.kind === SegmentKind.Activity)));
  protected readonly groupHasSteps: Signal<boolean> = computed(() => !this.isPerson() && this.hasActivity());
  private readonly carriesLine: Signal<boolean> = computed(() => this.isFolded()
    ? this.lineRow().id === this.message().id : this.lineCarrier().id === this.message().id);
  private readonly lineCarrier: Signal<Message> = computed(() => this.namedRunner() ?? this.lastShown());

  protected readonly waitsForTurn: Signal<boolean> = computed(() => !this.isPerson() && this.formatter.isWaitingForTurn(this.message()));
  protected readonly isLeavingQueue: Signal<boolean> = computed(() => this.store.isCancelling(this.message().id));
  protected readonly waiting: Signal<readonly WaitingEntry[]> = computed(() =>
    this.part().isUnderLine ? [] : this.rows()?.work.waitingOn(this.shownWorkers()) ?? []);
  private readonly nameMembers: Signal<readonly Message[]> = computed(() => {
    const members = this.partWork();
    const place = members.findIndex(t => t.id === this.message().id);
    const shown = new Set(this.offLineSharers().map(t => t.id));
    const starts = members.flatMap((t, index) => index === place || shown.has(t.id) && this.startsRow(t) ? [index] : []);
    const at = starts.indexOf(place);
    return members.slice(at === 0 ? 0 : place, starts[at + 1] ?? members.length);
  }, { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly nameLive: Signal<Message | null> = computed(() => {
    const members = this.nameMembers();
    return this.formatter.liveOf(members.reduce(first => first), members.slice(1));
  });
  private readonly nameWorking: Signal<number | null> = computed(() => {
    if (!Object.isNull(this.nameLive()))
      return null;
    const members = this.hasRunningWork() ? this.workingMembers() : this.nameMembers();
    const live = this.rows()?.work.live;
    return live?.startedIn(members, this.earlierSections().length > 0 ? this.sourceMessage() : null, this.joinedStart()) ?? null;
  });
  private readonly nameHasActivity: Signal<boolean> = computed(() =>
    this.nameMembers().some(t => this.formatter.segments(t).some(u => u.kind === SegmentKind.Activity)));
  protected readonly hasNameWork: Signal<boolean> = computed(() => !this.startsJoined() && !this.isPerson() && !this.isInLine() && Object.isNull(this.replyRow()) && this.startsRow(this.message())
    && !this.waitsForTurn() && (this.nameHasActivity() || this.nameOpens() || !Object.isNull(this.nameWorking())
      || this.message().author === MessageAuthor.Provider && (Object.isNull(this.message().startedAt) || !Object.isNull(this.nameLive()))));
  protected readonly isNameActive: Signal<boolean> = computed(() => !this.isInLine() && !Object.isNull(this.nameLive()));
  private readonly nameCounts: Signal<readonly string[]> = computed(() => {
    const owner = this.sectionFolds() ?? this.nameFolds();
    return this.fold().isLastTextOnly ? owner?.countsOf(this.message(), this.part()) ?? [] : [];
  });
  protected readonly nameOpens: Signal<boolean> = computed(() => this.fold().isLastTextOnly
    && (this.nameHasActivity() || this.nameCounts().length > 0 || !Object.isNull(this.section()) && this.fold().foldedKeys.size > 0
      || this.nameFolds()?.holdsMore(this.message()) === true));
  protected readonly nameWorked: Signal<string> = computed(() => {
    const members = this.nameMembers();
    const working = this.nameWorking();
    return Object.isNull(working) ? this.labelOf(members.reduce(first => first), members.slice(1), this.nameLive())
      : Resources.formatWorkingFor(Resources.formatDuration(Math.max(0, this.now() - working)));
  });
  protected readonly nameTexts: Signal<readonly string[]> = computed(() => {
    const worked = this.nameWorked();
    const counts = this.nameCounts();
    const isTimed = this.nameHasActivity() || !Object.isNull(this.nameLive()) || !Object.isNull(this.nameWorking()) || counts.length === 0;
    const times = this.hasRunningWork() ? [worked] : [worked, Resources.shortWorkOf(worked)];
    const counted = isTimed ? times.flatMap(t => counts.map(u => `${t}${Resources.workSeparator}${u}`)) : counts;
    const label = counted.find(() => true) ?? worked;
    const sent = this.fold().isLastTextOnly ? this.nameMembers().flatMap(t => this.formatter.sentOf(t, this.formatter.activity(t))) : [];
    const named = sent.length === 0 ? [] : Resources.cutNamesOf(SentMessage.recipientsOf(sent, this.store.teammates()))
      .map(t => `${label}${Resources.workSeparator}${Resources.formatSentCount(sent.length)}${t}`);
    return [...named, ...counted, ...isTimed ? times : []];
  });
  protected readonly minimumWords: Signal<readonly string[]> = computed(() =>
    this.nameTexts().slice(-1).flatMap(t => t.split(Resources.workSeparator)));
  private readonly hasWorkLine: Signal<boolean> = computed(() => (!Object.isNull(this.replyRow()) || this.isEmptyReply() && this.fold().isLastTextOnly) && this.carriesLine() && !this.waitsForTurn()
    && (this.groupHasActivity() || this.message().author === MessageAuthor.Provider && !this.workedWithoutSteps()));
  private readonly workedWithoutSteps: Signal<boolean> = computed(() => !Object.isNull(this.message().startedAt)
    && Object.isNull(this.groupLive()));

  protected readonly yieldsTime: Signal<boolean> = computed(() => {
    const pointed = this.groupActivity?.pointedId() ?? null;
    return !Object.isNull(pointed) && pointed !== this.message().id;
  });
  protected readonly showsFooter: Signal<boolean> = computed(() => ChatDetails.footerAlways()
    || this.isSharing() && this.holdsTools() && this.groupActivity?.isApproached(this.sharers()) === true);

  protected readonly isWorkInFooter: Signal<boolean> = computed(() => !this.fold().isLastTextOnly);

  protected readonly showsFooterWork: Signal<boolean> = computed(() => this.hasWorkLine() && this.isWorkInFooter());
  private readonly liveOwnStep: Signal<ActivityEntry | null> = computed(() => {
    const message = this.message();
    if (!this.allowsLiveLine() || this.runningMember() !== message || this.isLineYielded())
      return null;
    const sequence = this.formatter.latestStepOf(message, this.stepEntries(), this.rootPath(), false)?.sequence;
    return this.stepEntries().find(t => t.detail.sequence === sequence) ?? null;
  });
  protected readonly liveCardEntries: Signal<readonly ActivityEntry[]> = computed(() => {
    const sequence = this.latestStep()?.sequence;
    return this.runningEntries().filter(t => t.detail.sequence === sequence);
  });
  private readonly isLiveStepListed: Signal<boolean> = computed(() => {
    const sequence = this.latestStep()?.sequence;
    if (this.isFolded())
      return false;
    if (this.isLiveOwn())
      return this.activitySegments().some(t => this.stepsIn(t).some(u => u.detail.sequence === sequence)
        && (!Object.isNull(this.singleStepIn(t.key)) || this.isRunOpen(t.key)));
    const live = this.liveCardMessage();
    return this.formatter.segments(live).filter(t => t.entries.some(u => u.detail.sequence === sequence)).some(({ key, entries }) => entries.length > 1
      ? this.liveControls().isRunOpen(key, ChatDetails.openFailedSteps()) : !entries.some(t => this.formatter.isStepRunning(live, t)));
  });
  private readonly liveControls: Signal<MessageControlState> = computed(() => {
    const message = this.liveCardMessage();
    return this.isLiveOwn() ? this.state() : this.store.messageControlsOf(message.chatId, this.keyOf(message)) ?? new MessageControlState();
  });
  private readonly liveCall: Signal<ToolCall | undefined> = computed(() =>
    this.formatter.callsOf(this.liveCardMessage(), this.liveCardEntries(), this.rootPath(), false, this.isLiveAsking(), this.liveAskers(),
      this.catalog(), this.liveAsked()).at(0));
  private readonly liveStatus: Signal<ToolCallStatus | undefined> = computed(() => this.liveCall()?.status);
  protected readonly liveOpens: Signal<boolean> = computed(() => {
    const call = this.liveCall();
    return !Object.isUndefined(call) && (!Object.isNull(this.runStoodFor()) || !this.isLiveStepListed() && (this.isLiveWhole() ? this.isLiveTitleCut() || this.isLiveStepChosen()
      : FormatterService.hasBody(call) || this.liveCardEntries().some(t => t.detail.kind === DetailKind.Reasoning)
        || this.formatter.sentOf(this.liveCardMessage(), this.liveCardEntries()).length > 0));
  });
  private readonly runStoodFor: Signal<number | null> = computed(() => {
    const last = this.segments().at(-1);
    return !this.isFolded() && this.runningMember() === this.message() && last?.kind === SegmentKind.Activity && last.entries.length > 1
      && this.entriesAboveLiveLine(last).length === 0 ? last.key : null;
  });
  protected readonly liveWaiting: Signal<string | null> = computed(() => {
    const status = this.liveStatus();
    return status === ToolCallStatus.AwaitingAnswer ? Resources.awaitingAnswerLabel : status === ToolCallStatus.AwaitingPermission ? Resources.awaitingApprovalLabel : null;
  });
  protected readonly hasLiveDot: Signal<boolean> = computed(() => !this.isFolded() && this.liveStatus() === ToolCallStatus.Running
    && this.liveCardEntries().every(t => t.detail.kind !== DetailKind.Reasoning) && !(this.isLiveStepListed() && this.hasListedDot()));
  private readonly hasListedDot: Signal<boolean> = computed(() => this.isActive() && !this.isFolded() && this.activitySegments().some(t => {
    const single = this.singleStepIn(t.key);
    return Object.isNull(single) ? this.isRunOpen(t.key) && this.formatter.callsOf(this.callSource(), this.stepsIn(t), this.rootPath(), this.areStepsGrowing() && this.isLiveRun(t.key),
      this.isAsking(), this.askers(), this.catalog(), this.asked()).some(u => u.status === ToolCallStatus.Running) : single.isRunning;
  }));
  private readonly hasStepDot: Signal<boolean> = computed(() => this.areSlotsShown() && (this.hasListedDot()
    || this.hasLiveDot() && this.blocks().some(t => t instanceof MessageSlot && t.id === Resources.liveStepSlot)));
  private readonly isLiveWhole: Signal<boolean> = computed(() => {
    const title = this.latestStep()?.title ?? String.empty;
    return this.liveCardEntries().some(t => t.detail.kind === DetailKind.Reasoning && this.rowBody().isWholeThought(t.detail.text, title));
  });
  private readonly isLiveStepChosen: Signal<boolean> = computed(() => {
    const sequence = this.latestStep()?.sequence;
    const controls = this.liveControls();
    return !Object.isUndefined(sequence) && controls.liveStep() === sequence && controls.expansion.activity().has(sequence);
  });
  protected readonly isLiveStepOpen: Signal<boolean> = computed(() => this.liveOpens() && this.isLiveStepChosen());
  protected readonly liveRunBlocks: Signal<ReadonlyMap<string, ReadonlySet<number>>> = computed(() =>
    this.terminals?.inlineTerminals?.blocksOf(this.terminalOwner(), this.liveCardMessage().id) ?? new Map());
  protected readonly liveRunStates: Signal<ReadonlyMap<string, ReadonlyMap<number, ShellRunState>>> = computed(() =>
    this.terminals?.inlineTerminals?.statesOf(this.terminalOwner(), this.liveCardMessage().id) ?? new Map());
  protected readonly liveMovable: Signal<number | null> = computed(() => {
    const step = this.latestStep();
    const running = this.liveCardMessage();
    if (Object.isNull(step) || !this.movesCommandsOf(running) || this.liveStatus() !== ToolCallStatus.Running)
      return null;
    const detail = running.details.find(t => t.sequence === step.sequence);
    const movable = FormatterService.isMovable(detail);
    return movable ? step.sequence : null;
  });
  protected readonly stopsOnWorkLine: Signal<boolean> = computed(() => this.hasNameWork() || this.hasWorkLine() && !this.isWorkInFooter() && this.areSlotsShown());
  private readonly lineHead: Signal<Message> = computed(() => this.offLineSharers().reduce(first => first));
  private readonly groupRows: Signal<readonly Message[]> = computed(() => this.offLineSharers());
  private readonly activeRows: Signal<readonly Message[]> = computed(() => this.groupRows().filter(t => this.formatter.isActive(t)));
  private readonly lineRow: Signal<Message> = computed(() => {
    const rows = this.groupRows();
    const next = rows.findLastIndex(t => !this.formatter.isActive(t)) + 1;

    return rows.slice(0, next + 1).reduce((_, row) => row);
  });
  protected readonly isBlank: Signal<boolean> = computed(() => !this.hasOwnHeader() && (this.isFolded()
    ? this.continued() && !this.hasOwnFiles() && !this.blocks().some(t => this.isOwnBlock(t))
    : this.isActive() && this.followsText() && !this.hasOwnContent()));
  private readonly worksBelow: Signal<boolean> = linkedSignal<LinePlace, boolean>({
    source: () => {
      const isCarried = this.isFolded() && this.carriesLine();
      return new LinePlace(this.message().id, isCarried, this.isActive(),
        this.activeRows().length > 0 && (isCarried || this.isFolded() && this.isActive()));
    },
    computation: (place, previous) => this.isFolded()
      && (place.isWorking || !Object.isUndefined(previous) && previous.value && place.continues(previous.source))
  });
  private readonly lineFollowers: Signal<readonly Message[]> = computed(() => this.partWork().slice(1));
  protected readonly liveCardMessage: Signal<Message> = computed(() =>
    this.isActive() && !this.isFolded() ? this.message()
      : this.formatter.liveOf(this.lineHead(), this.groupRows().filter(t => this.isOwnLive(t))) ?? this.lineFollowers().findLast(t => this.isOwnLive(t) && this.formatter.isActive(t))
        ?? this.message());
  private readonly isLiveOwn: Signal<boolean> = computed(() => this.liveCardMessage() === this.message());
  protected readonly isLiveAsking: Signal<boolean> = computed(() => this.isLiveOwn() && this.isAsking());
  protected readonly liveAskers: Signal<ReadonlySet<string | null> | null> = computed(() => this.isLiveOwn() ? this.askers() : null);
  protected readonly liveAsked: Signal<readonly PermissionPayload[]> = computed(() => this.isLiveOwn() ? this.asked() : []);
  private readonly runningMember: Signal<Message | null> = computed(() => {
    const running = this.liveCardMessage();
    return running === this.message() && !this.isActive() ? null : running;
  });
  protected readonly isGroupActive: Signal<boolean> = computed(() => !Object.isNull(this.runningMember()));
  protected readonly activityLabel: Signal<string> = computed(() =>
    this.labelOf(this.lineHead(), this.lineFollowers(), this.formatter.liveOf(this.lineHead(), this.lineFollowers())));
  protected readonly wakeReceived: Signal<WakeReceived | null> = computed(() =>
    FormatterService.wakeReceivedOf(this.message()) ?? this.formatter.providerWakeOf(this.message()));
  private readonly endsWithThought: Signal<boolean> = computed(() => this.stepEntries().at(-1)?.detail.kind === DetailKind.Reasoning);
  private readonly lastStepTitle: Signal<string | null> = computed(() => {
    const message = this.message();
    if (!Object.isNull(this.section()) || this.isActive() || this.tools.answersOf(message).length > 0 || this.formatter.endsWithSent(message, this.stepEntries()))
      return null;
    const title = this.formatter.latestStepOf(message, this.stepEntries(), this.rootPath(), false, this.rosterOf(message))?.title ?? null;
    return String.isNullOrWhitespace(title) ? null : title;
  });
  protected readonly outcome: Signal<string | null> = computed(() => !this.isInLine() && this.isFolded() && !this.endsWithThought()
    && this.unsentMessages().length === 0 ? this.lastStepTitle() : null);
  protected readonly resumeNote: Signal<string | null> = computed(() => this.message().details.find(t => this.formatter.isResumeNote(t))?.text ?? null);
  protected readonly sustainNotes: Signal<readonly { readonly sequence: number; readonly glyph: string; readonly text: string; readonly handover: SustainHandover | null }[]> =
    computed(() => this.message().details
      .filter(t => this.formatter.isSustainNote(t))
      .map(t => ({ sequence: t.sequence, glyph: FormatterService.stopsSustain(t) ? Resources.usageStoppedGlyph : Resources.usageHandedOffGlyph, text: t.text,
        handover: FormatterService.stopsSustain(t) ? null : FormatterService.handoverOf(t) })));
  protected readonly endNotes: Signal<readonly string[]> = computed(() =>
    this.message().details.filter(t => this.formatter.isHandOffNote(t)).slice(0, 1).map(t => t.text));
  protected readonly steers: Signal<readonly Message[]> = computed(() => this.section()?.steers ?? this.sections().at(-1)?.steers ?? []);
  protected readonly ownFlashStart: Signal<Date | null> = computed(() =>
    Object.isNull(this.flashedSteerId()) && (!this.revealsPlan() || this.ownsPlanFocus())
      && (Object.isNull(this.targetStep()) || !Object.isNull(this.revealedStep())) ? this.flashStart() : null);
  private readonly otherChatSender: Signal<MessageSender | null> = computed(() => {
    const message = this.message();
    const sender = message.sender;
    return Object.isNull(sender) || (!sender.outside && sender.chatId === message.chatId) ? null : sender;
  });
  protected readonly senderLine: Signal<string | null> = computed(() => {
    const sender = this.otherChatSender();
    if (Object.isNull(sender))
      return null;
    if (sender.outside)
      return Resources.outsideSenderLine;
    const chat = this.senderChat();
    if (Object.isNull(chat))
      return Resources.senderChatGone;
    const teammateId = sender.teammateId;
    const place = OrganizationPlace.of(chat, Object.isNull(teammateId) ? [] : [teammateId], this.organizations.organizations());
    return Object.isNull(place) ? Resources.formatSenderChat(chat.title) : Resources.formatOrganizationPlace(place);
  });
  protected readonly senderChat: Signal<Chat | null> = computed(() => {
    const sender = this.otherChatSender();
    return Object.isNull(sender) || sender.outside ? null : this.store.conversation(sender.chatId);
  });
  protected readonly isReadingRest: Signal<boolean> = computed(() => !this.isPerson() && !this.isActive() && this.message().hasEarlierDetails);
  protected readonly isRestUnread: Signal<boolean> = computed(() => this.isReadingRest() && this.store.hasUnreadRest(this.message().id));
  private readonly onlyLinkUrl: Signal<string | null> = computed(() => {
    const text = this.tools.textOf(this.message()).trim();
    if (Resources.webAddressPattern.test(text))
      return text;
    const link = Resources.onlyMarkdownLinkPattern.exec(text);
    return Object.isNull(link) ? null : String(link[2]);
  });
  protected readonly bodyReferences: Signal<ILinkReferenceSource | null> = computed(() => {
    const references = this.references();
    const card = this.linkCard();
    const url = this.onlyLinkUrl();
    return Object.isNull(references) || Object.isNull(card) || Object.isNull(url) ? references : new ShownCardReferences(references, url, card.reference);
  });
  private readonly onlyLinkRead: Signal<Signal<LinkReference | null> | null> = computed(() => {
    const text = this.tools.textOf(this.message()).trim();
    const references = this.references();
    if (Object.isNull(references))
      return null;
    if (Resources.webAddressPattern.test(text))
      return references.find(text, text);
    const link = Resources.onlyMarkdownLinkPattern.exec(text);
    const files = this.fileReferences();
    return Object.isNull(link) || Object.isNull(files) ? null : files.find(String(link[2]), String(link[1]));
  });
  protected readonly noteLines: Signal<readonly Message[]> = computed(() => this.noteRows()?.linesAfter(this.message()) ?? [],
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  protected readonly waitingOf: (note: Message) => WaitingNote | null = (note: Message): WaitingNote | null => WaitingNote.of(note);
  protected readonly noteOf: (note: Message) => MessageDetail | null = (note: Message): MessageDetail | null => NoteRows.noteOf(note);
  protected readonly blocks: Signal<readonly MessageBlock[]> = computed(() => {
    const blocks = this.worksBelow() ? this.contentBlocks() : [...this.contentBlocks(), ...this.noteBlocks()];
    const hasContent = blocks.some(t => t.kind !== MessageBlockKind.Text || !String.isNullOrWhitespace(t.text));
    return hasContent || this.status() === Status.Streaming ? blocks : [new MessageSlot(Resources.nothingSlot)];
  });
  protected readonly showsNameOnly: Signal<boolean> = computed(() => this.blocks().some(t => t instanceof MessageSlot && t.id === Resources.nothingSlot));
  private readonly hasOwnContent: Signal<boolean> = computed(() =>
    this.segments().length > 0
    || [...this.startBlocks(), ...this.contentParts(), ...this.endBlocks()].some(t => this.isOwnBlock(t)) || this.noteLines().length > 0);
  private readonly noteBlocks: Signal<readonly MessageBlock[]> = computed(() => this.noteLines().map(t => new MessageSlot(Resources.formatNoteSlot(t.id))));
  private readonly contentBlocks: Signal<readonly MessageBlock[]> = computed(() => {
    if (this.isPerson())
      return [...this.ownBlocks(), ...this.linkCardBlocks()];
    const blocks = this.replyBlocks();
    return this.isReadingRest() ? [new MessageSlot(Resources.readingRestSlot), ...blocks] : blocks;
  });
  private readonly lineOpens: Signal<ReadonlyMap<string, boolean>> = computed(() => {
    const choices = this.state().sentChoices();
    return new Map([...this.activitySegments().map((t): [string, boolean] => [this.runSlotOf(t.key), this.isRunOpen(t.key)]),
      ...this.sentMessages().map((t): [string, boolean] => [Resources.formatSentSlot(t.sequence), choices.get(t.sequence) ?? ChatDetails.otherChatsOpen()])]);
  });
  protected readonly attachedSlots: Signal<ReadonlySet<string>> = computed(() => {
    const lines = this.lineOpens();
    const runs = new Set(this.activitySegments().map(t => this.runSlotOf(t.key)));
    const attached = new Set<string>();
    let previous: boolean | undefined;
    let previousRun = false;
    for (const block of this.blocks()) {
      const id = block instanceof MessageSlot ? block.id : null;
      const open = Object.isNull(id) ? undefined : lines.get(id);
      const isRun = !Object.isNull(id) && runs.has(id);
      if (!Object.isNull(id) && !Object.isUndefined(open) && isRun === previousRun && (previous === false || previous === true && !isRun))
        attached.add(id);
      previous = open;
      previousRun = isRun;
    }
    return attached;
  });
  protected readonly endsFolded: Signal<boolean> = computed(() => {
    const last = this.contentBlocks().at(-1);
    if (!(last instanceof MessageSlot))
      return false;
    const sent = this.sentMessages().some(t => Resources.formatSentSlot(t.sequence) === last.id);
    return sent && !this.isGroupActive() && this.lineOpens().get(last.id) === false;
  });
  protected readonly hasFooter: Signal<boolean> = computed(() => this.holdsFooter() && (!this.endsFolded() || this.noteLines().length > 0)
    && (this.holdsTools() || this.showsFooterWork() || !this.stopsOnWorkLine() && (this.canStop() || this.waiting().length > 0)));
  protected readonly endsWithoutFooter: Signal<boolean> = computed(() => !this.isPerson() && this.holdsFooter() && this.endsFolded() && this.noteLines().length === 0);
  protected readonly holdsToolsOnly: Signal<boolean> = computed(() => this.isSharing() && this.holdsTools() && !this.hasFooter());
  protected readonly endsPart: Signal<boolean> = computed(() => !this.isPerson() && this.holdsFooter() && !this.endsFolded() && !this.hasFooter());
  protected readonly rowEnd: Signal<string | null> = computed(() =>
    Object.isNull(this.replyRow()) && !this.hasFooter() && this.endsFolded() && this.noteLines().length === 0 ? Resources.foldedRowEnd : null);
  protected readonly areSlotsShown: WritableSignal<boolean> = signal(true);
  protected readonly copyText: Signal<string | null> = computed(() => this.isOwnWords() || !this.namesPart() ? null : this.tools.copyText());
  protected readonly copySource: Signal<(() => Promise<string | null>) | null> = computed(() => this.namesPart() ? this.tools.copySource() : null);
  protected readonly copyable: Signal<boolean> = computed(() => this.isOwnWords() || this.namesPart() && this.tools.isCopyable());

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stepReveal.dispose();
      this.stopSlots();
      this.clipped.release(this);
      this.groupActivity?.forget(this.rowKey());
    });
    effect(() => {
      const message = this.message();
      untracked(() => this.clipped.loadShown(this, message, Object.isNull(message.files)));
    });
    effect(() => {
      const others = this.otherReplies();
      untracked(() => this.clipped.holdChanges(this, others));
    });
    effect(() => {
      this.cardFiles();
      this.openFiles();
      untracked(() => this.loadNewChanges());
    });
    effect(() => {
      const parts = this.openParts();
      const expansion = this.filesExpansion();
      if (this.holdsFiles())
        untracked(() => expansion.fileParts.set(parts));
    });
    effect(() => {
      if (this.hasOutsideImage())
        untracked(() => void this.store.learnDataFolder());
    });
    effect(onCleanup => {
      if (this.lastVisible(false).id !== this.message().id || Object.isNull(this.tools.readableBefore()))
        return;
      const left = new AbortController();
      onCleanup(() => left.abort());
      untracked(() => void this.tools.readEarlierAsync(left.signal));
    });
    effect(onCleanup => {
      if (!this.namesPart() || Object.isNull(this.tools.readableAfter()))
        return;
      const left = new AbortController();
      onCleanup(() => left.abort());
      untracked(() => void this.tools.readLaterAsync(left.signal));
    });
    effect(() => {
      const id = this.rowKey();
      const isBlank = this.isBlank();
      untracked(() => this.groupActivity?.markBlank(id, isBlank));
    });
    effect(onCleanup => {
      const id = this.rowKey();
      if (!this.hasStepDot())
        return;
      untracked(() => this.groupActivity?.markStepDot(id, true));
      onCleanup(() => this.groupActivity?.markStepDot(id, false));
    });
    effect(onCleanup => {
      if (!Object.isNull(this.replyRow()))
        return;
      const id = this.controlKey();
      const chatId = this.message().chatId;
      const state = this.state();
      state.hasChanges;
      const remember = (): void => untracked(() => this.store.rememberMessageControls(id, state, chatId));
      remember();
      onCleanup(() => {
        if (untracked(() => state.hasChanges))
          remember();
      });
    });
    effect(onCleanup => {
      const groupActivity = this.groupActivity;
      const open = this.keptStats();
      const trigger = this.statsTrigger();
      if (Object.isNull(groupActivity) || Object.isNull(open) || Object.isUndefined(trigger))
        return;
      if (open.trigger !== trigger) {
        const render = untracked(() => afterNextRender(() => trigger.toggle(), { injector: this.injector }));
        onCleanup(() => render.destroy());
      }
      else if (!trigger.isOpen())
        untracked(() => groupActivity.openStats.set(null));
    });
    effect(() => {
      this.namesPart();
      this.copyable();
      this.statsLabel();
      this.shownStats();
      const held = FooterFocus.heldIn(untracked(this.message).id, this.host);
      if (!Object.isNull(held))
        this.groupActivity?.lostFocus.set(held);
    });
    effect(onCleanup => {
      const groupActivity = this.groupActivity;
      const lost = groupActivity?.lostFocus() ?? null;
      if (Object.isNull(groupActivity) || Object.isNull(lost) || !this.namesPart() || !this.sharers().some(t => t.id === lost.messageId))
        return;
      const render = untracked(() => afterNextRender(() => {
        groupActivity.lostFocus.set(null);
        lost.restoreIn(this.host);
      }, { injector: this.injector }));
      onCleanup(() => render.destroy());
    });
    effect(() => {
      const step = this.revealedStep();
      const state = this.state();
      if (Object.isNull(step) || Object.isNull(this.flashStart()))
        return;
      if (step === this.returned()?.sequence) {
        state.sentChoices.update(t => new Map(t).set(step, true));
        return;
      }
      const runs = this.segments().filter(t => t.key <= step).slice(-1).filter(t => t.kind === SegmentKind.Activity).map(t => t.key);
      const isFolded = this.fold().isLastTextOnly && (runs.length > 0 || this.fold().foldedKeys.has(step));
      const opening = runs.filter(t => this.opensRun(t));
      const isWhole = this.stepEntries().some(t => t.detail.sequence === step && t.detail.kind === DetailKind.Reasoning
        && this.rowBody().isWholeThought(t.detail.text, this.formatter.title(t.detail)));
      const opensStep = !isWhole || opening.some(t => !Object.isNull(this.singleStepIn(t))) || this.isLiveWhole() && this.isLiveTitleCut();
      untracked(() => {
        if (isFolded)
          this.chooseActivity(true);
        opening.forEach(t => state.chooseRun(t, RunChoice.Opened));
        if (!opensStep)
          return;
        if (this.liveOwnStep()?.detail.sequence === step)
          state.liveStep.set(step);
        state.chooseStep(step, true);
      });
    });
    effect(onCleanup => {
      const step = this.revealedStep();
      if (Object.isNull(step) || Object.isNull(this.flashStart()))
        return;
      const render = untracked(() => afterNextRender(() => this.host.querySelectorAll(Resources.formatRunNoteSelector(step))
        .forEach(t => this.rowReveal?.revealPart(this.message().sequence, t)), { injector: this.injector }));
      onCleanup(() => render.destroy());
    });
    effect(onCleanup => {
      if (this.wholeRuns().length === 0 && this.openTitles().length === 0 && !this.isLiveWhole() && !this.isLiveStepOpen())
        return;
      const sizes = new ResizeObserver(() => this.resizes.update(t => t + 1));
      sizes.observe(this.host);
      onCleanup(() => sizes.disconnect());
    });
    afterRenderEffect(() => {
      this.resizes();
      this.stepFrame();
      this.singleSteps();
      const runs = this.areSlotsShown() && !this.isFolded() ? this.wholeRuns() : [];
      const titles = this.areSlotsShown() && !this.isFolded() ? this.openTitles() : [];
      const isLiveShown = (this.isLiveWhole() || this.isLiveStepOpen()) && this.areSlotsShown();
      const open = new Set(runs.filter(t => this.isShownOpen(t)));
      untracked(() => {
        this.cutRuns.set(runs.length === 0 ? new Set() : new Set([...open, ...this.cutRunsIn(runs)]));
        this.cutTitles.set(titles.length === 0 ? new Set() : new Set(this.cutRunsIn(titles)));
        this.isLiveTitleCut.set(isLiveShown && [...this.host.querySelectorAll(Resources.liveStepTitleSelector)].some(t => t.scrollWidth > t.clientWidth));
      });
    });
    effect(() => {
      if (this.isFolded() || !ChatDetails.openFailedSteps())
        return;
      const failed = [...this.singleSteps()].filter(([, single]) => single.isFailed && single.opens).map(([key]) => key);
      untracked(() => failed.filter(t => !this.state().runs().has(t)).forEach(t => this.state().chooseRun(t, RunChoice.OpenedItself)));
    });
    effect(() => {
      const state = this.state();
      const step = state.liveStep();
      const isOnLine = this.liveOwnStep()?.detail.sequence === step;
      if (Object.isNull(step) || this.isFolded() || isOnLine && !this.isLiveStepListed())
        return;
      const runs = this.activitySegments().filter(t => t.entries.some(u => u.detail.sequence === step)).map(t => t.key);
      untracked(() => {
        if (!isOnLine)
          state.liveStep.set(null);
        if (state.expansion.activity().has(step))
          runs.forEach(t => state.chooseRun(t, RunChoice.Opened));
      });
    });
    effect(() => {
      const shown = this.approvalGroups().flatMap(t => t.ids);
      const pending = new Set(this.store.pendingApprovalsOf(this.message().id).map(t => t.id));
      untracked(() => this.keepApprovalFocus(shown.filter(t => pending.has(t)), shown));
    });
    effect(() => {
      const step = this.latestStep();
      const shown = this.isFolded() ? [] : this.activitySegments().filter(t => this.isRunOpen(t.key)).flatMap(t => this.stepsIn(t));
      shown.forEach(t => this.shownSteps.add(String(t.detail.sequence)));
      const titles = new Map<string, string>();
      if (!Object.isNull(step))
        titles.set(String(step.sequence), step.title);
      this.stepReveal.follow(titles, this.shownSteps, this.isActive(), !this.motion.reduced());
      titles.forEach((_, key) => this.shownSteps.add(key));
      this.stepFrame.update(t => t + 1);
    });
    effect(() => this.letGoOfEarlierReplies());
    effect(() => {
      this.hasStepLine();
      this.isGroupActive();
      untracked(() => this.holdReaderBelowStepLine());
    });
    effect(onCleanup => {
      const row = this.replyRow();
      if (Object.isNull(row) || Object.isNull(this.flashStart()))
        return;
      const render = untracked(() => afterNextRender(() => this.rowReveal?.revealPart(row, this.host), { injector: this.injector }));
      onCleanup(() => render.destroy());
    });
    effect(onCleanup => {
      if (!this.awaitsFlash())
        return;
      const render = untracked(() => afterNextRender(() => this.flashReady.emit(), { injector: this.injector }));
      onCleanup(() => render.destroy());
    });
    effect(onCleanup => {
      if (!this.isWorkActive() && Object.isNull(this.nameWorking()) || !this.isShown())
        return;
      this.now.set(this.clock.now());
      onCleanup(this.clock.every(Resources.clockIntervalMilliseconds, () => this.now.set(this.clock.now())));
    });
  }

  public ngOnInit(): void {
    if (this.store.takeArrived(this.message().id)) {
      this.areSlotsShown.set(false);
      this.stopSlots = this.pacer.afterPaint(() => this.areSlotsShown.set(true));
    }
    this.initialKeys = new Set(this.segments().map(t => t.key));
    if (!this.areStepsEntering())
      this.stepEntries().forEach(t => this.shownSteps.add(String(t.detail.sequence)));
  }

  private rosterOf(message: Message): StepRoster {
    return this.formatter.rosterOf(message, this.store.teammates());
  }

  protected stepTitleOf(step: ActivityStep): string {
    this.stepFrame();
    return this.stepReveal.shownOf(String(step.sequence), step.title);
  }

  protected areStepsEntering(): boolean {
    return !this.activitySegments().some(t => this.initialKeys.has(t.key));
  }

  protected areStepsGrowing(): boolean {
    return this.isActive() && this.segments().at(-1)?.kind === SegmentKind.Activity;
  }

  protected unsentTextOf(unsent: SentMessage): string {
    return Resources.formatUnsentMessage(unsent.unsentTo(this.store.teammates(), this.message().teammateId));
  }

  protected errorSlotOf(segment: ReplySegment): string {
    return Resources.formatErrorSlot(segment.key);
  }

  protected imageSlotOf(key: number): string {
    return Resources.formatImageSlot(key);
  }

  protected clippedNoteOf(detail: MessageDetail): ClippedNote | undefined {
    return this.clippedNotes().find(t => t.sequence === detail.sequence);
  }

  protected clippedSlotOf(sequence: number): string {
    return Resources.formatClippedSlot(sequence);
  }

  protected clippedStateOf(sequences: readonly number[]): ToolCallOutputState {
    return this.clipped.stateOf(this.message().id, sequences);
  }

  protected retryRest(): void {
    this.store.retryRest(this.message());
  }

  protected retryClipped(sequences: readonly number[]): void {
    void this.clipped.loadAsync(this.message(), sequences);
  }

  protected retryChanges(): void {
    for (const files of this.cardFiles())
      void this.clipped.loadAsync(files.reply, this.changesLeftOf(files));
    for (const reply of this.cutReplies().filter(t => this.store.hasUnreadRest(t.id)))
      this.store.retryRest(reply);
  }

  protected planSlotOf(key: number): string {
    return Resources.formatPlanSlot(key);
  }

  protected approvalsSlotOf(key: number): string {
    return Resources.formatApprovalsSlot(key);
  }

  protected keepStats(trigger: PopoverTriggerDirective, stats: ReplyStats): void {
    const id = this.message().id;
    const earlier = this.groupActivity?.openStats()?.trigger;
    this.groupActivity?.openStats.set(new OpenStats(id, this.keptStats()?.openedId ?? id, trigger, stats));
    if (earlier !== trigger)
      earlier?.close();
  }

  protected approachApproval(approvalId: string): void {
    this.focusingApprovalId = approvalId;
  }

  protected followApproval(): void {
    this.focusedApprovalId = this.focusingApprovalId;
    this.focusingApprovalId = null;
  }

  protected markdownImageOf(source: string): ViewedImage | null {
    const sources = this.markdownImageSources();
    const rootPath = this.rootPath();
    const path = sources.length === 0 || Object.isNull(rootPath) ? null : new WrittenImageReader().markdownImagePathIn(source, rootPath, this.otherFolders());
    return sources.find(t => Object.isNull(path) ? t.source === source.trim() : t.image.path === path)?.image ?? null;
  }

  protected outsideImageOf(source: string): string | null {
    const isKnown = !Object.isNull(this.store.scratchFolderOf(this.message().chatId));
    const path = isKnown && this.hasOutsideImage() ? this.outsidePathOf(source) : null;
    return Object.isNull(path) ? null : ViewedImage.nameOf(path);
  }

  protected isWebAddress(source: string): boolean {
    return Resources.webAddressPattern.test(source.trim());
  }

  protected openImageLink(event: MouseEvent, source: string): void {
    if (event.type === Resources.auxclickEventName && event.button !== Resources.middleButton)
      return;
    event.preventDefault();
    this.openLink(new LinkOpenEvent(source.trim(), event));
  }

  protected togglePlan(): void {
    const open = !this.isPlanOpen();
    this.state().expansion.plan.set(open);
    if (!open)
      return;
    this.store.focusPlan(this.message());
  }

  protected async approvePlan(): Promise<void> {
    this.approvingPlan.set(true);
    try {
      await this.store.approvePlan(this.message());
    }
    finally {
      this.approvingPlan.set(false);
    }
  }

  protected async moveCommand(sequence: number, message: Message = this.callSource()): Promise<void> {
    if (this.pendingMoves().has(message.id, sequence))
      return;
    this.pendingMoves.update(t => t.with(message.id, sequence));
    try {
      await this.store.moveCommand(message, sequence);
    }
    finally {
      this.pendingMoves.update(t => t.without(message.id, sequence));
    }
  }

  protected toggleLiveStep(sequence: number): void {
    const run = this.runStoodFor();
    if (!Object.isNull(run)) {
      this.state().chooseRun(run, RunChoice.Opened);
      this.state().chooseStep(sequence, true);
      return;
    }
    const isOpen = !this.isLiveStepOpen();
    const controls = this.liveControls();
    controls.liveStep.set(isOpen ? sequence : null);
    controls.chooseStep(sequence, isOpen);
    if (!isOpen && this.formatter.segments(this.liveCardMessage()).some(t => t.entries.length === 1 && t.key === sequence))
      controls.chooseRun(sequence, RunChoice.Closed);
    if (!this.isLiveOwn())
      this.store.rememberMessageControls(this.keyOf(this.liveCardMessage()), controls, this.liveCardMessage().chatId);
  }

  protected isHandoverOpen(sequence: number): boolean {
    return this.state().expansion.handovers().has(sequence);
  }

  protected toggleHandover(sequence: number): void {
    this.state().expansion.handovers.update(t => t.has(sequence) ? new Set([...t].filter(s => s !== sequence)) : new Set([...t, sequence]));
  }

  private labelOf(message: Message, followers: readonly Message[], live: Message | null): string {
    const id = Object.isNull(live) ? message.id : live.id;
    const activity = this.isStopAsked() ? ReplyActivity.Stopping : this.store.savingCheckpointReplies().has(id) ? ReplyActivity.SavingCheckpoint
      : this.store.compactingReplies().has(id) ? ReplyActivity.Compacting : this.store.thinkingReplies().has(id) ? ReplyActivity.Thinking : null;
    return this.formatter.activityLabel(message, this.now(), activity, followers, this.store.retryingReplies().get(id) ?? null);
  }

  protected toggleActivity(): void {
    this.chooseActivity(!this.isActivityOpen());
  }

  protected isRunOpen(key: number): boolean {
    return this.opensRun(key) && this.isShownOpen(key);
  }

  protected opensRun(key: number): boolean {
    const single = this.singleStepIn(key);
    return Object.isNull(single) || single.opens || this.cutRuns().has(key) || single.opensWhenCut && this.isShownOpen(key);
  }

  protected toggleRun(key: number): void {
    const isOpen = !this.isRunOpen(key);
    const single = this.singleStepIn(key);
    this.state().chooseRun(key, isOpen ? RunChoice.Opened : RunChoice.Closed);
    if (!Object.isNull(single))
      this.state().chooseStep(single.sequence, isOpen);
  }

  protected singleStepIn(key: number): SingleStep | null {
    return this.singleSteps().get(key) ?? null;
  }

  protected headlineOf(key: number): string | null {
    return this.cutTitles().has(key) ? null : this.singleStepIn(key)?.title ?? null;
  }

  protected isLiveRun(key: number): boolean {
    return this.segments().at(-1)?.key === key;
  }

  protected runSlotOf(key: number): string {
    return Resources.formatRunSlot(key);
  }

  protected stepsIn(segment: ReplySegment): readonly ActivityEntry[] {
    return this.isLiveRun(segment.key) && !this.isLiveRunOpen() ? this.entriesAboveLiveLine(segment) : segment.entries;
  }

  protected runSummaryOf(segment: ReplySegment): string {
    const entries = this.stepsIn(segment);
    return this.singleStepIn(segment.key)?.textOf(this.isRunOpen(segment.key))
      ?? this.formatter.activitySummary(entries, null, this.formatter.sentOf(this.message(), entries), this.store.teammates());
  }

  private singleStepsOf(segment: ReplySegment): readonly SingleStep[] {
    const [entry, ...others] = this.stepsIn(segment);
    if (Object.isUndefined(entry) || others.length > 0)
      return [];
    const { sequence, text, kind, isUnreadable } = entry.detail;
    if (isUnreadable)
      return [new SingleStep(sequence, text, String.empty, ToolCallStatus.Succeeded, String.empty, false, false, true)];
    const message = this.message();
    const [sent] = this.formatter.sentOf(message, [entry]);
    if (!Object.isUndefined(sent))
      return [new SingleStep(sequence, Resources.formatSentNames(sent.recipientsIn(this.store.teammates())), WorkLines.firstWords(sent.text), ToolCallStatus.Succeeded,
        String.empty, !this.rowBody().isWholeMessage(sent.text), true, false)];
    const isGrowing = this.areStepsGrowing() && this.isLiveRun(segment.key);
    const roster = this.rosterOf(message);
    const calls = this.formatter.callsOf(this.callSource(), [entry], this.rootPath(), isGrowing, this.isAsking(), this.askers(), this.catalog(), this.asked(), null, roster);
    return this.formatter.callsOf(this.callSource(), [entry], this.rootPath(), isGrowing, false, null, undefined, [], null, roster).flatMap(({ title }) => calls
      .map(t => new SingleStep(sequence, Object.isNull(t.note) ? title : `${title}${Resources.workSeparator}${t.note}`, String.empty, t.status, Resources.formatStepEnding(t.status, t.error),
        kind === DetailKind.Reasoning ? !this.rowBody().isWholeThought(text, title) : FormatterService.hasBody(t), kind === DetailKind.Reasoning,
        this.formatter.isWrittenNote(entry.detail))));
  }

  private entriesAboveLiveLine(segment: ReplySegment): readonly ActivityEntry[] {
    const live = this.liveOwnStep();
    const isOnLine = !Object.isNull(live) && (this.formatter.isStepRunning(this.message(), live)
      || this.carriesLine() && !this.formatter.stepOf(live, this.rootPath()).isFailed);
    return isOnLine && segment.entries.includes(live) ? [] : segment.entries;
  }

  private isShownOpen(key: number): boolean {
    const state = this.state();
    const single = this.singleStepIn(key);
    return state.isRunOpen(key, ChatDetails.openFailedSteps()) && (Object.isNull(single) || !state.expansion.activityClosed().has(single.sequence));
  }

  private cutRunsIn(runs: readonly number[]): readonly number[] {
    return [...this.host.querySelectorAll<HTMLElement>(Resources.singleRunSelector)]
      .filter(t => RowWords.areCut(t, Resources.runRoomSelector, Resources.runArrowSelector)).map(t => Number(t.dataset["run"])).filter(t => runs.includes(t));
  }

  private outsidePathOf(source: string): string | null {
    const rootPath = this.rootPath();
    return Object.isNull(rootPath) ? null : new WrittenImageReader().outsideMarkdownImagePathOf(source, rootPath, this.otherFolders());
  }

  protected runShell(run: ShellRun, site: string = this.bodySite(), message: Message = this.message()): void {
    this.terminals?.run(message.chatId, run, { messageId: message.id, site, block: run.block });
  }

  protected runStepShell(at: IShellRunAt, message: Message = this.message()): void {
    this.runShell(at.run, at.site, message);
  }

  protected openCardLink(opened: LinkOpenEvent): void {
    if (this.linkCard()?.reference.kind === Resources.fileReferenceKind)
      this.openFile(opened.url);
    else
      this.openLink(opened);
  }

  protected openFileMenu(asked: LinkMenuEvent): void {
    const rootPath = this.rootPath();
    const target = asked.event.target;
    if (!asked.isReference || Object.isNull(rootPath) || !(target instanceof HTMLElement))
      return;
    const path = ChatFileReferences.pathOf(asked.url, rootPath);
    if (Object.isNull(path))
      return;
    this.fileMenuTarget.set(new FileMenuTarget(asked.url, path));
    this.fileMenu().openAtPointer(asked.event, target);
  }

  protected openMenuFile(target: FileMenuTarget): void {
    this.openFile(target.path);
  }

  protected showMenuFile(target: FileMenuTarget): void {
    this.links.showInFolder(target.path, this.message());
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.rootPath());
  }

  protected showChatPage(): void {
    this.links.showChatPage(this.message().chatId);
  }

  protected attachedFiles(): readonly MessageAttachment[] {
    return this.message().attachments.filter(t => !t.isImage);
  }

  protected isNamedAbove(image: ViewedImage): boolean {
    const above = this.formatter.answers(this.message()).at(-1)?.text.trimEnd().split(Resources.paragraphSeparator).at(-1) ?? String.empty;
    const reader = new WrittenImageReader();
    return this.writtenImages().length === 1 && Resources.fileTargetsIn(above).some(t => reader.isSameFile(t, image.path, this.rootPath()));
  }

  protected openAttachment(path: string): void {
    const name = this.message().attachments.find(t => t.path === path)?.name;
    void this.context.openFileAsync(path).catch(() => this.showInFolderAsync(path, name, true));
  }

  protected openFile(target: string): void {
    this.links.openFile(target, this.message(), this.rootPath(), [...this.markdownImages(), ...this.writtenImages()]);
  }

  protected markFolders(targets: readonly string[]): void {
    this.filePaths = targets;
    const rootPath = this.rootPath();
    const reader = new WrittenImageReader();
    const located = Object.isNull(rootPath) ? [] : targets.flatMap(t => {
      const path = reader.linkedPathOf(t, rootPath);
      return Object.isNull(path) ? [] : [{ target: t, path }];
    });
    void this.store.linkedFoldersAsync(this.message().chatId, located.map(t => t.path)).then(folders => {
      if (this.filePaths === targets)
        this.folderLinks.set(new Set(located.filter(t => folders.has(t.path)).map(t => t.target)));
    });
  }

  protected openSenderChat(chat: Chat): void {
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected keepSenderChat(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat, false);
  }

  protected cancel(): void {
    for (const reply of this.stoppable())
      void this.store.cancel(reply.id);
  }

  protected removeFromQueue(): void {
    void this.store.cancel(this.message().id);
  }

  protected newSessionOf(segment: ReplySegment): MessageDetail | null {
    const offered = !Object.isNull(segment.detail) && this.formatter.offersNewSession(segment.detail) && !this.store.isSessionSuperseded(this.message());
    return offered ? segment.detail : null;
  }

  protected offersSignIn(segment: ReplySegment): boolean {
    const provider = this.store.providers().find(t => t.id === this.message().provenance?.providerId);
    return this.store.loaded() && !Object.isNull(segment.detail) && this.formatter.offersSignIn(segment.detail) && provider?.authStatus !== AuthStatus.LoggedIn;
  }

  protected showProviders(): void {
    this.store.openProviders();
  }

  protected startNewSession(detail: MessageDetail): void {
    const message = this.message();
    void this.store.resetSession(message.chatId, message.teammateId, this.formatter.failedSessionOf(detail));
  }

  protected errorTextOf(detail: MessageDetail): string {
    return this.times.writtenText(detail.text, detail.payload, detail.createdAt);
  }

  protected usedUpNote(segment: ReplySegment): string | null {
    const provenance = this.message().provenance;
    const until = this.formatter.usedUpUntilOf(segment.detail);
    if (Object.isUndefined(until) || Object.isNull(provenance))
      return null;
    const provider = this.formatter.providerLine(provenance.requested.kind, this.store.providers().find(t => t.id === provenance.providerId), this.store.kinds());
    return Resources.formatUsedUpTurn(provider, this.usage.usedUpState(until));
  }

  protected rewind(): void {
    const dialog = this.dialogs.open(RewindDialogComponent, ".nol-teamrun-confirm");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("message", this.message());
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  private chooseActivity(isOpen: boolean): void {
    const section = this.section();
    const owner = this.sectionFolds();
    const folds = this.nameFolds();
    if (!Object.isNull(section) && !Object.isNull(owner))
      owner.chooseSections([section.key], isOpen);
    else if (Object.isNull(folds))
      this.state().activityChoice.set(isOpen);
    else
      folds.setOpen(this.message(), isOpen);
  }

  private movesCommandsOf(message: Message): boolean {
    const kind = this.store.kinds().find(t => t.id === message.provenance?.requested.kind);
    return kind?.abilities?.cellOf(ProviderAbility.MoveCommand).answer === AbilityAnswer.Works;
  }

  private async showInFolderAsync(path: string, name: string = ReplyLinksService.nameOf(path), isAttachment: boolean = false): Promise<void> {
    const conversationId = this.message().chatId;
    try {
      await this.context.showInFolderAsync(path);
    }
    catch {
      const gone = isAttachment && !await this.store.hasAttachment(conversationId, path).catch(() => true);
      if (this.store.isDeleted(conversationId))
        return;
      if (gone)
        this.store.reportNotice(ChatAction.OpenAttachment, path, Resources.formatAttachmentGone(name), conversationId);
      else
        this.store.reportFailure(ChatAction.ShowInFolder, path, Resources.formatShowInFolderFailed(name), conversationId);
    }
  }

  private holdReaderBelowStepLine(): void {
    const view = this.host.closest(Resources.listViewportSelector);
    const line = this.host.querySelector(Resources.stepLineSelector) ?? this.host.querySelector(Resources.workingLineSelector);
    if (Object.isNull(view) || Object.isNull(line))
      return;
    const { top } = view.getBoundingClientRect();
    const part = line.getBoundingClientRect().bottom > top ? this.partAtTop(top) : [...this.host.querySelectorAll(Resources.anyElementSelector)].find(t => {
      const box = t.getBoundingClientRect();
      return box.height > 0 && box.bottom > top && (line.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    if (!Object.isUndefined(part))
      this.rowReveal?.holdPart(this.message().sequence, part);
  }

  private partAtTop(top: number): Element | undefined {
    if (this.host.getBoundingClientRect().top >= top)
      return undefined;
    return [...this.host.querySelectorAll(Resources.anyElementSelector)].findLast(t => {
      const box = t.getBoundingClientRect();
      return box.height > 0 && box.top <= top && box.bottom > top;
    });
  }

  private replyBlocks(): readonly MessageBlock[] {
    const parts = this.contentParts().filter(t => !this.isLeftOut() || HistoryMessageComponent.isFilesCard(t));
    const isHeldBesideText = this.runningMember() === this.message() && this.isLineYielded() && parts.some(t => t.kind === MessageBlockKind.Text);
    const live = this.hasLiveLine() && this.carriesLine() && !isHeldBesideText ? [new MessageSlot(Resources.liveStepSlot)] : [];
    const activity = this.hasWorkLine() && !this.isWorkInFooter() ? [new MessageSlot(Resources.activitySlot)] : [];
    const working = [...activity, ...live];
    const line = this.isFolded() && !this.worksBelow() ? working : [];
    const after = this.isFolded() ? [] : working;
    const below = this.worksBelow() ? [...this.noteBlocks(), ...working] : [];
    const end = this.section()?.end;
    const boundary = Object.isNullOrUndefined(end) ? [] : [new MessageSlot(Resources.formatSteerSlot(end.id))];
    return [...this.startBlocks(), ...line, ...parts, ...after, ...this.endBlocks(), ...below, ...boundary];
  }

  private startBlocks(): readonly MessageBlock[] {
    const received = this.wakeReceived();
    const isInLine = this.isInLine() && (received?.tasks.length ?? 0) > 0;
    const isWakeHidden = Object.isNull(received) || received.isChatReply() || this.isEmptyReply() || isInLine || this.isFolded();
    const wake = isWakeHidden ? [] : [new MessageSlot(Resources.wakeReceivedSlot)];
    const resume = Object.isNull(this.resumeNote()) ? [] : [new MessageSlot(Resources.resumeNoteSlot)];
    const sustain = this.sustainNotes().length === 0 ? [] : [new MessageSlot(Resources.sustainNoteSlot)];
    return [...wake, ...resume, ...sustain];
  }

  private endBlocks(): readonly MessageBlock[] {
    const returned = this.returned();
    return Object.isNull(returned) || this.isListedInLine() ? [] : [new MessageSlot(Resources.formatSentSlot(returned.sequence))];
  }

  private isOwnBlock(block: MessageBlock): boolean {
    return this.hasOwnFiles() || !(block instanceof MessageSlot)
      || !HistoryMessageComponent.isFilesCard(block) && block.id !== Resources.nothingSlot;
  }

  private static isFilesCard(block: MessageBlock): boolean {
    return block instanceof MessageSlot && (block.id === Resources.filesSlot || block.id === Resources.clippedFilesSlot);
  }

  private contentParts(): readonly MessageBlock[] {
    const blocks: MessageBlock[] = [];
    const written = this.textsBeforeOpening();
    const latest = this.timedSegments().at(-1)?.key ?? -1;
    const unplaced = new Set(this.approvalGroups().map(t => t.key));
    const approvalsAfter = (key: number): readonly MessageBlock[] => key !== latest && unplaced.delete(key) ? [new MessageSlot(this.approvalsSlotOf(key))] : [];
    blocks.push(...this.attachmentBlocks(), ...approvalsAfter(-1));
    for (const segment of this.segments())
      blocks.push(...this.steersBefore(segment.key), ...this.segmentBlocks(segment, written), ...approvalsAfter(segment.key));
    blocks.push(...this.steersBefore(null), ...this.linkCardBlocks());
    if (this.pageCards().length > 0)
      blocks.push(new MessageSlot(Resources.pagesSlot));
    if (this.edits().length > 0)
      blocks.push(new MessageSlot(Resources.filesSlot));
    if (this.cutReplies().length > 0 || this.cardFiles().some(t => this.changesLeftOf(t).length > 0))
      blocks.push(new MessageSlot(Resources.clippedFilesSlot));
    if (this.writtenImages().length > 0)
      blocks.push(new MessageSlot(Resources.writtenImagesSlot));
    if (unplaced.has(latest))
      blocks.push(new MessageSlot(this.approvalsSlotOf(latest)));
    if (!Object.isNull(this.outcome()))
      blocks.push(new MessageSlot(Resources.outcomeSlot));
    return blocks;
  }

  private linkedText(key: number, text: string): string {
    const ids = (this.chatIds.get(key) ?? ChatIds.none).extendedTo(text);
    this.chatIds.set(key, ids);
    return ChatLinks.linked(ids, t => this.store.conversation(t)?.title ?? null, this.status() !== Status.Streaming);
  }

  private keepApprovalFocus(open: readonly string[], shown: readonly string[]): void {
    const before = this.shownApprovals;
    const focusedId = this.focusedApprovalId;
    this.shownApprovals = shown;
    if (Object.isNull(focusedId) || open.includes(focusedId))
      return;
    this.focusedApprovalId = null;
    if (!this.host.contains(this.host.ownerDocument.activeElement))
      return;
    const index = before.indexOf(focusedId);
    const nextId = [...before.slice(index + 1), ...before.slice(0, index).reverse()].find(t => open.includes(t));
    afterNextRender(() => {
      const card = Object.isUndefined(nextId) ? null : this.host.querySelector<HTMLElement>(`[${Resources.approvalIdAttribute}="${nextId}"]`);
      (card?.querySelector<HTMLElement>(Resources.questionControlSelector) ?? card ?? this.host.closest<HTMLElement>(Resources.replyArticleSelector))?.focus();
    }, { injector: this.injector });
  }

  private foldOf(message: Message): ReplyFold {
    return this.formatter.foldOf(message, this.formatter.segments(message), this.store.steersOf(message.id));
  }

  private endsWithShownText(message: Message, segments: readonly ReplySegment[], fold: ReplyFold | null): boolean {
    const last = segments.at(-1);
    return last?.kind === SegmentKind.Text && fold?.foldedKeys.has(last.key) !== true
      && Object.isNull(this.formatter.runningStepTitleOf(message, this.rootPath(), this.rosterOf(message)));
  }

  private segmentBlocks(segment: ReplySegment, written: ReadonlySet<number>): readonly MessageBlock[] {
    if (segment.key === this.returned()?.sequence)
      return this.clippedBlocks(segment.requiredDetail);
    if (this.isFolded() && this.textsHiddenClosed().has(segment.key))
      return [];
    if (segment.kind === SegmentKind.Activity)
      return [...this.isFolded() || String.isNullOrWhitespace(this.runSummaryOf(segment)) ? [] : [new MessageSlot(this.runSlotOf(segment.key))],
        ...this.unsentMessages().filter(t => segment.entries.some(u => u.detail.sequence === t.sequence)).map(t => new MessageSlot(Resources.formatUnsentSlot(t.sequence)))];
    if (segment.detail?.kind === DetailKind.Error)
      return [new MessageSlot(this.errorSlotOf(segment)), ...this.clippedBlocks(segment.detail)];
    if (!Object.isNull(segment.detail) && this.formatter.isAnswer(segment.detail))
      return [new MessageText(this.linkedText(segment.key, segment.detail.text), this.textsHiddenClosed().has(segment.key), null, written.has(segment.key)),
        ...this.clippedBlocks(segment.detail)];
    if (segment.kind === SegmentKind.Plan)
      return this.planBlocks(segment.key);
    if (segment.kind === SegmentKind.Image && !Object.isUndefined(this.clippedNoteOf(segment.requiredDetail)))
      return this.clippedBlocks(segment.requiredDetail);
    if (this.generatedImages().has(segment.key) || this.missingImages().some(t => t.key === segment.key))
      return [new MessageSlot(this.imageSlotOf(segment.key))];
    return [];
  }

  private planBlocks(key: number): readonly MessageBlock[] {
    return [new MessageSlot(this.planSlotOf(key)), ...this.message().details.filter(t => t.kind === DetailKind.Plan).flatMap(t => this.clippedBlocks(t))];
  }

  private steersBefore(key: number | null): readonly MessageBlock[] {
    const placeOf = (steer: Message): number | null => this.timedSegments().find(t => t.at > FormatterService.steeredAtOf(steer))?.key ?? null;
    return this.steers().filter(t => t !== this.section()?.end && placeOf(t) === key).map(t => new MessageSlot(Resources.formatSteerSlot(t.id)));
  }

  private static cardOf(read: Signal<LinkReference | null> | null): LinkCard | null {
    const reference = Object.isNull(read) ? null : read();
    return Object.isNull(reference) || Object.isNull(reference.state) ? null : new LinkCard(reference, reference.state);
  }

  private linkCardBlocks(): readonly MessageBlock[] {
    return Object.isNull(this.linkCard()) ? [] : [new MessageSlot(Resources.linkCardSlot)];
  }

  private ownBlocks(): readonly MessageBlock[] {
    const images = this.attachedImages().length > 0 ? [new MessageSlot(Resources.attachedImagesSlot)] : [];
    const files = this.attachedFiles().length > 0 ? [new MessageSlot(Resources.attachedFilesSlot)] : [];
    return [...images, ...this.message().details.filter(t => t.kind === DetailKind.Text).flatMap(t => [new MessageText(t.text), ...this.clippedBlocks(t)]), ...files];
  }

  private lastVisible(includeJoinedStart: boolean): Message {
    return this.sharers().reduce((last, t) => this.isJoinedStart(t) && (!includeJoinedStart || !this.hasVisibleDetails(t))
      || this.groupActivity?.isBlank(t.id) === true || this.nameFolds()?.hides(t) === true ? last : t);
  }

  private hasVisibleDetails(message: Message): boolean {
    return message.details.some(t => !this.formatter.isUnseenNote(t));
  }

  private isJoinedStart(message: Message): boolean {
    return this.joinedStart()?.reply === message;
  }

  private keyOf(message: Message): string {
    return this.store.steersOf(message.id).findLast(MessageHeaders.isOwnWords)?.id ?? message.id;
  }

  private letGoOfEarlierReplies(): void {
    this.lineCarrier();
    this.lineRow();
    this.groupLive();
    this.liveCall();
  }

  private withOwn(messages: readonly Message[]): readonly Message[] {
    const message = this.message();
    return messages.map(t => t.id === message.id ? message : t);
  }

  private hasRow(message: Message): boolean {
    return message.author !== MessageAuthor.User && this.groupActivity?.isBlank(message.id) !== true && this.rows()?.isEmptyReply(message) !== true;
  }

  private isOffLine(message: Message): boolean {
    const rows = this.rows();
    return message.id === this.message().id || Object.isNull(rows) || ChatDetails.lastTextOnly()
      || !rows.isWork(message) && Object.isNull(rows.work.lineWith(message)) || rows.work.isOnReplyAbove(message);
  }

  private isOwnLive(message: Message): boolean {
    return message.id === this.message().id || Object.isNull(this.rows()?.work.lineWith(message) ?? null);
  }

  private startsRow(message: Message): boolean {
    return this.hasRow(message) && this.part().first.id === message.id;
  }

  private hasNameRow(message: Message): boolean {
    return this.hasRow(message) && !this.joins(message);
  }

  private joins(message: Message): boolean {
    return this.headerGroups()?.joins(message) ?? this.groups()?.continues(message) === true;
  }

  private filesOf(message: Message): ReplyFiles {
    return this.clipped.filesOf(message);
  }

  private loadNewChanges(): void {
    for (const files of this.cardFiles())
      this.clipped.loadNew(files.reply, this.changesLeftOf(files));
  }

  private changesLeftOf(files: ReplyFiles): readonly number[] {
    return Object.isNull(files.reply.files) ? this.clipped.changesLeftOf(files.reply)
      : [...new Set(this.openFiles().flatMap(t => t.pathsIn(files)).flatMap(t => this.clipped.changesLeftOf(files.reply, t)))];
  }

  private clippedBlocks(detail: MessageDetail): readonly MessageBlock[] {
    return Object.isUndefined(this.clippedNoteOf(detail)) ? [] : [new MessageSlot(this.clippedSlotOf(detail.sequence))];
  }

  private attachmentBlocks(): readonly MessageBlock[] {
    const files = this.attachedFiles().length > 0 ? [new MessageSlot(Resources.attachedFilesSlot)] : [];
    return this.attachedImages().length > 0 ? [new MessageSlot(Resources.attachedImagesSlot), ...files] : files;
  }

  private static statusOf(status: MessageStatus): Status {
    switch (status) {
      case MessageStatus.Pending:
      case MessageStatus.Running:
      case MessageStatus.AwaitingApproval:
        return Status.Streaming;
      case MessageStatus.Failed:
        return Status.Error;
      case MessageStatus.Cancelled:
      case MessageStatus.Interrupted:
        return Status.Cancelled;
      default:
        return Status.Complete;
    }
  }
}
