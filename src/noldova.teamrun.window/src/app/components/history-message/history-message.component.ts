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
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  ApprovalKind, ApprovalStatus, ContentClip, type Chat, DetailKind, type FileChangeSummary, type FileEdit, MentionResolver,
  type Message, MessageAuthor, type MessageDetail, type MessageSender, MessageStatus,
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
  MessageAttachment as AttachmentBlock,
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
  SpinnerComponent,
  ToolCallOutputState,
  ToolCallStatus,
  TooltipDirective,
  VirtualRowEndDirective
} from "@noldova/ui.components.angular";

import { ChatAction } from "../../enums/chat-action";
import { ReplyActivity } from "../../enums/reply-activity";
import { SegmentKind } from "../../enums/segment-kind";
import { TeammateStatus } from "../../enums/teammate-status";
import { ActivityEntry } from "../../models/activity-entry";
import { ApprovalGroup } from "../../models/approval-group";
import { FooterFocus } from "../../models/footer-focus";
import type { GroupChoice } from "../../models/group-choice";
import { HeaderGroup } from "../../models/header-group";
import type { HeaderGroups } from "../../models/header-groups";
import { MessageHeaders } from "../../models/message-headers";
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
import type { RunningWork } from "../../models/running-work";
import { SentGroup } from "../../models/sent-group";
import { SentMessage } from "../../models/sent-message";
import type { SourcePlace } from "../../models/source-place";
import type { SourceRows } from "../../models/source-rows";
import type { StepRoster } from "../../models/step-roster";
import { TimeSpan } from "../../models/time-span";
import type { SustainHandover } from "../../models/sustain-handover";
import { TimedSegment } from "../../models/timed-segment";
import { TitleReveal } from "../../models/title-reveal";
import { WaitingNote } from "../../models/waiting-note";
import type { WakeReceived } from "../../models/wake-received";

import { Resources } from "../../../resources";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatFileReferences } from "../../services/chat-file-references";
import { ShownCardReferences } from "../../services/shown-card-references";
import { ChatLinkReferences } from "../../services/chat-link-references";
import { ChatStoreService } from "../../services/chat-store.service";
import { ChatTerminals } from "../../services/chat-terminals";
import { CommandTargetsService } from "../../services/command-targets.service";
import { ConversationActions } from "../../services/conversation-actions";
import { ClippedContentService } from "../../services/clipped-content.service";
import { ClockService } from "../../services/clock.service";
import { FormatterService } from "../../services/formatter.service";
import { GroupActivityService } from "../../services/group-activity.service";
import { MotionPreferenceService } from "../../services/motion-preference.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { ReplyTools } from "../../models/reply-tools";
import { PaintPacerService } from "../../services/paint-pacer.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { ViewedImage } from "../../models/viewed-image";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { ActivityBlockComponent } from "../activity-block/activity-block.component";
import { CutNamesDirective } from "../cut-names.directive";
import { EditedFilesComponent } from "../edited-files/edited-files.component";
import { ImagePreviewComponent } from "../image-preview/image-preview.component";
import { InlineTerminalComponent } from "../inline-terminal/inline-terminal.component";
import { PageCardComponent } from "../pages/page-card/page-card.component";
import { PlanCardComponent } from "../plan-card/plan-card.component";
import { ReplyApprovalsComponent } from "../reply-approvals/reply-approvals.component";
import { ReplyStatsComponent } from "../reply-stats/reply-stats.component";
import { RewindDialogComponent } from "../rewind-dialog/rewind-dialog.component";
import { TeammateDialogComponent } from "../teammate-dialog/teammate-dialog.component";
import { TeammateStatusComponent } from "../teammate-status/teammate-status.component";
import { SentGroupLineComponent } from "../sent-group-line/sent-group-line.component";
import { SentMessageComponent } from "../sent-message/sent-message.component";
import { UsageHandOffLineComponent } from "../usage-hand-off-line/usage-hand-off-line.component";
import { WaitingLineComponent } from "../waiting-line/waiting-line.component";
import { WakeLineComponent } from "../wake-line/wake-line.component";

