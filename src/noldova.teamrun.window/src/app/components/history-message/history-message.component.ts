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
  viewChildren,
  type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AuthStatus, type Chat, DetailKind, type Message, type MessageDetail, MessageStatus, AbilityAnswer, ProviderAbility, type ReplyPlan, type Teammate,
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
  LinkReferenceCardComponent,
  type LinkMenuEvent,
  LinkOpenEvent,
  MarkdownLinkSchemes,
  MenuComponent,
  MenuItemComponent,
  MessageActionDirective,
  MessageComponent,
  MessageFooterEndDirective,
  MessageFooterPlacement,
  MessageImageDirective,
  MessageSlot,
  MessageSlotDirective,
  MessageTimeFormat,
  OverlayAlignment,
  OverlaySide,
  PopoverTriggerDirective,
  type ShellRun,
  ShellRunOutputDirective,
  type ShellRunState,
  ToolCallOutputState,
  ToolCallStatus,
  TooltipDirective,
  VirtualRowEndDirective
} from "@noldova/ui.components.angular";

import { ChatAction } from "../../enums/chat-action";
import { RunChoice } from "../../enums/run-choice";
import { SegmentKind } from "../../enums/segment-kind";
import { FooterFocus } from "../../models/footer-focus";
import type { HeaderGroups } from "../../models/header-groups";
import type { NameFolds } from "../../models/name-folds";
import { FileMenuTarget } from "../../models/file-menu-target";
import { FolderShowLabel } from "../../models/folder-show-label";
import type { ILightRowModel } from "../../interfaces/i-light-row-model";
import type { IRowReveal } from "../../interfaces/i-row-reveal";
import type { IShellRunAt } from "../../interfaces/i-shell-run-at";
import type { ActivityStep } from "../../models/activity-step";
import { PendingMoves } from "../../models/pending-moves";
import { DrawnRow } from "../../models/drawn-row";
import { PressedLine } from "../../models/pressed-line";
import { ScrollReveal } from "../../models/scroll-reveal";
import { StepPlace } from "../../models/step-place";
import { KeyedImage } from "../../models/keyed-image";
import { MarkdownImageSource } from "../../models/markdown-image-source";
import { NoteRows } from "../../models/note-rows";
import type { ReplyGroups } from "../../models/reply-groups";
import type { ReplyPart } from "../../models/reply-part";
import type { ReplySection } from "../../models/reply-section";
import type { ReplySegment } from "../../models/reply-segment";
import { OpenStats } from "../../models/open-stats";
import type { ReplyStats } from "../../models/reply-stats";
import type { RequestEntry } from "../../models/request-entry";
import { SentMessage } from "../../models/sent-message";
import type { SourceRows } from "../../models/source-rows";
import { TitleReveal } from "../../models/title-reveal";
import { WaitingNote } from "../../models/waiting-note";
import type { WakeReceived } from "../../models/wake-received";

import { Resources } from "../../../resources";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatFileReferences } from "../../services/chat-file-references";
import { ConversationActions } from "../../services/conversation-actions";
import { EngineResync } from "../../services/engine-resync";
import { ClippedContentService } from "../../services/clipped-content.service";
import { FormatterService } from "../../services/formatter.service";
import { LightRowsService } from "../../services/light-rows.service";
import { MotionPreferenceService } from "../../services/motion-preference.service";
import { PaintPacerService } from "../../services/paint-pacer.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { ViewedImage } from "../../models/viewed-image";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { RestorableBackup } from "../../services/restorable-backup";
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
import { ReplyLineComponent } from "../reply-line/reply-line.component";
import { ReplyStatsComponent } from "../reply-stats/reply-stats.component";
import { RequestCardComponent } from "../request-card/request-card.component";
import { RequestLineComponent } from "../request-line/request-line.component";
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
import { MessageRowRules } from "./message-row-rules";

