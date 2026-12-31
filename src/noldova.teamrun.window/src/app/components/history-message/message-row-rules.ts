/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, inject, linkedSignal, type Signal, signal, untracked, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  ApprovalKind,
  ApprovalStatus,
  ContentClip,
  type Chat,
  DetailKind,
  type FileChangeSummary,
  type FileEdit,
  MentionResolver,
  type Message,
  type MessageAttachment,
  MessageAuthor,
  type MessageDetail,
  type MessageSender,
  MessageStatus,
  type Page,
  type PermissionPayload,
  type ReplyPlan,
  Resources as ProtocolResources,
  TeammateMention,
  type WorkCheck,
  WrittenImageReader
} from "@noldova/teamrun.protocol";
import {
  type ILinkReferenceSource,
  type LinkReference,
  MarkdownLinkSchemes,
  type MentionCandidate,
  MessageAuthor as Author,
  type MessageBlock,
  MessageBlockKind,
  MessageLayout,
  MessageSlot,
  MessageStatus as Status,
  MessageText,
  OverlaySide,
  type ShellRunState,
  type ToolCall,
  ToolCallOutputState,
  ToolCallStatus
} from "@noldova/ui.components.angular";
import { MarkdownLightTextOptions } from "@noldova/ui.components.angular/markdown";

import { ReplyActivity } from "../../enums/reply-activity";
import { SegmentKind } from "../../enums/segment-kind";
import { ActivityEntry } from "../../models/activity-entry";
import { ApprovalGroup } from "../../models/approval-group";
import type { HeaderGroups } from "../../models/header-groups";
import type { NameFolds } from "../../models/name-folds";
import { MessageHeaders } from "../../models/message-headers";
import { CardFile } from "../../models/card-file";
import { EditedFilesSummary } from "../../models/edited-files-summary";
import { JoinedFileEdit } from "../../models/joined-file-edit";
import type { ReplyExpansion } from "../../models/reply-expansion";
import type { ReplyFiles } from "../../models/reply-files";
import { LightRowLook } from "../../models/light-row-look";
import { LineHold } from "../../models/line-hold";
import { LinePlace } from "../../models/line-place";
import { LiveRun } from "../../models/live-run";
import { LinkCard } from "../../models/link-card";
import type { ActivityStep } from "../../models/activity-step";
import { RowBody } from "../../models/row-body";
import { RowClass } from "../../models/row-class";
import { ChatIds } from "../../models/chat-ids";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import { KeyedMissingImage } from "../../models/keyed-missing-image";
import { MessageControlState } from "../../models/message-control-state";
import { NoteRows } from "../../models/note-rows";
import { OrganizationPlace } from "../../models/organization-place";
import { PartWork } from "../../models/part-work";
import type { ModelCatalog } from "../../models/model-catalog";
import { ReplyFold } from "../../models/reply-fold";
import { RequestEntry } from "../../models/request-entry";
import { TimedSlot } from "../../models/timed-slot";
import { ReplyFoldSource } from "../../models/reply-fold-source";
import type { ReplyGroups } from "../../models/reply-groups";
import type { ReplySegment } from "../../models/reply-segment";
import { LabelledStats } from "../../models/labelled-stats";
import { OpenFilePart } from "../../models/open-file-part";
import { OpenStats } from "../../models/open-stats";
import type { ReplyStats } from "../../models/reply-stats";
import { RowModels } from "../../models/row-models";
import { RunWords } from "../../models/run-words";
import { SentMessage } from "../../models/sent-message";
import { SingleStep } from "../../models/single-step";
import type { SourceRows } from "../../models/source-rows";
import type { StepRoster } from "../../models/step-roster";
import type { SustainNote } from "../../models/sustain-note";
import { TimedSegment } from "../../models/timed-segment";
import type { WaitingEntry } from "../../models/waiting-entry";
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
import { ClippedContentService } from "../../services/clipped-content.service";
import { ClockService } from "../../services/clock.service";
import { FormatterService } from "../../services/formatter.service";
import { GroupActivityService } from "../../services/group-activity.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { ReplyPart } from "../../models/reply-part";
import { ReplySection } from "../../models/reply-section";
import { ReplyTools } from "../../models/reply-tools";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { TimeFormatService } from "../../services/time-format.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { WorkCheckStoreService } from "../../services/work-check-store.service";
import { ViewedImage } from "../../models/viewed-image";
import { PageCardComponent } from "../pages/page-card/page-card.component";