@Component({
  selector: "nol-teamrun-history-message",
  imports: [
    ActivityBlockComponent, ButtonComponent, SpinnerComponent, ChipComponent, ContextMenuTriggerDirective, CutNamesDirective, EditedFilesComponent, IconButtonComponent, ImagePreviewComponent,
    InlineTerminalComponent, LinkReferenceCardComponent, MenuComponent, MenuItemComponent, MessageActionDirective, MessageComponent,
    MessageFooterEndDirective, MessageImageDirective, MessageSlotDirective, NgTemplateOutlet,
    PageCardComponent, PlanCardComponent, PopoverTriggerDirective, ReplyApprovalsComponent, ReplyStatsComponent, SentGroupLineComponent, SentMessageComponent,
    ShellRunOutputDirective, TeammateStatusComponent, TooltipDirective, UsageHandOffLineComponent, VirtualRowEndDirective, WaitingLineComponent,
    WakeLineComponent
  ],
  providers: [ImageViewerService.provider, BackgroundTaskStoreService.provider, ClippedContentService.provider, ReplyLinksService],
  host: {
    "[attr.data-message-id]": "message().id", "[class.inline]": "replyRow() !== null", "[class.nol-teamrun-column]": "replyRow() === null",
    "[class.after-source]": "isAfterSource()", "[class.from-person]": "isPerson()", "[class.empty-reply-shown]": "isEmptyReply()",
    "[class.blank]": "isBlank()", "[class.holds-tools-only]": "holdsToolsOnly()", "[class.time-row]": "hasTimeRow()", "[class.follows-text]": "followsText()", "[class.is-followed]": "isFollowed()", "[class.name-only]": "showsNameOnly()", "[class.in-work-line]": "isInLine()", "[class.ends-folded]": "endsWithoutFooter()", "[class.name-active]": "isNameActive()", "[class.waits-for-turn]": "waitsForTurn()",
    "(focusin)": "followApproval()"
  },
  templateUrl: "./history-message.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../gutter-inset.css", "../fold-line.css", "../jump-mark.css", "./history-message.component.css"]
})
export class HistoryMessageComponent implements OnInit {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);
  private readonly groupActivity: GroupActivityService | null = inject(GroupActivityService, { optional: true });
  private readonly clock: ClockService = inject(ClockService);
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
  private readonly local: MessageControlState = new MessageControlState();
  private readonly chatIds: Map<number, ChatIds> = new Map();
  private readonly now: WritableSignal<number> = signal(this.clock.now());
  private initialKeys: ReadonlySet<number> = new Set();
  private filePaths: readonly string[] = [];

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);
  public readonly groups: InputSignal<ReplyGroups | null> = input<ReplyGroups | null>(null);
  public readonly headerGroups: InputSignal<HeaderGroups | null> = input<HeaderGroups | null>(null);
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
  protected readonly state: Signal<MessageControlState> = computed(() => this.store.messageControlsOf(this.message().chatId, this.message().id) ?? this.local);
  protected readonly isPerson: Signal<boolean> = computed(() => this.message().author === MessageAuthor.User);
  protected readonly isOwnWords: Signal<boolean> = computed(() => MessageHeaders.isOwnWords(this.message()));
  protected readonly layout: Signal<MessageLayout> = computed(() => this.isOwnWords() ? MessageLayout.Column : MessageLayout.Gutter);
  protected readonly runsShell: Signal<boolean> = computed(() => !this.isPerson() && !Object.isNull(this.terminals));
  protected readonly terminalOwner: Signal<string> = computed(() => ChatTerminals.ownerFor(this.message().chatId));
  protected readonly runBlocks: Signal<ReadonlyMap<string, ReadonlySet<number>>> = computed(() =>
    this.terminals?.inlineTerminals?.blocksOf(this.terminalOwner(), this.message().id) ?? new Map());
  protected readonly bodyRunOutputs: Signal<ReadonlySet<number>> = computed(() => this.runBlocks().get(Resources.runBodySite) ?? new Set());
  protected readonly planRunOutputs: Signal<ReadonlySet<number>> = computed(() => this.runBlocks().get(Resources.runPlanSite) ?? new Set());
  protected readonly runStates: Signal<ReadonlyMap<string, ReadonlyMap<number, ShellRunState>>> = computed(() =>
    this.terminals?.inlineTerminals?.statesOf(this.terminalOwner(), this.message().id) ?? new Map());
  protected readonly bodyRunStates: Signal<ReadonlyMap<number, ShellRunState>> = computed(() => this.runStates().get(Resources.runBodySite) ?? new Map());
  protected readonly planRunStates: Signal<ReadonlyMap<number, ShellRunState>> = computed(() => this.runStates().get(Resources.runPlanSite) ?? new Map());
  protected readonly isActive: Signal<boolean> = computed(() => this.formatter.isActive(this.message()));
  private readonly groupLive: Signal<Message | null> = computed(() => {
    return this.formatter.liveOf(this.lineHead(), this.lineFollowers());
  });
  private readonly stoppable: Signal<readonly Message[]> = computed(() =>
    this.hasNameWork() ? this.formatter.stoppableOf(this.nameMembers())
      : this.hasWorkLine() ? this.formatter.stoppableOf([this.lineHead(), ...this.lineFollowers()]) : []);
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
  private readonly isListedInLine: Signal<boolean> = computed(() => this.isInLine() && ChatDetails.lastTextOnly());
  private readonly returned: Signal<SentMessage | null> = computed(() => SentMessage.returnedBy(this.message()));
  protected readonly sentMessages: Signal<readonly SentMessage[]> = computed(() => {
    const returned = this.returned();
    return Object.isNull(returned) || this.isListedInLine() ? [] : [returned];
  });
  protected readonly unsentMessages: Signal<readonly SentMessage[]> = computed(() =>
    this.isActive() ? [] : this.formatter.unsentOf(this.message(), this.activitySegments().flatMap(t => t.entries)));
  private readonly ungroupedBlocks: Signal<readonly MessageBlock[]> = computed(() => this.replyBlocks());
  protected readonly sentGroups: Signal<readonly SentGroup[]> = computed(() => {
    if (!ChatDetails.groupsSent())
      return [];
    const sent = new Map(this.sentMessages().filter(t => !t.isReply).map(t => [Resources.formatSentSlot(t.sequence), t]));
    const runs: SentMessage[][] = [];
    let run: SentMessage[] = [];
    for (const block of this.ungroupedBlocks()) {
      const message = block instanceof MessageSlot ? sent.get(block.id) : undefined;
      if (Object.isUndefined(message)) {
        run = [];
        continue;
      }
      if (run.length === 0)
        runs.push(run);
      run.push(message);
    }
    return runs.filter(t => t.length >= Resources.minimumGroupedMessages).map(t => new SentGroup(t));
  });
  private readonly openSentGroups: Signal<ReadonlySet<SentGroup>> = computed(() => {
    const choices = this.state().sentGroupChoices();
    const opened = this.state().sentChoices();
    return new Set(this.sentGroups().filter(({ messages }) => {
      const chosen = messages.map(t => choices.get(t.sequence));
      return chosen.includes(true) || chosen.every(t => Object.isUndefined(t))
        && (ChatDetails.otherChatsOpen() || messages.some(t => opened.get(t.sequence) === true));
    }));
  });
  protected readonly groupedSent: Signal<ReadonlySet<number>> = computed(() => new Set(this.sentGroups().flatMap(t => t.messages.map(u => u.sequence))));
  protected readonly errorSegments: Signal<readonly ReplySegment[]> = computed(() => this.segments().filter(t => t.detail?.kind === DetailKind.Error));
  protected readonly stoppedErrors: Signal<ReadonlySet<MessageDetail | null>> = computed(() =>
    new Set(this.message().details.filter(t => t.kind === DetailKind.Error && FormatterService.stopsSustain(t))));
  protected readonly timedSegments: Signal<readonly TimedSegment[]> = computed(() => this.segments().flatMap(t =>
    (Object.isNull(t.detail) ? t.entries.map(u => u.detail) : [t.detail]).slice(0, 1).map(u => new TimedSegment(t.key, Date.parse(u.createdAt)))));
  protected readonly revealedStep: Signal<number | null> = computed(() => this.revealsStep() ?? this.formatter.textStepOf(this.message(), this.revealsText()));
  protected readonly hasActivity: Signal<boolean> = computed(() => this.activitySegments().length > 0 && this.stepEntries().length > 0);
  private readonly groupChoice: Signal<GroupChoice | null> = computed(() => {
    const { chatId, id } = this.head() ?? this.message();
    const shared = this.continued() || this.followers().length > 0 ? this.groupActivity : null;
    return shared?.of(id, untracked(() => this.store.messageControlsOf(chatId, id)?.activityChoice() ?? null)) ?? null;
  });
  private readonly activityChoice: Signal<WritableSignal<boolean | null>> = computed(() => this.groupChoice()?.open ?? this.state().activityChoice);
  protected readonly isActivityOpen: Signal<boolean> = computed(() => this.activityChoice()() ?? false);
  private readonly foldable: Signal<ReadonlySet<number>> = computed(() => this.formatter.foldedTextsIn(this.message(), this.segments()));
  protected readonly fold: Signal<ReplyFold> = linkedSignal<ReplyFoldSource, ReplyFold>({
    source: () => new ReplyFoldSource(this.message().id, new ReplyFold(ChatDetails.lastTextOnly(), this.foldable()), this.isReaderAtEnd(), this.segments().at(-1)?.key ?? -1),
    computation: (source, previous) => source.isReaderAtEnd || Object.isUndefined(previous) || previous.source.id !== source.id ? source.fold
      : previous.value.withNewFolds(source.fold, previous.source.lastKey)
  });
  protected readonly stepEntries: Signal<readonly ActivityEntry[]> = computed(() => this.segments().flatMap(t =>
    t.kind === SegmentKind.Activity ? t.entries : t.key !== this.returned()?.sequence && this.fold().foldedKeys.has(t.key)
      ? [new ActivityEntry(t.requiredDetail, null)] : []));
  private readonly messageId: Signal<string> = computed(() => this.message().id);
  private readonly isLiveRunOpen: Signal<boolean> = computed(() => {
    const last = this.segments().at(-1);

    return last?.kind === SegmentKind.Activity && this.isRunOpen(last.key);
  });
  private readonly hasLiveLine: Signal<boolean> = computed(() => {
    const running = this.runningMember();
    return !this.isInLine() && !Object.isNull(running) && this.activeRows().includes(running) && ChatDetails.liveStep()
      && (this.fold().isLastTextOnly || !(running === this.message() && this.isLiveRunOpen()));
  });
  private readonly runningEntries: Signal<readonly ActivityEntry[]> = computed(() => {
    const running = this.runningMember();
    if (Object.isNull(running) || running === this.message())
      return this.stepEntries();

    const emptyText = this.emptyTextIn(running);
    return this.formatter.segments(running).filter(t => t.key !== emptyText).flatMap(t => t.kind === SegmentKind.Activity ? t.entries
      : this.fold().isLastTextOnly && t.detail?.kind === DetailKind.Text ? [new ActivityEntry(t.requiredDetail, null)] : []);
  });
  protected readonly latestStep: Signal<ActivityStep | null> = computed(() => {
    const running = this.runningMember();
    if (Object.isNull(running) || !this.hasLiveLine())
      return null;
    if (running === this.message())
      return this.formatter.latestStepOf(running, this.runningEntries(), this.rootPath(), this.areStepsGrowing(), this.rosterOf(running));

    return this.formatter.latestStepOf(running, this.runningEntries(), this.rootPath(), this.formatter.segments(running).at(-1)?.kind === SegmentKind.Activity,
      this.rosterOf(running));
  });
  protected readonly opensFoldedRun: Signal<boolean> = computed(() => !this.isInLine() && this.fold().isLastTextOnly && this.isGroupActive() && this.isActivityOpen());
  protected readonly listsLiveStep: Signal<boolean> = computed(() => this.opensFoldedRun() && this.isActive());
  protected readonly openStepEntries: Signal<readonly ActivityEntry[]> = computed(() => {
    const live = this.opensFoldedRun() && this.runningMember() === this.message() ? this.latestStep()?.sequence : undefined;
    return Object.isUndefined(live) ? this.stepEntries() : this.stepEntries().filter(t => t.detail.sequence !== live);
  });
  private readonly ownFiles: Signal<ReplyFiles> = computed(() => this.filesOf(this.message()));
  private readonly hasOwnFiles: Signal<boolean> = computed(() => this.ownFiles().files.length > 0 || this.changesLeftOf(this.ownFiles()).length > 0);
  private readonly otherReplies: Signal<readonly Message[]> = computed(() => this.holdsFooter() ? this.sharers().filter(t => t !== this.message()) : [],
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly loadedOthers: Signal<readonly Message[]> = computed(() => this.otherReplies().map(t => this.clipped.withLoaded(t)),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly otherFiles: Signal<readonly ReplyFiles[]> = computed(() => this.loadedOthers().map(t => this.filesOf(t)));
  private readonly cardFiles: Signal<readonly ReplyFiles[]> = computed(() => this.holdsFooter()
    ? [...this.otherFiles(), this.ownFiles()].toSorted((a, b) => a.reply.sequence - b.reply.sequence) : []);
  protected readonly edits: Signal<readonly (FileEdit | FileChangeSummary)[]> = computed(() => JoinedFileEdit.of(this.cardFiles().flatMap(t => t.files)));
  protected readonly filesExpansion: Signal<ReplyExpansion> = computed(() => {
    const own = this.state().expansion;
    return this.otherReplies().map(t => this.store.messageControlsOf(t.chatId, t.id)?.expansion).find(t => t?.hasFileChanges === true) ?? own;
  });
  private readonly openFiles: Signal<readonly string[]> = computed(() => {
    const expansion = this.filesExpansion();
    return expansion.fileList() ? this.edits().map(t => t.path).filter(t => expansion.files().has(t)) : [];
  });
  private readonly openParts: Signal<readonly OpenFilePart[]> = linkedSignal<readonly OpenFilePart[], readonly OpenFilePart[]>({
    source: () => this.openFiles().flatMap(path => this.cardFiles().filter(t => t.changes(path)).map(t => {
      const isWhole = !t.reply.hasEarlierDetails && this.clipped.changesLeftOf(t.reply, path).length === 0;
      return new OpenFilePart(path, t.reply.id, isWhole ? t.editsOf(path) : [], isWhole);
    })),
    computation: (parts, previous) => {
      const shown = previous?.value ?? [];
      return OpenFilePart.shownOf(parts, shown.length > 0 ? shown : untracked(() => this.filesExpansion().fileParts()));
    }
  });
  protected readonly openEdits: Signal<readonly FileEdit[]> = computed(() =>
    this.openFiles().flatMap(path => JoinedFileEdit.joined(this.openParts().filter(t => t.path === path).flatMap(t => t.edits))));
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
    this.otherFiles().filter(t => t.reply.hasEarlierDetails && this.openFiles().some(path => t.changes(path))).map(t => t.reply));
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
      : new WrittenImageReader().shownPathsOf(message, rootPath).slice(0, Resources.maximumShownImages).map(t => ViewedImage.written(message.chatId, message.id, t));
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
      const image = Object.isNull(path) ? ViewedImage.fromDataUrl(message.chatId, message.id, i, t) : ViewedImage.written(message.chatId, message.id, path);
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
  protected readonly plan: Signal<ReplyPlan | null> = computed(() => this.formatter.planOf(this.message()));
  protected readonly planSegment: Signal<ReplySegment | undefined> = computed(() => this.segments().find(t => t.kind === SegmentKind.Plan));
  protected readonly isPlanOpen: Signal<boolean> = computed(() => this.state().expansion.plan());
  protected readonly approvalGroups: Signal<readonly ApprovalGroup[]> = computed(() => {
    const timed = this.timedSegments();
    const groups = new Map<number, string[]>();
    for (const approval of this.store.approvalsOf(this.message().id).filter(t => t.kind === ApprovalKind.Question || t.status === ApprovalStatus.Pending)) {
      const createdAt = Date.parse(approval.createdAt);
      const key = timed.findLast(t => t.at <= createdAt)?.key ?? -1;
      groups.set(key, [...(groups.get(key) ?? []), approval.id]);
    }
    const shown: ApprovalGroup[] = [];
    groups.forEach((ids, key) => shown.push(new ApprovalGroup(key, ids)));
    return shown;
  });
  protected readonly awaitsPlanApproval: Signal<boolean> = computed(() => this.store.awaitsPlanApproval(this.message()));
  protected readonly approvingPlan: WritableSignal<boolean> = signal(false);
  protected readonly movesCommands: Signal<boolean> = computed(() => this.isActive() && this.movesCommandsOf(this.message()));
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
  protected readonly rowKey: Signal<string> = computed(() => this.message().id);
  protected readonly time: Signal<Date> = computed(() => new Date(this.message().createdAt));
  protected readonly catalog: Signal<ModelCatalog | undefined> = computed(() => this.store.loadedCatalogOf(this.message()));
  protected readonly modelLine: Signal<string | null> = computed(() => this.formatter.modelLine(this.message(), this.store.kinds(), this.catalog()));
  protected readonly authorDescription: Signal<string | null> = computed(() => this.isPerson() ? null
    : this.formatter.authorDescription(this.message(), this.store.kinds(), this.catalog()));
  private readonly stats: Signal<ReplyStats | null> = computed(() => {
    if (this.isPerson() || this.areOwnActive() || !this.holdsTools())
      return null;
    const workers = this.isSharing() ? this.ownSharers() : this.workers();
    const unreadNote = Object.isNull(this.unreadBefore()) ? null : Object.isNull(this.readableBefore()) ? Resources.tooManyRepliesNote : Resources.unreadRepliesNote;
    return workers.length > 1 || !Object.isNull(unreadNote)
      ? this.usage.groupStatsOf(workers, workers.map(t => this.formatter.modelLine(t, this.store.kinds(), this.store.loadedCatalogOf(t))),
        new Set(workers.filter(t => !this.sharers().includes(t)).map(t => t.id)), unreadNote, this.backgroundWorkOf(workers))
      : this.usage.statsOf(this.message(), this.modelLine(), this.backgroundWorkOf([this.message()]));
  });
  private readonly keptStats: Signal<OpenStats | null> = computed(() => {
    const open = this.groupActivity?.openStats() ?? null;
    return !Object.isNull(open) && this.holdsTools() && this.ownSharers().some(t => t.id === open.openedId) ? open : null;
  });
  protected readonly shownStats: Signal<ReplyStats | null> = computed(() => this.stats() ?? this.keptStats()?.stats ?? null);
  private readonly statsTrigger: Signal<PopoverTriggerDirective | undefined> = viewChild<PopoverTriggerDirective>("statsTrigger");
  private readonly statsLabel: Signal<string | null> = computed(() => {
    const stats = this.shownStats();
    return Object.isNull(stats) || !Object.isNull(stats.unreadNote) || !ChatDetails.tokenCounts() && Object.isNull(stats.note) ? null : stats.label;
  });
  protected readonly labelledStats: Signal<LabelledStats | null> = computed(() => {
    const stats = this.shownStats();
    const label = this.statsLabel();
    return Object.isNull(stats) || Object.isNull(label) ? null : new LabelledStats(label, stats);
  });
  protected readonly footerStats: Signal<ReplyStats | null> = computed(() => this.isInLine() ? null : this.shownStats());
  protected readonly footerLabelled: Signal<LabelledStats | null> = computed(() => this.isInLine() ? null : this.labelledStats());
  protected readonly statusLabel: Signal<string | null> = computed(() => this.headers.statusLabelOf(this.message()));
  protected readonly statusKind: Signal<ChipKind> = computed(() => this.message().status === MessageStatus.Failed ? ChipKind.Failed : ChipKind.Status);
  protected readonly taskKind: ChipKind = ChipKind.Status;
  protected readonly isOutside: Signal<boolean> = computed(() => this.message().sender?.outside === true);
  private readonly workingMembers: Signal<readonly Message[]> = computed(() =>
    this.isPerson() || this.continued() ? [] : [this.message(), ...this.followers()]);
  protected readonly runningWork: Signal<readonly RunningWork[]> = computed(() => this.headers.runningWorkOf(this.workingMembers()));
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
  private readonly place: Signal<SourcePlace | null> = computed(() => this.rows()?.placeOf(this.message()) ?? null);
  protected readonly isEmptyReply: Signal<boolean> = computed(() => this.rows()?.isEmptyReply(this.message()) === true);
  private readonly emptyText: Signal<number | null> = computed(() => this.unshownTextOf(this.message()));
  protected readonly isAfterSource: Signal<boolean> = computed(() => (this.place()?.lineCount ?? 0) > 0);
  protected readonly grouped: Signal<boolean> = computed(() => this.continued() || this.isEmptyReply() || this.joinsRun());
  private readonly hasOwnHeader: Signal<boolean> = computed(() => !Object.isNull(this.statusLabel()) || this.runningWork().length > 0 || this.isOutside());
  private readonly joinsRun: Signal<boolean> = computed(() => this.headerGroups()?.joinsRun(this.message()) === true);
  private readonly headerGroup: Signal<HeaderGroup> = computed(() => this.headerGroups()?.of(this.message()) ?? new HeaderGroup([this.message()], [this.message()]));
  private readonly sharers: Signal<readonly Message[]> = computed(() => this.withOwn(this.headerGroup().members),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly workers: Signal<readonly Message[]> = computed(() => this.withOwn(this.headerGroup().workers),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly firstSharer: Signal<Message> = computed(() => this.sharers().reduce(first => first));
  private readonly isSharing: Signal<boolean> = computed(() => this.sharers().length > 1);
  private readonly lastShown: Signal<Message> = computed(() =>
    this.sharers().reduce((last, t) => this.groupActivity?.isBlank(t.id) === true ? last : t));
  private readonly holdsFooter: Signal<boolean> = computed(() => this.lastShown().id === this.message().id);
  protected readonly hasTimeRow: Signal<boolean> = computed(() => !this.isPerson() && Object.isNull(this.replyRow())
    && this.hasRow(this.message()) && !this.hasNameRow(this.message()));
  private readonly holdsTools: Signal<boolean> = computed(() => this.isPerson() || !this.sharers().some(t => this.hasRow(t))
    ? this.lastShown().id === this.message().id : this.hasRow(this.message()));
  private readonly ownSharers: Signal<readonly Message[]> = computed(() => {
    const sharers = this.sharers();
    const rows = sharers.filter(t => this.hasRow(t));
    const place = rows.findIndex(t => t.id === this.message().id);
    if (this.isPerson() || place < 0)
      return sharers;
    const next = rows[place + 1];
    return sharers.slice(place === 0 ? 0 : sharers.findIndex(t => t.id === this.message().id), Object.isUndefined(next) ? sharers.length : sharers.indexOf(next));
  });
  private readonly areOwnActive: Signal<boolean> = computed(() => {
    const running = this.runningMember();
    return !Object.isNull(running) && this.ownSharers().some(t => t.id === running.id);
  });
  private readonly unreadBefore: Signal<number | null> = computed(() => null);
  private readonly readableBefore: Signal<number | null> = computed(() => {
    const before = this.unreadBefore();
    return !Object.isNull(before) && this.message().sequence - before < Resources.joinedRepliesReach ? before : null;
  });
  protected readonly followsText: Signal<boolean> = computed(() => this.firstSharer().id !== this.message().id);
  protected readonly isFollowed: Signal<boolean> = computed(() => this.isSharing() && !this.holdsFooter());
  protected readonly followers: Signal<readonly Message[]> = computed(() => this.groups()?.followersOf(this.message()) ?? []);
  protected readonly groupHasActivity: Signal<boolean> = computed(() => !this.isPerson()
    && [this.lineHead(), ...this.lineFollowers()].some(t => this.formatter.segments(t).some(segment => segment.kind === SegmentKind.Activity)));
  protected readonly groupHasSteps: Signal<boolean> = computed(() => !this.isPerson()
    && [this.lineHead(), ...this.lineFollowers()].some(t => t === this.message() ? this.hasActivity() : this.opensStepsIn(t)));
  private readonly carriesLine: Signal<boolean> = computed(() => this.fold().isLastTextOnly
    ? this.lineRow().id === this.message().id : this.holdsFooter());

  protected readonly waitsForTurn: Signal<boolean> = computed(() => !this.isPerson() && this.formatter.isWaitingForTurn(this.message()));
  protected readonly waitingCount: Signal<number> = computed(() => {
    const live = this.groupLive();
    return Object.isNull(live) || this.isInLine() ? 0 : this.rows()?.work.waitingOn(live) ?? 0;
  });
  private readonly nameMembers: Signal<readonly Message[]> = computed(() => {
    const members = [this.lineHead(), ...this.lineFollowers()];
    const place = members.findIndex(t => t.id === this.message().id);
    if (place < 0)
      return [this.message()];
    const shown = new Set(this.groupRows().map(t => t.id));
    const starts = members.flatMap((t, index) => index === place || shown.has(t.id) && this.hasRow(t) ? [index] : []);
    const at = starts.indexOf(place);
    return members.slice(at === 0 ? 0 : place, starts[at + 1] ?? members.length);
  }, { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly nameLive: Signal<Message | null> = computed(() => {
    const [first, ...rest] = this.nameMembers();
    return Object.isUndefined(first) ? null : this.formatter.liveOf(first, rest);
  });
  protected readonly hasNameWork: Signal<boolean> = computed(() => !this.isPerson() && !this.isInLine() && Object.isNull(this.replyRow()) && this.hasRow(this.message())
    && !this.waitsForTurn() && (this.nameMembers().some(t => this.formatter.segments(t).some(u => u.kind === SegmentKind.Activity))
      || this.message().author === MessageAuthor.Provider && (Object.isNull(this.message().startedAt) || !Object.isNull(this.nameLive()))));
  protected readonly isNameActive: Signal<boolean> = computed(() => !this.isInLine() && !Object.isNull(this.nameLive()));
  protected readonly nameOpens: Signal<boolean> = computed(() => this.fold().isLastTextOnly
    && this.nameMembers().some(t => t.id === this.message().id ? this.hasActivity() : this.opensStepsIn(t)));
  protected readonly nameTexts: Signal<readonly string[]> = computed(() => {
    const [first, ...rest] = this.nameMembers();
    if (Object.isUndefined(first))
      return [];
    const label = this.labelOf(first, rest, this.nameLive());
    const sent = this.fold().isLastTextOnly ? this.nameMembers().flatMap(t => this.formatter.sentOf(t, this.formatter.activity(t))) : [];
    const named = sent.length === 0 ? [] : Resources.cutNamesOf(SentMessage.recipientsOf(sent, this.store.teammates()))
      .map(t => `${label}${Resources.workSeparator}${Resources.formatSentCount(sent.length)}${t}`);
    return [...named, label, Resources.shortWorkOf(label)];
  });
  private readonly hasWorkLine: Signal<boolean> = computed(() => !Object.isNull(this.replyRow()) && this.carriesLine() && !this.waitsForTurn()
    && (this.groupHasActivity() || this.message().author === MessageAuthor.Provider && !this.workedWithoutSteps()));
  private readonly workedWithoutSteps: Signal<boolean> = computed(() => !Object.isNull(this.message().startedAt)
    && Object.isNull(this.groupLive()));

  protected readonly showsFooter: Signal<boolean> = computed(() => ChatDetails.footerAlways()
    || this.isSharing() && this.holdsTools() && this.groupActivity?.isApproached(this.ownSharers()) === true);

  protected readonly isWorkInFooter: Signal<boolean> = computed(() => !this.fold().isLastTextOnly);

  protected readonly showsFooterWork: Signal<boolean> = computed(() => this.hasWorkLine() && this.isWorkInFooter());
  private readonly liveOwnStep: Signal<number | null> = computed(() => {
    const step = this.latestStep();
    if (Object.isNull(step) || this.runningMember() !== this.message())
      return null;
    const entry = this.stepEntries().find(t => t.detail.sequence === step.sequence);
    return !Object.isUndefined(entry) && this.formatter.isStepRunning(this.message(), entry) ? step.sequence : null;
  });
  protected readonly liveCardEntries: Signal<readonly ActivityEntry[]> = computed(() => {
    const sequence = this.latestStep()?.sequence;
    return this.runningEntries().filter(t => t.detail.sequence === sequence);
  });
  private readonly liveStatus: Signal<ToolCallStatus | undefined> = computed(() => {
    return this.formatter.callsOf(this.liveCardMessage(), this.liveCardEntries(), this.rootPath(), false, this.isLiveAsking(), this.liveAskers(),
      this.catalog(), this.liveAsked()).at(0)?.status;
  });
  protected readonly liveWaiting: Signal<string | null> = computed(() => {
    const status = this.liveStatus();
    return status === ToolCallStatus.AwaitingAnswer ? Resources.awaitingAnswerLabel : status === ToolCallStatus.AwaitingPermission ? Resources.awaitingApprovalLabel : null;
  });
  private readonly openedLiveStep: WritableSignal<number | null> = linkedSignal<string, number | null>({
    source: () => this.liveCardMessage().id,
    computation: (id, previous) => previous?.source === id ? previous.value : null
  });
  protected readonly isLiveStepOpen: Signal<boolean> = computed(() => this.liveCardEntries().length > 0 && this.openedLiveStep() === this.latestStep()?.sequence);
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
    const movable = detail?.kind === DetailKind.Command && HistoryMessageComponent.isJsonObject(detail.payload) && detail.payload[Resources.movableField] === true;
    return movable ? step.sequence : null;
  });
  protected readonly stopsOnWorkLine: Signal<boolean> = computed(() => this.hasNameWork() || this.hasWorkLine() && !this.isWorkInFooter() && this.areSlotsShown());
  private readonly lineHead: Signal<Message> = computed(() => this.fold().isLastTextOnly ? this.head() ?? this.message() : this.firstSharer());
  private readonly groupRows: Signal<readonly Message[]> = computed(() =>
    this.fold().isLastTextOnly ? [this.lineHead(), ...this.groups()?.followersOf(this.lineHead()) ?? []] : this.sharers());
  private readonly activeRows: Signal<readonly Message[]> = computed(() => this.groupRows().filter(t => this.formatter.isActive(t)));
  private readonly lineRow: Signal<Message> = computed(() => {
    const rows = this.groupRows();
    const next = rows.findLastIndex(t => !this.formatter.isActive(t)) + 1;

    return rows.slice(0, next + 1).reduce((_, row) => row);
  });
  protected readonly isBlank: Signal<boolean> = computed(() => !this.hasOwnHeader() && (this.fold().isLastTextOnly
    ? this.continued() && !this.hasOwnFiles() && !this.blocks().some(t => this.isOwnBlock(t))
    : this.isActive() && this.followsText() && !this.hasOwnContent()));
  private readonly worksBelow: Signal<boolean> = linkedSignal<LinePlace, boolean>({
    source: () => {
      const isCarried = this.fold().isLastTextOnly && this.carriesLine();
      return new LinePlace(this.message().id, isCarried, this.isActive(),
        this.activeRows().length > 0 && (isCarried || this.fold().isLastTextOnly && this.isActive()));
    },
    computation: (place, previous) => place.isWorking || !Object.isUndefined(previous) && previous.value && place.continues(previous.source)
  });
  private readonly lineFollowers: Signal<readonly Message[]> = computed(() => {
    const head = this.lineHead();
    if (!this.fold().isLastTextOnly)
      return this.workers().filter(t => t.id !== head.id);
    const groups = this.groups();

    return Object.isNull(groups) ? this.followers() : groups.workersAfter(head);
  });
  protected readonly liveCardMessage: Signal<Message> = computed(() =>
    this.isActive() && (!this.fold().isLastTextOnly || this.isActivityOpen()) ? this.message()
      : this.formatter.liveOf(this.lineHead(), this.groupRows()) ?? this.lineFollowers().findLast(t => this.formatter.isActive(t)) ?? this.message());
  private readonly isLiveOwn: Signal<boolean> = computed(() => this.liveCardMessage() === this.message());
  protected readonly isLiveAsking: Signal<boolean> = computed(() => this.isLiveOwn() && this.isAsking());
  protected readonly liveAskers: Signal<ReadonlySet<string | null> | null> = computed(() => this.isLiveOwn() ? this.askers() : null);
  protected readonly liveAsked: Signal<readonly PermissionPayload[]> = computed(() => this.isLiveOwn() ? this.asked() : []);
  private readonly runningMember: Signal<Message | null> = computed(() => {
    const running = this.liveCardMessage();
    return running === this.message() && !this.isActive() ? null : running;
  });
  protected readonly isGroupActive: Signal<boolean> = computed(() => !Object.isNull(this.runningMember()));
  protected readonly activityStatus: Signal<TeammateStatus> = computed(() => {
    const member = this.runningMember();
    return [this.message(), member].some(t => t?.status === MessageStatus.AwaitingApproval) ? TeammateStatus.WaitingForYou : TeammateStatus.Working;
  });
  protected readonly activityLabel: Signal<string> = computed(() =>
    this.labelOf(this.lineHead(), this.lineFollowers(), this.formatter.liveOf(this.lineHead(), this.lineFollowers())));
  protected readonly wakeNote: Signal<readonly string[] | null> = computed(() => ChatDetails.wakeReason() ? this.formatter.wakeNoteOf(this.message()) : null);
  protected readonly wakeCommand: Signal<string | null> = computed(() => this.formatter.wakeCommandOf(this.message()));
  protected readonly wakeReceived: Signal<WakeReceived | null> = computed(() => FormatterService.wakeReceivedOf(this.message()));
  private readonly endsWithThought: Signal<boolean> = computed(() => this.stepEntries().at(-1)?.detail.kind === DetailKind.Reasoning);
  private readonly lastStepTitle: Signal<string | null> = computed(() => {
    const message = this.message();
    const emptyText = this.emptyText();
    if (this.isActive() || this.copiedOf(message).length > 0 || this.formatter.endsWithSent(message, this.stepEntries()) || !Object.isNull(emptyText) && this.endsWithThought())
      return null;
    const title = this.formatter.latestStepOf(message, this.stepEntries(), this.rootPath(), false, this.rosterOf(message))?.title ?? null;
    return String.isNullOrWhitespace(title) ? null : title;
  });
  protected readonly outcome: Signal<string | null> = computed(() => !this.isInLine() && this.fold().isLastTextOnly && !this.isActivityOpen() && !this.endsWithThought()
    && this.unsentMessages().length === 0 ? this.lastStepTitle() : null);
  protected readonly resumeNote: Signal<string | null> = computed(() => this.message().details.find(t => this.formatter.isResumeNote(t))?.text ?? null);
  protected readonly sustainNotes: Signal<readonly { readonly sequence: number; readonly glyph: string; readonly text: string; readonly handover: SustainHandover | null }[]> =
    computed(() => this.message().details
      .filter(t => this.formatter.isSustainNote(t))
      .map(t => ({ sequence: t.sequence, glyph: FormatterService.stopsSustain(t) ? Resources.usageStoppedGlyph : Resources.usageHandedOffGlyph, text: t.text,
        handover: FormatterService.stopsSustain(t) ? null : FormatterService.handoverOf(t) })));
  protected readonly endNotes: Signal<readonly string[]> = computed(() =>
    this.message().details.filter(t => this.formatter.isHandOffNote(t)).slice(0, 1).map(t => t.text));
  protected readonly steers: Signal<readonly Message[]> = computed(() => this.isPerson() ? [] : this.store.steersOf(this.message().id));
  protected readonly ownFlashStart: Signal<Date | null> = computed(() => Object.isNull(this.flashedSteerId()) ? this.flashStart() : null);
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
    const text = this.copyTextOf(this.message()).trim();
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
    const text = this.copyTextOf(this.message()).trim();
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
    const blocks = this.groupedBlocks();
    return this.isReadingRest() ? [new MessageSlot(Resources.readingRestSlot), ...blocks] : blocks;
  });
  private readonly lineOpens: Signal<ReadonlyMap<string, boolean>> = computed(() => {
    const choices = this.state().sentChoices();
    return new Map([...this.activitySegments().map((t): [string, boolean] => [this.runSlotOf(t.key), this.isRunOpen(t.key)]),
      ...this.sentMessages().map((t): [string, boolean] => [Resources.formatSentSlot(t.sequence), choices.get(t.sequence) ?? ChatDetails.otherChatsOpen()]),
      ...this.sentGroups().map((t): [string, boolean] => [Resources.formatSentGroupSlot(t.sequence), this.isSentGroupOpen(t)])]);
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
    const sent = this.sentMessages().some(t => Resources.formatSentSlot(t.sequence) === last.id)
      || this.sentGroups().some(t => Resources.formatSentGroupSlot(t.sequence) === last.id);
    return sent && !this.isGroupActive() && this.lineOpens().get(last.id) === false;
  });
  protected readonly hasFooter: Signal<boolean> = computed(() => this.holdsFooter()
    && (this.isSharing() || !this.endsFolded() || this.noteLines().length > 0));
  protected readonly endsWithoutFooter: Signal<boolean> = computed(() => !this.isPerson() && this.holdsFooter() && !this.hasFooter());
  protected readonly holdsToolsOnly: Signal<boolean> = computed(() => this.isSharing() && this.holdsTools() && !this.hasFooter());
  protected readonly rowEnd: Signal<string | null> = computed(() =>
    Object.isNull(this.replyRow()) && !this.hasFooter() && this.endsFolded() && this.noteLines().length === 0 ? Resources.foldedRowEnd : null);
  private readonly afterOpenSent: Signal<ReadonlySet<string>> = computed(() => {
    const lines = this.lineOpens();
    const sent = new Set(this.sentMessages().map(t => Resources.formatSentSlot(t.sequence)));
    const spaced = new Set<string>();
    let previous: string | null = null;
    for (const block of this.blocks()) {
      const id = block instanceof MessageSlot ? block.id : null;
      if (!Object.isNull(id) && !Object.isNull(previous) && sent.has(previous) && lines.get(previous) === true)
        spaced.add(id);
      previous = id;
    }
    return spaced;
  });
  protected readonly liveStepGap: Signal<string | null> = computed(() => {
    if (!this.listsLiveStep())
      return this.gapOf(Resources.liveStepSlot);
    return this.openStepEntries().length === 0 ? Resources.firstListedStepGap : Resources.listedStepGap;
  });
  private readonly copied: Signal<readonly Message[]> = computed(() =>
    this.holdsTools() ? this.ownSharers().map(t => this.clipped.withLoaded(t)) : [this.message()]);
  protected readonly areSlotsShown: WritableSignal<boolean> = signal(true);
  protected readonly copyText: Signal<string | null> = computed(() =>
    this.isOwnWords() || this.areOwnActive() ? null : this.copyTextsOf(this.copied()));
  protected readonly copySource: Signal<(() => Promise<string | null>) | null> = computed(() => {
    const messages = this.copied();
    return this.areOwnActive() || Object.isNull(this.readableBefore()) && !messages.some(t => this.partialsOf(t).length > 0) ? null : () => this.wholeCopyTextAsync();
  });
  protected readonly copyable: Signal<boolean> = computed(() => !this.isInLine() && this.isCopyable());
  private readonly isCopyable: Signal<boolean> = computed(() => {
    const text = this.copyText();
    return this.holdsTools() && !this.areOwnActive() && (Object.isNull(text) || !String.isNullOrWhitespace(text) || !Object.isNull(this.copySource()));
  });

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stepReveal.dispose();
      this.stopSlots();
      this.clipped.release(this);
      this.groupActivity?.forget(this.message().id);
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
      if (this.holdsFooter())
        untracked(() => expansion.fileParts.set(parts));
    });
    effect(() => {
      if (this.hasOutsideImage())
        untracked(() => void this.store.learnDataFolder());
    });
    effect(onCleanup => {
      const before = this.readableBefore();
      const rows = this.rows();
      const left = new AbortController();
      onCleanup(() => left.abort());
      if (!Object.isNull(before) && !Object.isNull(rows))
        untracked(() => void this.readEarlierAsync(rows, before, left.signal).catch(() => undefined));
    });
    effect(() => {
      const id = this.message().id;
      const isBlank = this.isBlank();
      untracked(() => this.groupActivity?.markBlank(id, isBlank));
    });
    effect(onCleanup => {
      const id = this.messageId();
      const release = untracked(() => this.groupActivity?.holdFold(id, this.fold));
      if (!Object.isUndefined(release))
        onCleanup(release);
    });
    effect(onCleanup => {
      const id = this.messageId();
      if (!this.isInLine())
        return;
      const release = untracked(() => this.groupActivity?.holdTools(id, new ReplyTools(this.isCopyable, this.copyText, this.copySource, this.stats, this.statsLabel)));
      if (!Object.isUndefined(release))
        onCleanup(release);
    });
    effect(() => {
      const choice = this.activityChoice()();
      if (!this.continued())
        this.state().activityChoice.set(choice);
      if (Object.isNull(this.groupChoice()))
        this.groupActivity?.dissolve(this.message().id);
    });
    effect(onCleanup => {
      const release = this.groupChoice()?.hold();
      if (!Object.isUndefined(release))
        onCleanup(release);
    });
    effect(() => {
      const id = this.message().id;
      const state = this.state();
      state.hasChanges;
      untracked(() => this.store.rememberMessageControls(id, state, this.message().chatId));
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
      this.holdsTools();
      this.copyable();
      this.statsLabel();
      this.shownStats();
      this.areOwnActive();
      const held = FooterFocus.heldIn(untracked(this.message).id, this.host);
      if (!Object.isNull(held))
        this.groupActivity?.lostFocus.set(held);
    });
    effect(onCleanup => {
      const groupActivity = this.groupActivity;
      const lost = groupActivity?.lostFocus() ?? null;
      if (Object.isNull(groupActivity) || Object.isNull(lost) || !this.holdsTools() || !this.ownSharers().some(t => t.id === lost.messageId))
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
      const isFolded = runs.length > 0 || this.fold().foldedKeys.has(step);
      untracked(() => {
        if (isFolded)
          this.chooseActivity(true);
        state.openRuns.update(t => runs.every(u => t.has(u)) ? t : new Set([...t, ...runs]));
        state.expansion.activity.update(t => t.has(step) ? t : new Set([...t, step]));
      });
    });
    effect(() => {
      const shown = this.approvalGroups().flatMap(t => t.ids);
      const pending = new Set(this.store.pendingApprovalsOf(this.message().id).map(t => t.id));
      untracked(() => this.keepApprovalFocus(shown.filter(t => pending.has(t)), shown));
    });
    effect(() => {
      const step = this.latestStep();
      const shown = this.fold().isLastTextOnly ? this.stepEntries().filter(() => this.isActivityOpen())
        : this.activitySegments().filter(t => this.isRunOpen(t.key)).flatMap(t => this.stepsIn(t));
      shown.forEach(t => this.shownSteps.add(String(t.detail.sequence)));
      const titles = new Map<string, string>();
      if (!Object.isNull(step))
        titles.set(String(step.sequence), step.title);
      this.stepReveal.follow(titles, this.shownSteps, this.isActive(), !this.motion.reduced());
      titles.forEach((_, key) => this.shownSteps.add(key));
      this.stepFrame.update(t => t + 1);
    });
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
      if (!this.isGroupActive() || !this.isShown())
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

  protected isSentGroupOpen(group: SentGroup): boolean {
    return this.openSentGroups().has(group);
  }

  protected chooseSentGroup(group: SentGroup, isOpen: boolean): void {
    this.state().sentGroupChoices.update(t => new Map([...t, ...group.messages.map((u): [number, boolean] => [u.sequence, isOpen])]));
  }

  protected gapOf(slot: string): string | null {
    return this.afterOpenSent().has(slot) ? Resources.openSentAttachedGap : null;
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

  protected async moveCommand(sequence: number, message: Message = this.message()): Promise<void> {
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
    this.openedLiveStep.set(this.isLiveStepOpen() ? null : sequence);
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
    return this.state().openRuns().has(key);
  }

  protected toggleRun(key: number): void {
    this.state().openRuns.update(t => t.has(key) ? new Set([...t].filter(u => u !== key)) : new Set([...t, key]));
  }

  protected isLiveRun(key: number): boolean {
    return this.segments().at(-1)?.key === key;
  }

  protected runSlotOf(key: number): string {
    return Resources.formatRunSlot(key);
  }

  protected stepsIn(segment: ReplySegment): readonly ActivityEntry[] {
    return segment.entries;
  }

  protected runSummaryOf(segment: ReplySegment): string {
    const entries = this.finishedEntriesOf(segment);
    const sent = this.formatter.sentOf(this.message(), entries);
    const only = sent.length === 0 && entries.length === 1 && this.activitySegments().length === 1 ? this.lastStepTitle() : null;
    return only ?? this.formatter.activitySummary(entries, null, sent, this.store.teammates());
  }

  private outsidePathOf(source: string): string | null {
    const rootPath = this.rootPath();
    return Object.isNull(rootPath) ? null : new WrittenImageReader().outsideMarkdownImagePathOf(source, rootPath, this.otherFolders());
  }

  private finishedEntriesOf(segment: ReplySegment): readonly ActivityEntry[] {
    const live = this.isLiveRun(segment.key) ? this.liveOwnStep() : null;
    const steps = this.stepsIn(segment);
    return Object.isNull(live) ? steps : steps.filter(t => t.detail.sequence !== live);
  }

  private opensStepsIn(message: Message): boolean {
    const emptyText = this.emptyTextIn(message);
    const segments = this.formatter.segments(message).filter(t => t.key !== emptyText);
    const activities = segments.filter(t => t.kind === SegmentKind.Activity);
    const folded = this.groupActivity?.foldOf(message.id)?.foldedKeys ?? this.formatter.foldedTextsIn(message, segments);
    const returned = SentMessage.returnedBy(message)?.sequence;
    return activities.some(t => t.entries.length > 0)
      || activities.length > 0 && segments.some(t => folded.has(t.key) && t.key !== returned);
  }

  protected runShell(run: ShellRun, site: string = Resources.runBodySite, message: Message = this.message()): void {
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
    ConversationActions.open(this.context, this.store, chat);
  }

  protected openWork(work: RunningWork): void {
    if (work.viewName === Resources.backgroundTasksViewName)
      this.tasks.askFor(this.message().chatId, this.workingMembers().map(t => t.id));
    this.context.showView(work.viewName);
  }

  protected cancel(): void {
    for (const reply of this.stoppable())
      void this.store.cancel(reply.id);
  }

  protected offersModelChoice(segment: ReplySegment): boolean {
    return !Object.isNull(segment.detail) && this.formatter.offersModelChoice(segment.detail);
  }

  protected newSessionOf(segment: ReplySegment): MessageDetail | null {
    const offered = !Object.isNull(segment.detail) && this.formatter.offersNewSession(segment.detail) && !this.store.isSessionSuperseded(this.message());
    return offered ? segment.detail : null;
  }

  protected startNewSession(detail: MessageDetail): void {
    const message = this.message();
    void this.store.resetSession(message.chatId, message.teammateId, this.formatter.failedSessionOf(detail));
  }

  protected usedUpNote(segment: ReplySegment): string | null {
    const provenance = this.message().provenance;
    const until = this.formatter.usedUpUntilOf(segment.detail);
    if (Object.isUndefined(until) || Object.isNull(provenance))
      return null;
    const provider = this.formatter.providerLine(provenance.requested.kind, this.store.providers().find(t => t.id === provenance.providerId), this.store.kinds());
    return Resources.formatUsedUpTurn(provider, this.usage.usedUpState(until));
  }

  protected chooseModel(): void {
    const message = this.message();
    const teammate = this.store.teammates().find(t => t.id === message.teammateId);
    if (Object.isUndefined(teammate)) {
      CommandTargetsService.of(this.context).openComposerSettings(message.chatId);
      return;
    }
    const dialog = this.dialogs.open(TeammateDialogComponent, ".nol-teamrun-teammate-name");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("teammate", teammate);
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected rewind(): void {
    const dialog = this.dialogs.open(RewindDialogComponent, ".nol-teamrun-confirm");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("message", this.message());
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  private chooseActivity(isOpen: boolean): void {
    this.activityChoice().set(isOpen);
    const head = this.head();
    if (Object.isNull(head))
      return;
    const controls = this.store.messageControlsOf(head.chatId, head.id) ?? new MessageControlState();
    controls.activityChoice.set(isOpen);
    this.store.rememberMessageControls(head.id, controls, head.chatId);
  }

  private backgroundWorkOf(messages: readonly Message[]): string | null {
    const spans: TimeSpan[] = [];
    for (const message of messages) {
      const tasks = this.tasks.commandsOf(message.chatId).filter(t => t.messageId === message.id);
      const ends = tasks.flatMap(t => Object.isNull(t.endedAt) ? [] : [Date.parse(t.endedAt)]);
      if (ends.length < tasks.length || this.formatter.backgroundAgentsOf(message).some(t => t.isRunning))
        return null;
      const last = Math.max(0, ...ends, this.formatter.backgroundEndOf(message) ?? 0);
      spans.push(...[message.endedAt].filter(t => !Object.isNull(t)).map(t => new TimeSpan(Date.parse(t), last)));
    }
    const total = TimeSpan.coveredBy(spans);
    return total >= Resources.backgroundEndedMinimum ? Resources.formatDuration(total) : null;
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

  private unshownTextOf(message: Message): number | null {
    return this.rows()?.isEmptyReply(message) === true || this.store.pendingApprovalsOf(message.id).length > 0 ? null : this.emptyTextIn(message);
  }

  private emptyTextIn(message: Message): number | null {
    return this.rows()?.leavesTextOut(message) === true ? this.formatter.emptyTextOf(message)?.sequence ?? null : null;
  }

  private replyBlocks(): readonly MessageBlock[] {
    const live = this.hasLiveLine() && (this.opensFoldedRun() ? this.isActive() : this.carriesLine()) ? [new MessageSlot(Resources.liveStepSlot)] : [];
    const activity = this.hasWorkLine() && !this.isWorkInFooter() ? [new MessageSlot(Resources.activitySlot)] : [];
    const working = [...activity, ...live];
    const opensSteps = this.listsLiveStep() || !this.isInLine() && this.hasActivity() && this.fold().isLastTextOnly && this.isActivityOpen();
    const steps = opensSteps ? [new MessageSlot(Resources.stepsSlot)] : [];
    const line = this.fold().isLastTextOnly && !this.worksBelow() ? working : [];
    const before = this.isActive() ? [] : steps;
    const after = this.fold().isLastTextOnly ? [] : working;
    const below = this.worksBelow() ? [...this.noteBlocks(), ...activity, ...this.isActive() ? steps : [], ...live] : [];
    return [...this.startBlocks(), ...line, ...before, ...this.contentParts(), ...after, ...this.endBlocks(), ...below];
  }

  private startBlocks(): readonly MessageBlock[] {
    const received = this.wakeReceived();
    const isInLine = this.isInLine() && !Object.isNull(received?.task ?? null);
    const wake = [...Object.isNull(received) || received.isChatReply() || this.isEmptyReply() || isInLine ? [] : [new MessageSlot(Resources.wakeReceivedSlot)],
      ...Object.isNull(this.wakeNote()) ? [] : [new MessageSlot(Resources.wakeNoteSlot)]];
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
      || block.id !== Resources.filesSlot && block.id !== Resources.clippedFilesSlot && block.id !== Resources.nothingSlot;
  }

  private contentParts(): readonly MessageBlock[] {
    const blocks: MessageBlock[] = [];
    const latest = this.timedSegments().at(-1)?.key ?? -1;
    const unplaced = new Set(this.approvalGroups().map(t => t.key));
    const approvalsAfter = (key: number): readonly MessageBlock[] => key !== latest && unplaced.delete(key) ? [new MessageSlot(this.approvalsSlotOf(key))] : [];
    blocks.push(...this.attachmentBlocks(), ...approvalsAfter(-1));
    for (const segment of this.segments())
      blocks.push(...this.steersBefore(segment.key), ...this.segmentBlocks(segment), ...approvalsAfter(segment.key));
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

  private groupedBlocks(): readonly MessageBlock[] {
    const groups = new Map(this.sentGroups().flatMap(t => t.messages.map((u): [string, SentGroup] => [Resources.formatSentSlot(u.sequence), t])));
    return this.ungroupedBlocks().flatMap(block => {
      const group = block instanceof MessageSlot ? groups.get(block.id) : undefined;
      if (!(block instanceof MessageSlot) || Object.isUndefined(group))
        return [block];
      const own = this.isSentGroupOpen(group) ? [block] : [];
      return block.id === Resources.formatSentSlot(group.sequence) ? [new MessageSlot(Resources.formatSentGroupSlot(group.sequence)), ...own] : own;
    });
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

  private segmentBlocks(segment: ReplySegment): readonly MessageBlock[] {
    if (segment.key === this.returned()?.sequence)
      return this.clippedBlocks(segment.requiredDetail);
    if (this.fold().foldedKeys.has(segment.key))
      return [];
    if (segment.kind === SegmentKind.Activity)
      return [...this.fold().isLastTextOnly || String.isNullOrWhitespace(this.runSummaryOf(segment)) ? [] : [new MessageSlot(this.runSlotOf(segment.key))],
        ...this.unsentMessages().filter(t => segment.entries.some(u => u.detail.sequence === t.sequence)).map(t => new MessageSlot(Resources.formatUnsentSlot(t.sequence)))];
    if (segment.detail?.kind === DetailKind.Error)
      return [new MessageSlot(this.errorSlotOf(segment)), ...this.clippedBlocks(segment.detail)];
    if (!Object.isNull(segment.detail) && this.formatter.isAnswer(segment.detail))
      return [new MessageText(this.linkedText(segment.key, segment.detail.text)), ...this.clippedBlocks(segment.detail)];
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
    const placeOf = (steer: Message): number | null => this.timedSegments().find(t => t.at > Date.parse(steer.createdAt))?.key ?? null;
    return this.steers().filter(t => placeOf(t) === key).map(t => new MessageSlot(Resources.formatSteerSlot(t.id)));
  }

  private static cardOf(read: Signal<LinkReference | null> | null): LinkCard | null {
    const reference = Object.isNull(read) ? null : read();
    return Object.isNull(reference) || Object.isNull(reference.state) ? null : new LinkCard(reference, reference.state);
  }

  private linkCardBlocks(): readonly MessageBlock[] {
    return Object.isNull(this.linkCard()) ? [] : [new MessageSlot(Resources.linkCardSlot)];
  }

  private ownBlocks(): readonly MessageBlock[] {
    return [...this.attachmentBlocks(), ...this.message().details.filter(t => t.kind === DetailKind.Text).flatMap(t => [new MessageText(t.text), ...this.clippedBlocks(t)])];
  }

  private copiedOf(message: Message): readonly MessageDetail[] {
    if (message.author === MessageAuthor.User)
      return message.details.filter(t => t.kind === DetailKind.Text);
    const emptyText = this.unshownTextOf(message);
    return this.formatter.answers(message).filter(t => t.sequence !== emptyText);
  }

  private copyTextOf(message: Message): string {
    return HistoryMessageComponent.joined(this.copiedOf(message).map(t => t.text));
  }

  private withOwn(messages: readonly Message[]): readonly Message[] {
    const message = this.message();
    return messages.map(t => t.id === message.id ? message : t);
  }

  private hasRow(message: Message): boolean {
    return message.author !== MessageAuthor.User && this.groupActivity?.isBlank(message.id) !== true && this.rows()?.isEmptyReply(message) !== true;
  }

  private hasNameRow(message: Message): boolean {
    return this.hasRow(message) && this.groups()?.continues(message) !== true && this.headerGroups()?.joinsRun(message) !== true;
  }

  private copyTextsOf(messages: readonly Message[]): string {
    return HistoryMessageComponent.joined(messages.map(t => this.copyTextOf(t)));
  }

  private partialsOf(message: Message): readonly number[] {
    return this.copiedOf(message).filter(t => t.isPartial).map(t => t.sequence);
  }

  private readEarlierAsync(rows: SourceRows, before: number, left: AbortSignal): Promise<void> {
    const start = Math.max(0, before - ProtocolResources.maximumPageSize, this.message().sequence - Resources.joinedRepliesReach);
    return rows.source.readEarlierAsync(start, before, left);
  }

  private async wholeCopyTextAsync(): Promise<string | null> {
    const rows = this.rows();
    const kept = new AbortController().signal;
    for (let before = this.readableBefore(), last = Infinity; !Object.isNull(rows) && !Object.isNull(before) && before < last; last = before, before = this.readableBefore())
      await this.readEarlierAsync(rows, before, kept).catch(() => undefined);
    const messages = this.copied();
    await Promise.all(messages.filter(t => this.partialsOf(t).length > 0).map(t => this.clipped.loadAsync(t, this.partialsOf(t))));
    const loaded = messages.map(t => this.clipped.withLoaded(t));
    return loaded.some(t => this.partialsOf(t).length > 0) || !Object.isNull(this.readableBefore()) ? null : this.copyTextsOf(loaded);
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
      : [...new Set(this.openFiles().filter(t => files.changes(t)).flatMap(t => this.clipped.changesLeftOf(files.reply, t)))];
  }

  private clippedBlocks(detail: MessageDetail): readonly MessageBlock[] {
    return Object.isUndefined(this.clippedNoteOf(detail)) ? [] : [new MessageSlot(this.clippedSlotOf(detail.sequence))];
  }

  private attachmentBlocks(): readonly MessageBlock[] {
    const files = this.message().attachments.filter(t => !t.isImage).map(t => new AttachmentBlock(t.path, t.name, t.size, t.mediaType, null, t.path));
    return this.attachedImages().length > 0 ? [new MessageSlot(Resources.attachedImagesSlot), ...files] : files;
  }

  private static joined(texts: readonly string[]): string {
    return texts.filter(t => !String.isNullOrWhitespace(t)).join(Resources.paragraphSeparator);
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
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