@Component({
  selector: "nol-teamrun-history-message",
  imports: [
    FileBadgeComponent,
    ActivityBlockComponent, AloneImageDirective, ButtonComponent, ChipComponent, ContextMenuTriggerDirective, CutNamesDirective, EditedFilesComponent, IconButtonComponent, ImagePreviewComponent,
    InlineTerminalComponent, KeepsTabDirective, LinkReferenceCardComponent, MenuComponent, MenuItemComponent, MessageActionDirective, MessageComponent,
    MessageFooterEndDirective, MessageImageDirective, MessageSlotDirective, NgTemplateOutlet, RowStartDirective,
    PageCardComponent, PlanCardComponent, PopoverTriggerDirective, ReplyApprovalsComponent, ReplyLineComponent, ReplyStatsComponent, RequestCardComponent, RequestLineComponent, RunningWorkComponent, SentMessageComponent,
    ShellRunOutputDirective, StatsWidthDirective, TextClickDirective, TooltipDirective, UsageHandOffLineComponent, VirtualRowEndDirective, WaitingCountComponent, WaitingLineComponent,
    WakeLineComponent
  ],
  providers: [ImageViewerService.provider, BackgroundTaskStoreService.provider, ClippedContentService.provider, ReplyLinksService],
  host: {
    "[attr.data-message-id]": "rowKey()", "[class]": "rowClassNames()", "(focusin)": "followApproval()"
  },
  templateUrl: "./history-message.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../gutter-inset.css", "../fold-line.css", "../jump-mark.css",
    "../running-dot.css", "./history-message.component.css"]
})
export class HistoryMessageComponent extends MessageRowRules implements ILightRowModel, OnInit {
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly injector: Injector = inject(Injector);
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
  private readonly backup: RestorableBackup = new RestorableBackup(this.context);
  private readonly isDamaged: Signal<boolean> = computed(() => this.message().details.some(t => this.formatter.offersRestore(t)));
  protected readonly hasBackup: WritableSignal<boolean> = signal(false);
  protected readonly restoreProblem: WritableSignal<string | null> = signal(null);
  protected readonly isRestoreByKey: WritableSignal<boolean> = signal(false);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private backupSearches: number = 0;
  private shownApprovals: readonly string[] = [];
  private focusedApprovalId: string | null = null;
  private focusingApprovalId: string | null = null;
  private initialKeys: ReadonlySet<number> = new Set();
  private filePaths: readonly string[] = [];
  private hasBeenRendered: boolean = false;