export abstract class MessageRowRules {
  protected static readonly linkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);

  public abstract readonly sourceMessage: Signal<Message>;
  public abstract readonly joinedGroup: Signal<ReplyPart | null>;
  public abstract readonly sectionFolds: Signal<NameFolds | null>;
  public abstract readonly section: Signal<ReplySection | null>;
  public abstract readonly groups: Signal<ReplyGroups | null>;
  public abstract readonly headerGroups: Signal<HeaderGroups | null>;
  public abstract readonly nameFolds: Signal<NameFolds | null>;
  public abstract readonly rows: Signal<SourceRows | null>;
  public abstract readonly ownerRows: Signal<SourceRows | null>;
  public abstract readonly noteRows: Signal<NoteRows | null>;
  public abstract readonly flashStart: Signal<Date | null>;
  public abstract readonly flashedSteerId: Signal<string | null>;
  public abstract readonly replyRow: Signal<number | null>;
  public abstract readonly isReaderAtEnd: Signal<boolean>;

  protected readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  protected readonly formatter: FormatterService = inject(FormatterService);
  private readonly runWords: RunWords = new RunWords(this.formatter);
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);
  protected readonly groupActivity: GroupActivityService | null = inject(GroupActivityService, { optional: true });
  protected readonly checks: WorkCheckStoreService = WorkCheckStoreService.of(this.context);
  protected readonly clock: ClockService = inject(ClockService);
  protected readonly clipped: ClippedContentService = inject(ClippedContentService);
  protected readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  protected readonly terminals: ChatTerminals | null = ChatTerminals.of(this.context);
  protected readonly written: TimeFormatService = inject(TimeFormatService);
  protected readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly headers: MessageHeaders = new MessageHeaders(this.store, this.formatter, this.tasks);
  private readonly chatIds: Map<number, ChatIds> = new Map();
  protected readonly now: WritableSignal<number> = signal(this.clock.now());
  protected readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;
  private readonly startsJoined: Signal<boolean> = computed(() => !Object.isNull(this.joinedGroup()));
  private readonly sections: Signal<readonly ReplySection[]> = computed(() => {
    const source = this.sourceMessage();
    const steers = Object.isNull(this.section()) && source.author === MessageAuthor.Provider ? this.store.steersOf(source.id) : [];
    return steers.length === 0 ? [] : ReplySection.of(source, steers);
  });
  protected readonly earlierSections: Signal<readonly ReplySection[]> = computed(() => this.sections().slice(0, -1));
  protected readonly currentPart: Signal<ReplySection | undefined> = computed(() => this.section() ?? this.sections().at(-1));
  protected readonly callSource: Signal<Message> = computed(() => this.currentPart()?.source ?? this.message());
  public readonly message: Signal<Message> = computed(() => this.sections().at(-1)?.reply ?? this.sourceMessage());
  protected readonly controlKey: Signal<string> = computed(() => this.currentPart()?.key ?? this.message().id);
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
  private readonly messageId: Signal<string> = computed(() => this.message().id);
  protected readonly terminalOwner: Signal<string> = computed(() => ChatTerminals.ownerFor(this.message().chatId));
  protected readonly runBlocks: Signal<ReadonlyMap<string, ReadonlySet<number>>> = computed(() =>
    this.terminals?.inlineTerminals?.blocksOf(this.terminalOwner(), this.messageId()) ?? new Map());
  protected readonly bodySite: Signal<string> = computed(() => {
    const preceding = this.currentPart()?.preceding;
    return Object.isNullOrUndefined(preceding) ? Resources.runBodySite : Resources.formatSteerSlot(preceding.id);
  });
  protected readonly bodyRunOutputs: Signal<ReadonlySet<number>> = computed(() => this.runBlocks().get(this.bodySite()) ?? new Set());
  protected readonly runStates: Signal<ReadonlyMap<string, ReadonlyMap<number, ShellRunState>>> = computed(() =>
    this.terminals?.inlineTerminals?.statesOf(this.terminalOwner(), this.messageId()) ?? new Map());
  protected readonly bodyRunStates: Signal<ReadonlyMap<number, ShellRunState>> = computed(() => this.runStates().get(this.bodySite()) ?? new Map());
  protected readonly isActive: Signal<boolean> = computed(() => this.formatter.isActive(this.message()));
  protected readonly groupLive: Signal<Message | null> = computed(() => {
    return this.work().live();
  });
  private readonly shownWorkers: Signal<readonly Message[]> = computed(() =>
    this.hasNameWork() ? this.nameMembers() : this.hasWorkLine() ? this.working() : []);
  protected readonly isWorkActive: Signal<boolean> = computed(() => this.shownWorkers().some(t => this.formatter.isActive(t)));
  protected readonly isWorkWaiting: Signal<boolean> = computed(() => !Object.isNull(this.formatter.askingIn(this.shownWorkers())));
  protected readonly showsWorkDot: Signal<boolean> = computed(() => this.isWorkActive()
    && (this.isWorkWaiting() || !this.hasStepDot() && !this.shownWorkers().some(t => this.groupActivity?.hasStepDot(t.id) === true)));
  protected readonly stoppable: Signal<readonly Message[]> = computed(() => {
    if (!Object.isNull(this.section()))
      return [];
    const reply = this.sourceMessage();
    const workers = this.shownWorkers().filter(t => !this.isJoinedStart(t));
    if (this.earlierSections().length === 0)
      return this.formatter.stoppableOf(workers);
    return this.formatter.stoppableOf(workers.length === 0 ? [reply] : workers.map(t => t.id === reply.id ? reply : t));
  });
  protected readonly canStop: Signal<boolean> = computed(() => this.stoppable().length > 0);
  private readonly isStopAsked: Signal<boolean> = computed(() => this.stoppable().some(t => this.store.isCancelling(t.id)));
  protected readonly isAsking: Signal<boolean> = computed(() => this.headers.isAsking(this.message()));
  protected readonly askers: Signal<ReadonlySet<string | null> | null> = computed(() => this.headers.askersOf(this.message()));
  protected readonly asked: Signal<readonly PermissionPayload[]> = computed(() => this.headers.askedOf(this.message()));
  protected readonly segments: Signal<readonly ReplySegment[]> = computed(() => this.isPerson() ? []
    : this.formatter.segments(this.message()).filter(t => t.key !== this.emptyText()));
  protected readonly activitySegments: Signal<readonly ReplySegment[]> = computed(() => this.segments().filter(t => t.kind === SegmentKind.Activity));
  protected readonly isInLine: Signal<boolean> = computed(() => Object.isNull(this.replyRow()) && !Object.isNull(this.rows()?.work.lineWith(this.message()) ?? null));
  private readonly isListedInLine: Signal<boolean> = computed(() => this.isInLine() && this.isFolded());
  protected readonly returned: Signal<SentMessage | null> = computed(() => SentMessage.returnedBy(this.message()));
  protected readonly sentMessages: Signal<readonly SentMessage[]> = computed(() => {
    const returned = this.returned();
    return Object.isNull(returned) || this.isListedInLine() ? [] : [returned];
  });
  protected readonly unsentMessages: Signal<readonly SentMessage[]> = computed(() =>
    this.formatter.isActive(this.callSource()) ? [] : this.formatter.unsentOf(this.callSource(), this.activitySegments().flatMap(t => t.entries), this.store.teammates()));
  protected readonly timedSegments: Signal<readonly TimedSegment[]> = computed(() => this.segments().flatMap(t =>
    (Object.isNull(t.detail) ? t.entries.map(u => u.detail) : [t.detail]).slice(0, 1).map(u => new TimedSegment(t.key, Date.parse(u.createdAt)))));
  protected readonly isActivityOpen: Signal<boolean> = computed(() => {
    const section = this.section();
    const owner = this.sectionFolds();
    if (!Object.isNull(section) && !Object.isNull(owner))
      return owner.isSectionOpen(section.key);
    const folds = this.nameFolds();
    return Object.isNull(folds) ? this.state().activityChoice() === true : folds.isOpen(this.message());
  });
  protected readonly foldable: Signal<ReplyFold> = computed(() => {
    const part = this.currentPart();
    return this.formatter.foldOf(this.message(), this.segments(), part?.prompts ?? []);
  });
  protected readonly fold: Signal<ReplyFold> = linkedSignal<ReplyFoldSource, ReplyFold>({
    source: () => new ReplyFoldSource(this.message().id, this.foldable(), this.isReaderAtEnd(), this.segments().at(-1)?.key ?? -1),
    computation: (source, previous) => source.isReaderAtEnd || Object.isUndefined(previous) || previous.source.id !== source.id
      || previous.source.fold.isLastTextOnly !== source.fold.isLastTextOnly ? source.fold
      : previous.value.withNewFolds(source.fold, previous.source.lastKey)
  });
  protected readonly isFolded: Signal<boolean> = computed(() => this.fold().isLastTextOnly && !this.isActivityOpen());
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
  protected readonly singleSteps: Signal<ReadonlyMap<number, SingleStep>> = computed(() => new Map(this.activitySegments().flatMap(t =>
    this.singleStepsOf(t).map(single => [t.key, single] as const))));
  protected readonly cutRuns: WritableSignal<ReadonlySet<number>> = signal(new Set(), { equal: (a, b) => [...a].join() === [...b].join() });
  protected readonly cutTitles: WritableSignal<ReadonlySet<number>> = signal(new Set(), { equal: (a, b) => [...a].join() === [...b].join() });
  protected readonly openTitles: Signal<readonly number[]> = computed(() => [...this.singleSteps()].flatMap(([key, single]) =>
    single.opensWhenCut && this.isShownOpen(key) ? [key] : []), { equal: (a, b) => a.join() === b.join() });
  private readonly liveRunSteps: Signal<readonly ActivityEntry[]> = linkedSignal<LiveRun, readonly ActivityEntry[]>({
    source: () => {
      const last = this.segments().at(-1);
      const key = last?.key ?? null;
      const live = this.liveOwnStep();
      const isOnLine = !Object.isNull(live) && (this.formatter.isStepRunning(this.message(), live)
        || this.carriesLine() && !this.formatter.stepOf(live, this.rootPath()).isFailed);
      return new LiveRun(this.message().id, key, last?.entries ?? [], isOnLine ? live.detail.sequence : null,
        !Object.isNull(key) && this.state().isRunOpen(key, ChatDetails.openFailedSteps()));
    },
    computation: (run, previous) => run.stepsAfter(previous?.source ?? null, previous?.value ?? []),
    equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index])
  });
  private readonly listsWholeLiveRun: Signal<boolean> = computed(() => {
    const last = this.segments().at(-1);

    return last?.kind === SegmentKind.Activity && last.entries.length > 1 && this.liveRunSteps().length === last.entries.length
      && this.state().isRunOpen(last.key, ChatDetails.openFailedSteps());
  });
  private readonly allowsLiveLine: Signal<boolean> = computed(() => {
    const running = this.runningMember();
    return !this.isInLine() && !Object.isNull(running) && this.active().some(t => t.id === running.id) && ChatDetails.liveStep();
  });
  private readonly hasLiveLine: Signal<boolean> = computed(() => this.allowsLiveLine()
    && (this.isFolded() || !(this.runningMember() === this.message() && this.listsWholeLiveRun())));
  protected readonly holdsLine: Signal<boolean> = linkedSignal<LineHold, boolean>({
    source: () => {
      const last = this.segments().at(-1);
      const key = last?.kind === SegmentKind.Activity ? last.key : null;
      const canStand = !Object.isNull(key) && !this.isFolded() && this.carriesLine();
      return new LineHold(this.message().id, key, canStand && this.runningMember() === this.message() && this.hasLiveLine() && this.liveRunSteps().length > 0,
        canStand && !this.isActive() && !this.state().isRunOpen(key, ChatDetails.openFailedSteps()));
    },
    computation: (hold, previous) => hold.isShown || !Object.isUndefined(previous) && previous.value && hold.follows(previous.source)
  });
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
  protected readonly otherReplies: Signal<readonly Message[]> = computed(() => {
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
  protected readonly cardFiles: Signal<readonly ReplyFiles[]> = computed(() => {
    if (!this.holdsFiles())
      return [];
    const files = this.startsJoined() ? this.otherFiles() : [...this.otherFiles(), this.ownFiles()];
    return files.toSorted((a, b) => a.reply.sequence - b.reply.sequence);
  });
  private readonly cardRows: Signal<readonly CardFile[]> = computed(() =>
    CardFile.of(this.cardFiles().map(t => t.files), this.cardFiles().map(t => t.reply.id)));
  protected readonly edits: Signal<readonly (FileEdit | FileChangeSummary)[]> = computed(() => this.cardRows().map(t => t.edit));
  protected readonly checkedReply: Signal<Message | undefined> = computed(() => {
    const replies = this.cardFiles().filter(t => t.hasChanges).map(t => t.reply);
    if (replies.some(t => Object.isNull(t.endedAt) || Object.isNull(t.teammateId)))
      return undefined;
    return replies.find(t => !Object.isNull(this.checks.checkOf(t.chatId, t.id))) ?? replies.at(0);
  });
  protected readonly checkedWork: Signal<WorkCheck | null> = computed(() => {
    const checked = this.checkedReply();
    return Object.isUndefined(checked) ? null : this.checks.checkOf(checked.chatId, checked.id);
  });
  protected readonly checkLook: Signal<string | null> = computed(() => {
    const work = this.checkedWork();
    return Object.isNull(work) ? null
      : this.checks.lookOf(work, this.store.teammate(work.checkerId)?.name ?? null, this.store.teammateColor(work.checkerId));
  });
  protected readonly filesExpansion: Signal<ReplyExpansion> = computed(() => {
    const own = this.state().expansion;
    return this.otherReplies().map(t => this.store.messageControlsOf(t.chatId, this.keyOf(t))?.expansion).find(t => t?.hasFileChanges === true) ?? own;
  });
  protected readonly openFiles: Signal<readonly CardFile[]> = computed(() => {
    const expansion = this.filesExpansion();
    const open = expansion.fileList() ? expansion.openOf(this.edits()) : [];
    return this.cardRows().filter(t => open.includes(t.edit));
  });
  protected readonly openParts: Signal<readonly OpenFilePart[]> = linkedSignal<readonly OpenFilePart[], readonly OpenFilePart[]>({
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
  protected readonly cutReplies: Signal<readonly Message[]> = computed(() =>
    this.otherFiles().filter(t => t.reply.hasEarlierDetails && this.openFiles().some(file => file.pathsIn(t).length > 0)).map(t => t.reply));
  private readonly chatId: Signal<string> = computed(() => this.message().chatId);
  protected readonly rootPath: Signal<string | null> = computed(() => this.store.folderOf(this.chatId()));
  private readonly linkRootPath: Signal<string | null> = computed(() => this.isPerson() ? null : this.rootPath());
  private readonly fileReferences: Signal<ILinkReferenceSource | null> = ChatFileReferences.of(this.store, this.chatId, this.linkRootPath, this.isActive);
  protected readonly references: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.rootPath, this.fileReferences);
  protected readonly rowBody: Signal<RowBody> = computed(() => new RowBody(this.chatTitleOf, this.references()));
  protected readonly linkCard: Signal<LinkCard | null> = computed(() => MessageRowRules.cardOf(this.onlyLinkRead()));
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
  protected readonly folderLinks: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly attachedImages: Signal<readonly ViewedImage[]> = computed(() => {
    const message = this.message();
    return message.attachments.filter(t => t.isImage).map(t => ViewedImage.of(message.chatId, t));
  });
  protected readonly author: Signal<Author> = computed(() => this.headers.authorOf(this.message()));
  protected readonly rowKey: Signal<string> = computed(() => {
    const end = this.section()?.end;
    return Object.isNullOrUndefined(end) ? this.message().id : Resources.formatSteerSlot(end.id);
  });
  protected readonly messageTime: Signal<string> = computed(() => TimeFormatService.messageTime(this.message()));
  protected readonly time: Signal<Date> = computed(() => new Date(this.messageTime()));
  protected readonly timeTooltipSide: Signal<OverlaySide> = computed(() =>
    this.rows()?.work.isAfterRun(this.message()) === true ? OverlaySide.below : OverlaySide.above);
  protected readonly catalog: Signal<ModelCatalog | undefined> = computed(() => this.store.loadedCatalogOf(this.message()));
  protected readonly authorDescription: Signal<string | null> = computed(() => this.isPerson() ? null
    : this.formatter.authorDescription(this.message(), this.store.kinds(), this.catalog()));
  protected readonly keptStats: Signal<OpenStats | null> = computed(() => {
    if (!Object.isNull(this.section()))
      return null;
    const open = this.groupActivity?.openStats() ?? null;
    return !Object.isNull(open) && this.namesPart() && this.sharers().some(t => t.id === open.openedId && !this.isJoinedStart(t)) ? open : null;
  });
  protected readonly shownStats: Signal<ReplyStats | null> = computed(() =>
    (this.namesPart() && Object.isNull(this.section()) ? this.tools.stats() : null) ?? this.keptStats()?.stats ?? null);
  protected readonly statsLabel: Signal<string | null> = computed(() => ReplyTools.labelOf(this.shownStats()));
  protected readonly labelledStats: Signal<LabelledStats | null> = computed(() => {
    const stats = this.shownStats();
    const label = this.statsLabel();
    return Object.isNull(stats) || Object.isNull(label) ? null : new LabelledStats(label, stats);
  });
  protected readonly footerStats: Signal<ReplyStats | null> = computed(() => this.shownStats());
  protected readonly footerLabelled: Signal<LabelledStats | null> = computed(() => this.labelledStats());
  protected readonly statusLabel: Signal<string | null> = computed(() => this.headers.statusLabelOf(this.message()));
  protected readonly isOutside: Signal<boolean> = computed(() => this.message().sender?.outside === true);
  protected readonly isUrgent: Signal<boolean> = computed(() => FormatterService.isUrgent(this.message()));
  protected readonly workingMembers: Signal<readonly Message[]> = computed(() =>
    this.isPerson() || this.continued() ? [] : this.withOwn(this.headerGroups()?.countedAt(this.message()) ?? [this.message(), ...this.followers()]));
  protected readonly joinedStart: Signal<ReplySection | undefined> = computed(() => this.part().joinedStart);
  private readonly runningWork: Signal<readonly string[]> = computed(() =>
    this.headers.runningWorkOf(this.workingMembers(), this.currentPart(), this.joinedStart()).map(t => t.label));
  protected readonly hasRunningWork: Signal<boolean> = computed(() => this.runningWork().length > 0);
  private readonly mentionCandidates: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() => {
    const candidates = this.mentionCandidates();
    const message = this.message();
    if (message.author === MessageAuthor.User && Object.isNull(message.sender))
      return candidates;
    const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.lineSeparator);
    const named = new Set(MentionResolver.resolveTeammateText(text, candidates.map(t => new TeammateMention(t.id, t.name))).map(t => t.teammateId));
    return candidates.filter(t => named.has(t.id) && t.id !== message.sender?.teammateId);
  }, { equal: (a, b) => a.length === b.length && a.every((t, i) => t === b[i]) });
  protected readonly status: Signal<Status> = computed(() => MessageRowRules.statusOf(this.message().status));
  protected readonly continued: Signal<boolean> = computed(() => this.groups()?.continues(this.message()) === true);
  protected readonly isEmptyReply: Signal<boolean> = computed(() => this.rows()?.isEmptyReply(this.message()) === true);
  private readonly emptyText: Signal<number | null> = computed(() => this.tools.unshownTextOf(this.message()));
  protected readonly grouped: Signal<boolean> = computed(() => this.startsJoined() || this.isEmptyReply() || this.work().joins(this.message()));
  private readonly hasOwnHeader: Signal<boolean> = computed(() => !Object.isNull(this.statusLabel()) || this.hasRunningWork() || this.isOutside() || this.isUrgent());
  protected readonly part: Signal<ReplyPart> = computed(() =>
    this.headerGroups()?.partOf(this.message()) ?? new ReplyPart([this.message()], [this.message()]), { equal: (a, b) => a.equals(b) });
  protected readonly sharers: Signal<readonly Message[]> = computed(() => this.withOwn(this.part().members),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  protected readonly tools: ReplyTools = new ReplyTools(this.part, computed(() => this.rows()), this.sharers);
  private readonly isSharing: Signal<boolean> = computed(() => this.sharers().length > 1);
  private readonly models: Signal<RowModels> = computed(() =>
    new RowModels(this.formatter, this.rows(), this.groups(), this.headerGroups(), this.nameFolds(), this.groupActivity));
  protected readonly work: Signal<PartWork> = computed(() => {
    const models = this.models();
    const part = this.part();
    const shared = models.activity?.workOf(part, () => new PartWork(models, part, part.members, part.workers, null));
    return shared?.isFor(this.message()) === true ? shared : new PartWork(models, part, this.sharers(), this.withOwn(part.workers), this.message());
  });
  private readonly working: Signal<readonly Message[]> = computed(() => this.work().working());
  private readonly active: Signal<readonly Message[]> = computed(() => this.work().active());
  private readonly lastShown: Signal<Message> = computed(() => this.work().lastShown());
  protected readonly holdsFiles: Signal<boolean> = computed(() => Object.isNull(this.section())
    ? this.holdsFooter() : this.startsJoined() && this.work().hasVisibleDetails(this.message()));
  protected readonly holdsFooter: Signal<boolean> = computed(() => this.lastShown().id === this.message().id);
  private readonly holdsTools: Signal<boolean> = computed(() =>
    this.part().first.id === this.message().id);
  protected readonly namesPart: Signal<boolean> = computed(() => !this.startsJoined() && this.part().isNamedBy(this.message()));
  protected readonly followsText: Signal<boolean> = computed(() => this.startsJoined() || !this.part().isNamedBy(this.message()));
  protected readonly isFollowed: Signal<boolean> = computed(() => this.isSharing() && !this.holdsFooter());
  protected readonly followers: Signal<readonly Message[]> = computed(() => this.groups()?.followersOf(this.message()) ?? []);
  protected readonly groupHasActivity: Signal<boolean> = computed(() => !this.isPerson() && this.work().hasActivity());
  private readonly carriesLine: Signal<boolean> = computed(() => this.isFolded()
    ? this.lineRow().id === this.message().id : this.lineCarrier().id === this.message().id);
  protected readonly lineCarrier: Signal<Message> = computed(() => this.work().namedRunner() ?? this.lastShown());
  protected readonly waitsForTurn: Signal<boolean> = computed(() => !this.isPerson() && this.formatter.isWaitingForTurn(this.message()));
  protected readonly waiting: Signal<readonly WaitingEntry[]> = computed(() =>
    this.part().isUnderLine ? [] : this.rows()?.work.waitingOn(this.shownWorkers()) ?? []);
  private readonly nameMembers: Signal<readonly Message[]> = computed(() => this.work().workersFrom(this.message()),
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly nameLive: Signal<Message | null> = computed(() => {
    const members = this.nameMembers();
    return this.formatter.liveOf(members.reduce(first => first), members.slice(1));
  });
  private readonly nameHasActivity: Signal<boolean> = computed(() =>
    this.nameMembers().some(t => this.formatter.segments(t).some(u => u.kind === SegmentKind.Activity)));
  protected readonly hasNameWork: Signal<boolean> = computed(() => !this.startsJoined() && !this.isPerson() && !this.isInLine() && Object.isNull(this.replyRow()) && this.work().startsRow(this.message())
    && !this.waitsForTurn() && (this.nameHasActivity() || this.nameOpens() || this.nameRequests().length > 0
      || this.message().author === MessageAuthor.Provider && (Object.isNull(this.message().startedAt) || !Object.isNull(this.nameLive()))));
  protected readonly isNameActive: Signal<boolean> = computed(() => !this.isInLine() && !Object.isNull(this.nameLive()));
  private readonly nameCounts: Signal<readonly string[]> = computed(() => {
    const owner = this.sectionFolds() ?? this.nameFolds();
    return this.fold().isLastTextOnly ? owner?.countsOf(this.message(), this.part()) ?? [] : [];
  });
  protected readonly requests: Signal<readonly RequestEntry[]> = computed(() => this.isPerson() ? [] : this.requestsOf(this.message()));
  private readonly nameRequests: Signal<string> = computed(() => {
    const folded = this.fold().isLastTextOnly ? (this.sectionFolds() ?? this.nameFolds())?.requestsIn(this.part()) ?? [] : [];
    return RequestEntry.tallyOf([...folded, ...this.nameMembers().flatMap(t => this.requestsOf(t))]);
  });
  protected readonly nameOpens: Signal<boolean> = computed(() => this.fold().isLastTextOnly
    && (this.nameHasActivity() || this.nameCounts().length > 0 || this.nameRequests().length > 0 || !Object.isNull(this.section()) && this.fold().foldedKeys.size > 0
      || this.nameFolds()?.holdsMore(this.message()) === true));
  protected readonly nameWorked: Signal<string> = computed(() => {
    const members = this.nameMembers();
    return this.labelOf(members.reduce(first => first), members.slice(1), this.nameLive());
  });
  protected readonly nameTexts: Signal<readonly string[]> = computed(() => {
    const worked = this.nameWorked();
    const counts = this.nameCounts();
    const requests = [this.nameRequests()].filter(t => t.length > 0);
    const told = requests.map(t => `${Resources.workSeparator}${t}`).join(String.empty);
    const isTimed = this.nameHasActivity() || !Object.isNull(this.nameLive()) || counts.length + requests.length === 0;
    const times = this.hasRunningWork() ? [worked] : [worked, Resources.shortWorkOf(worked)];
    const counted = isTimed ? times.flatMap(t => counts.map(u => `${t}${Resources.workSeparator}${u}`)) : counts;
    const label = counted.find(() => true) ?? worked;
    const sent = this.fold().isLastTextOnly ? this.nameMembers().flatMap(t => this.formatter.sentOf(t, this.formatter.activity(t))) : [];
    const named = sent.length === 0 ? [] : Resources.cutNamesOf(SentMessage.recipientsOf(sent, this.store.teammates()))
      .map(t => `${label}${Resources.workSeparator}${Resources.formatSentCount(sent.length)}${t}${told}`);
    const unnamed = named.slice(0, 1).flatMap(() => requests.map(t => `${label}${Resources.workSeparator}${Resources.formatSentTotal(sent.length)}${Resources.workSeparator}${t}`));
    const answered = !isTimed ? requests : times.map(t => `${t}${told}`).filter(() => requests.length > 0);
    return [...named, ...unnamed, ...counted.map(t => `${t}${told}`), ...answered, ...isTimed ? times : []];
  });
  protected readonly besideName: Signal<string> = computed(() => [...this.runningWork(), this.statusLabel(), this.waiting().length, this.canStop()].join());
  protected readonly minimumWords: Signal<readonly string[]> = computed(() =>
    this.nameTexts().slice(-1).flatMap(t => t.split(Resources.workSeparator)));
  private readonly hasWorkLine: Signal<boolean> = computed(() => (!Object.isNull(this.replyRow()) || this.isEmptyReply() && this.fold().isLastTextOnly) && this.carriesLine() && !this.waitsForTurn()
    && (this.groupHasActivity() || this.message().author === MessageAuthor.Provider && !this.workedWithoutSteps()));
  private readonly workedWithoutSteps: Signal<boolean> = computed(() => !Object.isNull(this.message().startedAt)
    && Object.isNull(this.groupLive()));
  protected readonly yieldsButtons: Signal<boolean> = computed(() => {
    const pointed = this.groupActivity?.pointedId() ?? null;
    return !Object.isNull(pointed) && pointed !== this.rowKey();
  });
  protected readonly yieldsTime: Signal<boolean> = computed(() => this.yieldsButtons() && this.groupActivity?.pointedId() !== Resources.otherRowId);
  protected readonly showsFooter: Signal<boolean> = computed(() => ChatDetails.footerAlways()
    || this.isSharing() && this.holdsTools() && this.groupActivity?.isApproached(this.sharers(), this.joinedStart()) === true);
  protected readonly isWorkInFooter: Signal<boolean> = computed(() => !this.fold().isLastTextOnly);
  protected readonly showsFooterWork: Signal<boolean> = computed(() => this.hasWorkLine() && this.isWorkInFooter());
  protected readonly liveOwnStep: Signal<ActivityEntry | null> = computed(() => {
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
  protected readonly isLiveStepListed: Signal<boolean> = computed(() => {
    const sequence = this.latestStep()?.sequence;
    if (this.isFolded())
      return false;
    if (this.isLiveOwn())
      return this.activitySegments().some(t => this.stepsIn(t).some(u => u.detail.sequence === sequence)
        && (!Object.isNull(this.singleStepIn(t.key)) || this.isRunOpen(t.key)));
    const live = this.liveCardMessage();
    return this.formatter.segments(live).filter(t => t.entries.some(u => u.detail.sequence === sequence && !this.formatter.isStepRunning(live, u)))
      .some(({ key, entries }) => entries.length === 1 || this.liveControls().isRunOpen(key, ChatDetails.openFailedSteps()));
  });
  protected readonly liveControls: Signal<MessageControlState> = computed(() => {
    const message = this.liveCardMessage();
    return this.isLiveOwn() ? this.state() : this.store.messageControlsOf(message.chatId, this.keyOf(message)) ?? new MessageControlState();
  });
  protected readonly liveCall: Signal<ToolCall | undefined> = computed(() =>
    this.formatter.callsOf(this.liveCardMessage(), this.liveCardEntries(), this.rootPath(), false, this.isLiveAsking(), this.liveAskers(),
      this.catalog(), this.liveAsked()).at(0));
  protected readonly liveStatus: Signal<ToolCallStatus | undefined> = computed(() => this.liveCall()?.status);
  protected readonly hasLiveDot: Signal<boolean> = computed(() => !this.isFolded() && this.liveStatus() === ToolCallStatus.Running
    && this.liveCardEntries().every(t => t.detail.kind !== DetailKind.Reasoning) && !(this.isLiveStepListed() && this.hasListedDot()));
  private readonly hasListedDot: Signal<boolean> = computed(() => this.isActive() && !this.isFolded() && this.activitySegments().some(t => {
    const single = this.singleStepIn(t.key);
    return Object.isNull(single) ? this.isRunOpen(t.key) && this.formatter.callsOf(this.callSource(), this.stepsIn(t), this.rootPath(), this.areStepsGrowing() && this.isLiveRun(t.key),
      this.isAsking(), this.askers(), this.catalog(), this.asked()).some(u => u.status === ToolCallStatus.Running) : single.isRunning;
  }));
  protected readonly hasStepDot: Signal<boolean> = computed(() => this.areSlotsShown() && (this.hasListedDot()
    || this.hasLiveDot() && this.blocks().some(t => t instanceof MessageSlot && t.id === Resources.liveStepSlot)));
  protected readonly stopsOnWorkLine: Signal<boolean> = computed(() => this.hasNameWork() || this.hasWorkLine() && !this.isWorkInFooter() && this.areSlotsShown());
  protected readonly lineHead: Signal<Message> = computed(() => this.work().head());
  protected readonly lineFollowers: Signal<readonly Message[]> = computed(() => this.work().followers());
  protected readonly lineRow: Signal<Message> = computed(() => this.work().lineRow());
  protected readonly isBlank: Signal<boolean> = computed(() => !this.hasOwnHeader() && (this.isFolded()
    ? this.continued() && !this.hasOwnFiles() && !this.blocks().some(t => this.isOwnBlock(t))
    : this.isActive() && this.followsText() && !this.hasOwnContent()));
  private readonly worksBelow: Signal<boolean> = linkedSignal<LinePlace, boolean>({
    source: () => {
      const isCarried = this.isFolded() && this.carriesLine();
      return new LinePlace(this.message().id, isCarried, this.isActive(),
        this.active().length > 0 && (isCarried || this.isFolded() && this.isActive()));
    },
    computation: (place, previous) => this.isFolded()
      && (place.isWorking || !Object.isUndefined(previous) && previous.value && place.continues(previous.source))
  });
  protected readonly liveCardMessage: Signal<Message> = computed(() =>
    this.isActive() && !this.isFolded() ? this.message() : this.clipped.withLoaded(this.work().running() ?? this.message()));
  protected readonly isLiveOwn: Signal<boolean> = computed(() => this.liveCardMessage() === this.message());
  protected readonly isLiveAsking: Signal<boolean> = computed(() => this.isLiveOwn() && this.isAsking());
  protected readonly liveAskers: Signal<ReadonlySet<string | null> | null> = computed(() => this.isLiveOwn() ? this.askers() : null);
  protected readonly liveAsked: Signal<readonly PermissionPayload[]> = computed(() => this.isLiveOwn() ? this.asked() : []);
  protected readonly runningMember: Signal<Message | null> = computed(() => {
    const running = this.liveCardMessage();
    return running === this.message() && !this.isActive() ? null : running;
  });
  protected readonly isGroupActive: Signal<boolean> = computed(() => !Object.isNull(this.runningMember()));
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
  protected readonly returnNote: Signal<string | null> = computed(() => {
    const message = this.message();
    const returned = Object.isNull(message.inReplyTo) ? null : this.store.conversation(message.chatId)?.returnedBy ?? null;
    return Object.isNull(returned) || returned.messageId !== message.inReplyTo ? null : Resources.formatArchiveReturn(returned.senderName);
  });
  protected readonly sustainNotes: Signal<readonly SustainNote[]> = computed(() => this.message().details.filter(t => this.formatter.isSustainNote(t))
    .map(t => FormatterService.sustainNoteOf(t)));
  protected readonly steers: Signal<readonly Message[]> = computed(() => this.section()?.steers ?? this.sections().at(-1)?.steers ?? []);
  protected readonly steerRows: Signal<SourceRows | null> = computed(() => this.rows() ?? this.ownerRows());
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
    return OrganizationPlace.labelOf(chat, Object.isNull(teammateId) ? [] : [teammateId], this.organizations.organizations(), t => Resources.formatSenderChat(t));
  });
  protected readonly senderChat: Signal<Chat | null> = computed(() => {
    const sender = this.otherChatSender();
    return Object.isNull(sender) || sender.outside ? null : this.store.conversation(sender.chatId);
  });
  protected readonly isReadingRest: Signal<boolean> = computed(() => !this.isPerson() && !this.isActive() && this.message().hasEarlierDetails);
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
  protected readonly blocks: Signal<readonly MessageBlock[]> = computed(() => {
    const blocks = this.worksBelow() ? this.contentBlocks() : [...this.contentBlocks(), ...this.noteBlocks()];
    const hasContent = blocks.some(t => t.kind !== MessageBlockKind.Text || !String.isNullOrWhitespace(t.text));
    return hasContent || this.status() === Status.Streaming ? blocks : [new MessageSlot(Resources.nothingSlot)];
  });
  protected readonly showsNameOnly: Signal<boolean> = computed(() => this.blocks().some(t => t instanceof MessageSlot && t.id === Resources.nothingSlot));
  private readonly hasOwnContent: Signal<boolean> = computed(() =>
    this.segments().length > 0
    || [...this.startBlocks(), ...this.contentParts(), ...this.endBlocks()].some(t => this.isOwnBlock(t)) || this.noteLines().length + this.requests().length > 0);
  private readonly noteBlocks: Signal<readonly MessageBlock[]> = computed(() => this.noteLines().map(t => new MessageSlot(Resources.formatNoteSlot(t.id))));
  private readonly contentBlocks: Signal<readonly MessageBlock[]> = computed(() => {
    if (this.isPerson())
      return [...this.ownBlocks(), ...this.linkCardBlocks()];
    const blocks = this.replyBlocks();
    return this.isReadingRest() ? [new MessageSlot(Resources.readingRestSlot), ...blocks] : blocks;
  });
  protected readonly lineOpens: Signal<ReadonlyMap<string, boolean>> = computed(() => {
    const choices = this.state().sentChoices();
    const rows = this.steerRows();
    const received = Object.isNull(rows) ? [] : this.steers().filter(t => !FormatterService.isPersonsSteer(t))
      .map((t): [string, boolean] => [Resources.formatSteerSlot(t.id), rows.isLineOpen(t, 0)]);
    return new Map([...received, ...this.activitySegments().map((t): [string, boolean] => [this.runSlotOf(t.key), this.isRunOpen(t.key)]),
      ...this.sentMessages().map((t): [string, boolean] => [Resources.formatSentSlot(t.sequence), choices.get(t.sequence) ?? ChatDetails.otherChatsOpen()])]);
  });
  protected readonly endsFolded: Signal<boolean> = computed(() => {
    const last = this.contentBlocks().at(-1);
    if (!(last instanceof MessageSlot))
      return false;
    const isClosed = this.sentMessages().some(t => Resources.formatSentSlot(t.sequence) === last.id) && this.lineOpens().get(last.id) === false
      || this.requests().some(t => Resources.formatRequestSlot(t.key) === last.id && !this.isRequestOpen(t));
    return isClosed && !this.isGroupActive();
  });
  protected readonly hasFooter: Signal<boolean> = computed(() => this.holdsFooter() && (!this.endsFolded() || this.noteLines().length > 0)
    && (this.holdsTools() || this.showsFooterWork() || !this.stopsOnWorkLine() && (this.canStop() || this.waiting().length > 0)));
  protected readonly endsWithoutFooter: Signal<boolean> = computed(() => !this.isPerson() && this.holdsFooter() && this.endsFolded() && this.noteLines().length === 0);
  protected readonly holdsToolsOnly: Signal<boolean> = computed(() => this.isSharing() && this.holdsTools() && !this.hasFooter());
  protected readonly endsPart: Signal<boolean> = computed(() => !this.isPerson() && this.holdsFooter() && !this.endsFolded() && !this.hasFooter());
  protected readonly rowEnd: Signal<string | null> = computed(() =>
    Object.isNull(this.replyRow()) && !this.hasFooter() && this.endsFolded() && this.noteLines().length === 0 ? Resources.foldedRowEnd : null);
  protected readonly areSlotsShown: WritableSignal<boolean> = signal(true);
  protected readonly rowClasses: Signal<readonly string[]> = computed(() => RowClass.namesOf([
    new RowClass(Resources.inlineRowClass, !Object.isNull(this.replyRow())),
    new RowClass(Resources.columnRowClass, Object.isNull(this.replyRow())),
    new RowClass(Resources.fromPersonRowClass, this.isPerson()),
    new RowClass(Resources.ownWordsRowClass, this.isOwnWords()),
    new RowClass(Resources.emptyReplyShownRowClass, this.isEmptyReply()),
    new RowClass(Resources.blankRowClass, this.isBlank()),
    new RowClass(Resources.followsTextRowClass, this.followsText()),
    new RowClass(Resources.isFollowedRowClass, this.isFollowed()),
    new RowClass(Resources.nameOnlyRowClass, this.showsNameOnly()),
    new RowClass(Resources.inWorkLineRowClass, this.isInLine()),
    new RowClass(Resources.endsFoldedRowClass, this.endsWithoutFooter()),
    new RowClass(Resources.holdsToolsOnlyRowClass, this.holdsToolsOnly() || !Object.isNull(this.section())),
    new RowClass(Resources.endsPartRowClass, this.endsPart()),
    new RowClass(Resources.nameActiveRowClass, this.isNameActive()),
    new RowClass(Resources.waitsForTurnRowClass, this.waitsForTurn()),
    new RowClass(Resources.foldsLineRowClass, this.isFolded()),
    new RowClass(Resources.yieldsButtonsRowClass, this.yieldsButtons()),
    new RowClass(Resources.yieldsTimeRowClass, this.yieldsTime())
  ]));
  private readonly isPlain: Signal<boolean> = computed(() => Object.isUndefined(this.currentPart()) && !this.isActive() && this.status() !== Status.Streaming
    && !this.isBlank() && Object.isNull(this.replyRow()) && Object.isNull(this.flashStart()) && !this.hasRunningWork()
    && Object.isNull(this.senderLine()) && !this.isUrgent() && !this.waitsForTurn() && !this.canStop()
    && this.waiting().length === 0 && Object.isNull(this.keptStats()) && this.bodyRunOutputs().size === 0 && !this.showsFooterWork()
    && !this.message().details.some(t => this.formatter.isHandOffNote(t)));
  private readonly plainError: Signal<ReplySegment | null> = computed(() =>
    this.segments().find(t => !Object.isNull(t.detail) && t.detail.kind === DetailKind.Error && this.hasTextOnly(t.detail)) ?? null);
  public readonly look: Signal<LightRowLook | null> = computed(() => {
    const blocks = this.blocks();
    const [first] = blocks;
    const text = first instanceof MessageText && !first.interim ? first : null;
    const cards = blocks.slice(Object.isNull(text) ? 0 : 1).map(t => t instanceof MessageSlot ? t.id : null);
    const files = cards.includes(Resources.filesSlot) && !this.filesExpansion().fileList() ? new EditedFilesSummary(this.edits(), this.formatter) : null;
    const checked = Object.isNull(files) ? undefined : this.checkedReply();
    const [work, check] = Object.isNull(files) ? [null, null] : [this.checkedWork(), this.checkLook()];
    const [error, outcome] = [this.plainError(), this.outcome()];
    const known = [...Object.isNull(error) ? [] : [this.errorSlotOf(error)], ...Object.isNull(files) ? [] : [Resources.filesSlot],
      ...Object.isNull(outcome) ? [] : [Resources.outcomeSlot]];
    if (cards.length !== known.length || cards.some((t, index) => t !== known.at(index)) || !this.isPlain()
      || !Object.isNull(work) && Object.isNull(check))
      return null;
    const [message, author] = [this.message(), this.author()];
    const [name = null] = this.hasNameWork() ? this.nameTexts() : [];
    const minimum = Object.isNull(name) ? [] : this.minimumWords();
    const stats = this.labelledStats()?.label ?? null;
    const shape = [author.id, this.isOwnWords(), this.grouped() && !this.isInLine(), this.hasFooter(), this.holdsToolsOnly(), this.endsPart(),
      this.showsFooter(), this.copyable(), Object.isNull(this.authorDescription()),
      name?.split(Resources.workSeparator).length, minimum.length, this.nameOpens(), this.isActivityOpen(),
      Object.isNull(this.footerStats()), Object.isNull(stats), files?.hasTotals,
      !Object.isUndefined(checked) && this.checks.isOffered(checked.chatId), check,
      this.status(), this.statusLabel(), Object.isNull(text), Object.isNull(error), Object.isNull(outcome)].join(Resources.shapeSeparator);
    const options = new MarkdownLightTextOptions(this.mentions(), true, MessageRowRules.linkSchemes, !this.isPerson(), !this.isPerson(), this.bodyReferences(),
      this.runsShell(), this.bodyRunOutputs(), Resources.lightCodeHeight);
    return new LightRowLook(shape, author, this.rowClasses(), message.id, text?.text ?? null, options, this.time(), this.written.time(this.messageTime()),
      this.written.dateTime(this.messageTime()), name, minimum, Object.isNull(name) ? String.empty : this.nameWorked(), stats, files,
      Object.isNull(error) ? null : this.errorTextOf(error.requiredDetail), outcome, check);
  });
  protected readonly groupBeforeSteer: Signal<ReplyPart | null> = computed(() => this.headerGroups()?.partBeforeSteer(this.sourceMessage()) ?? null);
  protected readonly clippedChangesState: Signal<ToolCallOutputState> = computed(() => {
    const states = [...this.cardFiles().map(t => this.clipped.stateOf(t.reply.id, this.changesLeftOf(t))),
      ...this.cutReplies().map(t => this.store.hasUnreadRest(t.id) ? ToolCallOutputState.Failed : ToolCallOutputState.Loading)];
    return [ToolCallOutputState.Loading, ToolCallOutputState.Failed].find(t => states.includes(t)) ?? ToolCallOutputState.Idle;
  });
  protected readonly plan: Signal<ReplyPlan | null> = computed(() => this.formatter.planOf(this.message(), this.callSource()));
  protected readonly planSegment: Signal<ReplySegment | undefined> = computed(() => this.segments().find(t => t.kind === SegmentKind.Plan));
  protected readonly isPlanOpen: Signal<boolean> = computed(() => this.state().expansion.plan() ?? this.awaitsPlanApproval());
  protected readonly awaitsPlanApproval: Signal<boolean> = computed(() => this.store.awaitsPlanApproval(this.message()));
  protected readonly liveWaiting: Signal<string | null> = computed(() => {
    const status = this.liveStatus();
    return status === ToolCallStatus.AwaitingAnswer ? Resources.awaitingAnswerLabel : status === ToolCallStatus.AwaitingPermission ? Resources.awaitingApprovalLabel : null;
  });
  protected readonly endNotes: Signal<readonly string[]> = computed(() =>
    this.message().details.filter(t => this.formatter.isHandOffNote(t)).slice(0, 1).map(t => t.text));
  protected readonly isRestUnread: Signal<boolean> = computed(() => this.isReadingRest() && this.store.hasUnreadRest(this.message().id));
  protected readonly copyText: Signal<string | null> = computed(() => this.isOwnWords() || !this.namesPart() ? null : this.tools.copyText());
  protected readonly copyable: Signal<boolean> = computed(() => this.isOwnWords() || this.namesPart() && this.tools.isCopyable());

  protected unsentTextOf(unsent: SentMessage): string {
    return Resources.formatUnsentMessage(unsent.unsentTo(this.store.teammates(), this.message().teammateId));
  }

  protected clippedStateOf(sequences: readonly number[]): ToolCallOutputState {
    return this.clipped.stateOf(this.message().id, sequences);
  }

  protected isHandoverOpen(sequence: number): boolean {
    return this.state().expansion.handovers().has(sequence);
  }

  protected usedUpNote(segment: ReplySegment): string | null {
    const provenance = this.message().provenance;
    const until = this.formatter.usedUpUntilOf(segment.detail);
    if (Object.isUndefined(until) || Object.isNull(provenance))
      return null;
    const provider = this.formatter.providerLine(provenance.requested.kind, this.store.providers().find(t => t.id === provenance.providerId), this.store.kinds());
    const pool = this.store.poolNameOfModel(provenance.requested.kind, provenance.requested.model);
    return Resources.formatUsedUpTurn(Object.isNull(pool) ? provider : Resources.formatProviderChoice(provider, pool), this.usage.usedUpState(until));
  }

  protected isNamedAbove(image: ViewedImage): boolean {
    const above = this.formatter.answers(this.message()).at(-1)?.text.trimEnd().split(Resources.paragraphSeparator).at(-1) ?? String.empty;
    const reader = new WrittenImageReader();
    return this.writtenImages().length === 1 && Resources.fileTargetsIn(above).some(t => reader.isSameFile(t, image.path, this.rootPath()));
  }

  protected isRequestOpen(request: RequestEntry): boolean {
    return this.steerRows()?.work.isEntryOpen(request) === true;
  }

  private requestsOf(reply: Message): readonly RequestEntry[] {
    const start = this.joinedStart();
    const section = reply === start?.reply ? start : reply.id === this.message().id ? this.currentPart() : undefined;
    return (this.steerRows()?.work.requestsIn(reply) ?? []).filter(t => section?.containsTime(Date.parse(t.time)) !== false);
  }

  private isJoinedStart(message: Message): boolean {
    return this.joinedStart()?.reply === message;
  }

  protected keyOf(message: Message): string {
    return this.store.steersOf(message.id).findLast(MessageHeaders.isOwnWords)?.id ?? message.id;
  }

  private rosterOf(message: Message): StepRoster {
    return this.formatter.rosterOf(message, this.store.teammates());
  }

  protected areStepsGrowing(): boolean {
    return this.isActive() && this.segments().at(-1)?.kind === SegmentKind.Activity;
  }

  protected errorSlotOf(segment: ReplySegment): string {
    return Resources.formatErrorSlot(segment.key);
  }

  protected errorTextOf(detail: MessageDetail): string {
    return this.written.writtenText(detail.text, detail.payload, detail.createdAt);
  }

  private hasTextOnly(error: MessageDetail): boolean {
    return !FormatterService.stopsSustain(error) && Object.isUndefined(this.formatter.usedUpUntilOf(error)) && !this.formatter.offersNewSession(error)
      && !this.formatter.offersSignIn(error);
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

  protected planSlotOf(key: number): string {
    return Resources.formatPlanSlot(key);
  }

  protected approvalsSlotOf(key: number): string {
    return Resources.formatApprovalsSlot(key);
  }

  protected labelOf(message: Message, followers: readonly Message[], live: Message | null): string {
    const id = Object.isNull(live) ? message.id : live.id;
    const activity = this.isStopAsked() ? ReplyActivity.Stopping : this.store.savingCheckpointReplies().has(id) ? ReplyActivity.SavingCheckpoint
      : this.store.compactingReplies().has(id) ? ReplyActivity.Compacting : this.store.thinkingReplies().has(id) ? ReplyActivity.Thinking : null;
    return this.formatter.activityLabel(message, this.now(), activity, followers, this.store.retryingReplies().get(id) ?? null);
  }

  protected isRunOpen(key: number): boolean {
    return this.opensRun(key) && this.isShownOpen(key);
  }

  protected opensRun(key: number): boolean {
    const single = this.singleStepIn(key);
    return Object.isNull(single) || single.opens || this.cutRuns().has(key) || single.opensWhenCut && this.isShownOpen(key);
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
    return this.isLiveRun(segment.key) ? this.liveRunSteps() : segment.entries;
  }

  protected runSummaryOf(segment: ReplySegment): string {
    return this.singleStepIn(segment.key)?.textOf(this.isRunOpen(segment.key))
      ?? this.runWords.of(this.message(), segment.key, this.stepsIn(segment), this.store.teammates());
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

  protected isShownOpen(key: number): boolean {
    const state = this.state();
    const single = this.singleStepIn(key);
    return state.isRunOpen(key, ChatDetails.openFailedSteps()) && (Object.isNull(single) || !state.expansion.activityClosed().has(single.sequence));
  }

  protected attachedFiles(): readonly MessageAttachment[] {
    return this.message().attachments.filter(t => !t.isImage);
  }

  private replyBlocks(): readonly MessageBlock[] {
    const parts = this.contentParts().filter(t => !this.isLeftOut() || MessageRowRules.isFilesCard(t));
    const isHeldBesideText = this.runningMember() === this.message() && this.isLineYielded() && parts.some(t => t.kind === MessageBlockKind.Text);
    const live = this.hasLiveLine() && this.carriesLine() && !isHeldBesideText || this.holdsLine() ? [new MessageSlot(Resources.liveStepSlot)] : [];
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
    const back = Object.isNull(this.returnNote()) ? [] : [new MessageSlot(Resources.returnNoteSlot)];
    return [...back, ...wake, ...resume, ...sustain];
  }

  private endBlocks(): readonly MessageBlock[] {
    const returned = this.returned();
    return Object.isNull(returned) || this.isListedInLine() ? [] : [new MessageSlot(Resources.formatSentSlot(returned.sequence))];
  }

  private isOwnBlock(block: MessageBlock): boolean {
    return this.hasOwnFiles() || !(block instanceof MessageSlot)
      || !MessageRowRules.isFilesCard(block) && block.id !== Resources.nothingSlot;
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
      blocks.push(...this.linesBefore(segment.key), ...this.segmentBlocks(segment, written), ...approvalsAfter(segment.key));
    blocks.push(...this.linesBefore(null), ...this.linkCardBlocks());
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
      return [new MessageText(this.linkedText(segment.key, segment.detail.text), this.textsHiddenClosed().has(segment.key), String(segment.key), written.has(segment.key)),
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

  private linesBefore(key: number | null): readonly MessageBlock[] {
    const steers = this.steers().filter(t => t !== this.section()?.end && (!this.isFolded() || FormatterService.isPersonsSteer(t)))
      .map(t => new TimedSlot(Resources.formatSteerSlot(t.id), FormatterService.steeredAtOf(t)));
    const requests = this.isFolded() || this.isInLine() ? [] : this.requests().map(t => new TimedSlot(Resources.formatRequestSlot(t.key), Date.parse(t.time)));
    return [...steers, ...requests].filter(t => (this.timedSegments().find(u => u.at > t.at)?.key ?? null) === key)
      .toSorted((a, b) => a.at - b.at).map(t => new MessageSlot(t.id));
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

  protected letGoOfEarlierReplies(): void {
    this.working();
    this.active();
    this.lastShown();
    this.lineCarrier();
    this.lineRow();
    this.lineHead();
    this.lineFollowers();
    this.groupLive();
    this.groupHasActivity();
    this.nameLive();
    this.liveCall();
    this.liveRunSteps();
    this.holdsLine();
    this.stepEntries();
    this.ownFiles();
    this.tools.letGoOfEarlierReplies();
  }

  private withOwn(messages: readonly Message[]): readonly Message[] {
    const message = this.message();
    return messages.includes(message) ? messages : messages.map(t => t.id === message.id ? message : t);
  }

  private filesOf(message: Message): ReplyFiles {
    return this.clipped.filesOf(message);
  }

  protected changesLeftOf(files: ReplyFiles): readonly number[] {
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