  public readonly sourceMessage: InputSignal<Message> = input.required<Message>({ alias: "message" });
  public readonly joinedGroup: InputSignal<ReplyPart | null> = input<ReplyPart | null>(null);
  protected readonly groupBeforeSteer: Signal<ReplyPart | null> = computed(() => this.headerGroups()?.partBeforeSteer(this.sourceMessage()) ?? null);
  public readonly sectionFolds: InputSignal<NameFolds | null> = input<NameFolds | null>(null);
  public readonly section: InputSignal<ReplySection | null> = input<ReplySection | null>(null);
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
  public readonly ownerRows: InputSignal<SourceRows | null> = input<SourceRows | null>(null);
  public readonly replyRow: InputSignal<number | null> = input<number | null>(null);
  public readonly isReaderAtEnd: InputSignal<boolean> = input<boolean>(true);
  public readonly opensAtEnd: InputSignal<boolean> = input<boolean>(false);
  public readonly flashReady: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = MessageRowRules.linkSchemes;
  protected readonly beginsAtEnd: Signal<boolean> = linkedSignal<boolean, boolean>({
    source: () => this.opensAtEnd(),
    computation: (opensAtEnd, previous) => opensAtEnd || (previous?.value ?? false)
  });
  protected readonly rowClassNames: Signal<string> = computed(() => this.rowClasses().join(Resources.classSeparator));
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
  protected readonly planRunOutputs: Signal<ReadonlySet<number>> = computed(() => this.runBlocks().get(Resources.runPlanSite) ?? new Set());
  protected readonly planRunStates: Signal<ReadonlyMap<number, ShellRunState>> = computed(() => this.runStates().get(Resources.runPlanSite) ?? new Map());
  protected readonly drawsFooter: Signal<boolean> = computed(() => this.hasFooter() || this.holdsToolsOnly() || this.endsPart());
  protected readonly holdsStats: Signal<boolean> = computed(() => !Object.isNull(this.footerLabelled()) || !Object.isNull(this.footerStats()));
  protected readonly stopping: Signal<boolean> = computed(() => this.canStop() && this.stoppable().every(t => this.store.isCancelling(t.id)));
  protected readonly errorSegments: Signal<readonly ReplySegment[]> = computed(() => this.segments().filter(t => t.detail?.kind === DetailKind.Error));
  protected readonly stoppedErrors: Signal<ReadonlySet<MessageDetail | null>> = computed(() =>
    new Set(this.message().details.filter(t => t.kind === DetailKind.Error && FormatterService.stopsSustain(t))));
  protected readonly targetStep: Signal<number | null> = computed(() => this.revealsStep() ?? this.formatter.textStepOf(this.callSource(), this.revealsText()));
  protected readonly revealedStep: Signal<number | null> = computed(() => {
    const target = this.targetStep();
    return Object.isUndefined(this.currentPart()) || this.message().details.some(t => t.sequence === target) ? target : null;
  });
  protected readonly hasActivity: Signal<boolean> = computed(() => this.activitySegments().length > 0 && this.stepEntries().length > 0);
  private readonly wholeRuns: Signal<readonly number[]> = computed(() => [...this.singleSteps()].flatMap(([key, single]) => single.opensWhenCut && !single.opens ? [key] : []),
    { equal: (a, b) => a.join() === b.join() });
  private readonly isLiveTitleCut: WritableSignal<boolean> = signal(false);
  private readonly resizes: WritableSignal<number> = signal(0);
  protected readonly clippedChangesState: Signal<ToolCallOutputState> = computed(() => {
    const states = [...this.cardFiles().map(t => this.clipped.stateOf(t.reply.id, this.changesLeftOf(t))),
      ...this.cutReplies().map(t => this.store.hasUnreadRest(t.id) ? ToolCallOutputState.Failed : ToolCallOutputState.Loading)];
    return [ToolCallOutputState.Loading, ToolCallOutputState.Failed].find(t => states.includes(t)) ?? ToolCallOutputState.Idle;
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
  protected readonly plan: Signal<ReplyPlan | null> = computed(() => this.formatter.planOf(this.message(), this.callSource()));
  protected readonly ownsPlanFocus: Signal<boolean> = computed(() => {
    if (!this.revealsPlan())
      return false;
    const target = this.callSource().details.findLast(t => t.kind === DetailKind.Plan && !t.isNested);
    return !Object.isUndefined(target) && this.message().details.includes(target);
  });
  protected readonly ownFlashStart: Signal<Date | null> = computed(() =>
    Object.isNull(this.flashedSteerId()) && (!this.revealsPlan() || this.ownsPlanFocus())
      && (Object.isNull(this.targetStep()) || !Object.isNull(this.revealedStep())) ? this.flashStart() : null);
  protected readonly planSegment: Signal<ReplySegment | undefined> = computed(() => this.segments().find(t => t.kind === SegmentKind.Plan));
  protected readonly isPlanOpen: Signal<boolean> = computed(() => this.state().expansion.plan() ?? this.awaitsPlanApproval());
  protected readonly awaitsPlanApproval: Signal<boolean> = computed(() => this.store.awaitsPlanApproval(this.message()));
  protected readonly approvingPlan: WritableSignal<boolean> = signal(false);
  protected readonly movesCommands: Signal<boolean> = computed(() => this.formatter.isActive(this.callSource()) && this.movesCommandsOf(this.callSource()));
  protected readonly pendingMoves: WritableSignal<PendingMoves> = signal(new PendingMoves());
  protected readonly movingSteps: Signal<ReadonlySet<number>> = computed(() => this.pendingMoves().sequencesOf(this.message().id));
  protected readonly generatedImageEntries: Signal<readonly KeyedImage[]> = computed(() => {
    const entries: KeyedImage[] = [];
    this.generatedImages().forEach((image, key) => entries.push(new KeyedImage(key, image)));
    return entries;
  });
  protected readonly generatedImageList: Signal<readonly ViewedImage[]> = computed(() => [...this.generatedImages().values()]);
  private readonly statsTrigger: Signal<PopoverTriggerDirective | undefined> = viewChild<PopoverTriggerDirective>("statsTrigger");
  protected readonly statusKind: Signal<ChipKind> = computed(() => this.message().status === MessageStatus.Failed ? ChipKind.Failed : ChipKind.Status);
  protected readonly taskKind: ChipKind = ChipKind.Status;
  protected readonly teammates: Signal<readonly Teammate[]> = this.store.teammates;
  protected readonly groupHasSteps: Signal<boolean> = computed(() => !this.isPerson() && this.hasActivity());

  protected readonly isLeavingQueue: Signal<boolean> = computed(() => this.store.isCancelling(this.message().id));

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
  private readonly hasLiveSlot: Signal<boolean> = computed(() => this.areSlotsShown()
    && this.blocks().some(t => t instanceof MessageSlot && t.id === Resources.liveStepSlot));
  protected readonly showsLiveStep: Signal<boolean> = computed(() => this.hasLiveSlot() && this.hasStepLine());
  protected readonly holdsLiveLine: Signal<boolean> = computed(() => this.hasLiveSlot() && !this.hasStepLine());
  private readonly runSteps: Signal<readonly ActivityBlockComponent[]> = viewChildren<ActivityBlockComponent>("runSteps");
  protected readonly endsInClosedCall: Signal<boolean> = computed(() => {
    const last = this.blocks().at(-1);
    return this.activitySegments().slice(-1).some(t => last instanceof MessageSlot && last.id === this.runSlotOf(t.key) && this.isRunOpen(t.key))
      && this.runSteps().at(-1)?.endsInClosedCall() === true;
  });
  private readonly liveCardId: Signal<string> = computed(() => this.liveCardMessage().id);
  protected readonly liveRunBlocks: Signal<ReadonlyMap<string, ReadonlySet<number>>> = computed(() =>
    this.terminals?.inlineTerminals?.blocksOf(this.terminalOwner(), this.liveCardId()) ?? new Map());
  protected readonly liveRunStates: Signal<ReadonlyMap<string, ReadonlyMap<number, ShellRunState>>> = computed(() =>
    this.terminals?.inlineTerminals?.statesOf(this.terminalOwner(), this.liveCardId()) ?? new Map());
  protected readonly liveMovable: Signal<number | null> = computed(() => {
    const step = this.latestStep();
    const running = this.liveCardMessage();
    if (Object.isNull(step) || !this.movesCommandsOf(running) || this.liveStatus() !== ToolCallStatus.Running)
      return null;
    const detail = running.details.find(t => t.sequence === step.sequence);
    const movable = FormatterService.isMovable(detail);
    return movable ? step.sequence : null;
  });
  protected readonly activityLabel: Signal<string> = computed(() => this.labelOf(this.lineHead(), this.lineFollowers(), this.groupLive()));
  protected readonly endNotes: Signal<readonly string[]> = computed(() =>
    this.message().details.filter(t => this.formatter.isHandOffNote(t)).slice(0, 1).map(t => t.text));
  protected readonly isRestUnread: Signal<boolean> = computed(() => this.isReadingRest() && this.store.hasUnreadRest(this.message().id));
  protected readonly waitingOf: (note: Message) => WaitingNote | null = (note: Message): WaitingNote | null => WaitingNote.of(note);
  protected readonly steerReceivedOf: (steer: Message) => WakeReceived | null = (steer: Message): WakeReceived | null => FormatterService.startedElsewhereOf(steer);
  protected readonly noteOf: (note: Message) => MessageDetail | null = (note: Message): MessageDetail | null => NoteRows.noteOf(note);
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
  protected readonly copySource: Signal<(() => Promise<string | null>) | null> = computed(() => this.namesPart() ? this.tools.copySource() : null);

  public get element(): HTMLElement {
    return this.host;
  }

  public get isLaidOut(): boolean {
    return this.hasBeenRendered && this.host.isConnected;
  }

  public constructor() {
    super();
    const leaveLight = inject(LightRowsService, { optional: true })?.offer(this);
    afterNextRender(() => {
      this.hasBeenRendered = true;
    });
    inject(DestroyRef).onDestroy(() => {
      leaveLight?.();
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
      if (this.work().lastOfOwn().id !== this.message().id || Object.isNull(this.tools.readableBefore()))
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
        if (!isOnLine) {
          this.keepListedStep(step);
          state.liveStep.set(null);
        }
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
    effect(onCleanup => {
      if (!this.isDamaged())
        return;
      onCleanup(EngineResync.on(this.context, () => void this.findBackupAsync()));
      void this.findBackupAsync();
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
      if (!this.isWorkActive() || !this.isShown())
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

  protected stepTitleOf(step: ActivityStep): string {
    this.stepFrame();
    return this.stepReveal.shownOf(String(step.sequence), step.title);
  }

  protected areStepsEntering(): boolean {
    return !this.activitySegments().some(t => this.initialKeys.has(t.key));
  }

  protected unsentTextOf(unsent: SentMessage): string {
    return Resources.formatUnsentMessage(unsent.unsentTo(this.store.teammates(), this.message().teammateId));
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
    this.state().expansion.noteOpening(sequence, !this.isLiveStepOpen());
    const run = this.runStoodFor();
    if (!Object.isNull(run)) {
      this.keepPressedLine(`${Resources.formatListedStepSelector(sequence)} ${Resources.callRowSelector}`);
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

  protected toggleRequest(request: RequestEntry): void {
    this.steerRows()?.work.toggleEntry(request, []);
  }

  protected toggleActivity(): void {
    this.chooseActivity(!this.isActivityOpen());
  }

  protected toggleRun(key: number): void {
    const isOpen = !this.isRunOpen(key);
    const single = this.singleStepIn(key);
    this.state().chooseRun(key, isOpen ? RunChoice.Opened : RunChoice.Closed);
    if (!Object.isNull(single)) {
      this.state().expansion.noteOpening(single.sequence, isOpen);
      this.state().chooseStep(single.sequence, isOpen);
    }
  }

  protected liveHeadlineOf(step: ActivityStep): string | null {
    return this.isLiveTitleCut() ? null : step.title;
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
    this.links.showInFolder(target.path, this.message().chatId);
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.rootPath());
  }

  protected showChatPage(): void {
    this.links.showChatPage(this.message().chatId);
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

  protected offersRestore(segment: ReplySegment): boolean {
    return !Object.isNull(segment.detail) && this.formatter.offersRestore(segment.detail);
  }

  protected async restoreBackup(press: MouseEvent): Promise<void> {
    this.restoreProblem.set(null);
    this.isRestoreByKey.set(press.detail === 0);
    try {
      if (await this.backup.askAsync())
        return;
      this.hasBackup.set(false);
      this.restoreProblem.set(Resources.backupGoneText);
    }
    catch (error) {
      this.restoreProblem.set(error instanceof Error ? error.message : String(error));
    }
    afterNextRender(() => this.host.querySelectorAll<HTMLElement>(Resources.restoreProblemSelector).forEach(t => t.focus()), { injector: this.injector });
  }

  protected showProviders(): void {
    this.store.openProviders();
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

  private async findBackupAsync(): Promise<void> {
    const search = ++this.backupSearches;
    const isFound = await this.backup.existsAsync().catch(() => false);
    if (search !== this.backupSearches)
      return;
    this.hasBackup.set(isFound);
    if (isFound)
      this.restoreProblem.set(null);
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

  private keepPressedLine(next: string): void {
    const viewport = this.host.closest<HTMLElement>(Resources.listViewportSelector);
    const line = this.host.querySelector(Resources.liveToggleSelector);
    const rows = this.rowReveal;
    if (!Object.isNull(viewport) && !Object.isNull(line) && !Object.isNull(rows))
      new PressedLine(this.host, viewport, rows, line).keep(this.message().sequence, () => this.host.querySelector(next), this.injector);
  }

  private keepListedStep(step: number): void {
    const viewport = this.host.closest<HTMLElement>(Resources.listViewportSelector);
    const card = this.host.querySelector(Resources.liveStepCardSelector);
    const rows = this.rowReveal;
    if (Object.isNull(viewport) || Object.isNull(card) || rows?.isReaderAtEnd() !== false)
      return;
    const row = this.host.getBoundingClientRect().top;
    const view = viewport.getBoundingClientRect();
    const read = StepPlace.of(card, this.host).filter(t => row + t.top < view.bottom && row + t.bottom > view.top);
    if (read.length > 0)
      new DrawnRow(this.host, viewport, rows, this.injector).placeNext(rows.moves(), () => {
        const listed = [...this.host.querySelectorAll(Resources.formatListedStepSelector(step))].flatMap(t => StepPlace.of(t, this.host));
        read.forEach(t => listed.slice(0, 1).forEach(u => rows.placeAt(this.message().sequence, row - view.top + t.movedTo(u))));
      });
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

  private loadNewChanges(): void {
    for (const files of this.cardFiles())
      this.clipped.loadNew(files.reply, this.changesLeftOf(files));
  }
}
