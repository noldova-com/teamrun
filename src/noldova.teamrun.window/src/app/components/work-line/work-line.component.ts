/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import {
  afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, type InputSignal, linkedSignal, output, type OutputEmitterRef, type Signal, signal, untracked, viewChild, type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { GitLinkReferences } from "@noldova/git.window";
import { AbilityAnswer, DetailKind, type Message, MessageDelivery, type MessageDetail, MessageStatus, ProviderAbility, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import {
  ButtonComponent, ButtonSize, ButtonVariant, ClipboardWriter, IconButtonComponent, type ILinkReferenceSource, type LinkOpenEvent, MarkdownLinkSchemes, type MentionCandidate, OverlayAlignment, OverlaySide, PopoverTriggerDirective, ToolCall, ToolCallComponent, ToolCallKind, ToolCallOutputState, ToolCallStatus,
  ToolCallViews, TooltipDirective
} from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { WorkEntryKind } from "../../enums/work-entry-kind";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import type { IRowReveal } from "../../interfaces/i-row-reveal";
import { CopiedMoment } from "../../models/copied-moment";
import { CopiedPart } from "../../models/copied-part";
import { DrawnRow } from "../../models/drawn-row";
import { RequestEntry } from "../../models/request-entry";
import type { ReplyExpansion } from "../../models/reply-expansion";
import type { HeaderGroups } from "../../models/header-groups";
import { LiveState } from "../../models/live-state";
import { MessageHeaders } from "../../models/message-headers";
import { LineStats } from "../../models/line-stats";
import type { ReplyPart } from "../../models/reply-part";
import type { ReplyStats } from "../../models/reply-stats";
import { ReplyTools } from "../../models/reply-tools";
import { RowBody } from "../../models/row-body";
import { ScrollReveal } from "../../models/scroll-reveal";
import type { SourceRows } from "../../models/source-rows";
import { StepPlace } from "../../models/step-place";
import type { WaitingEntry } from "../../models/waiting-entry";
import type { WorkEntry } from "../../models/work-entry";
import type { WorkLines } from "../../models/work-lines";
import type { WorkRun } from "../../models/work-run";
import { WorkTally } from "../../models/work-tally";
import { ChatLinkReferences } from "../../services/chat-link-references";
import { ChatStoreService } from "../../services/chat-store.service";
import { FormatterService } from "../../services/formatter.service";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ClippedContentService } from "../../services/clipped-content.service";
import { ClockService } from "../../services/clock.service";
import { CopiedLinesService } from "../../services/copied-lines.service";
import { GroupActivityService } from "../../services/group-activity.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { TimeFormatService } from "../../services/time-format.service";
import { ActivityBlockComponent } from "../activity-block/activity-block.component";
import { CutNamesDirective } from "../cut-names.directive";
import { EditedFilesComponent } from "../edited-files/edited-files.component";
import { LineWorkComponent } from "../line-work/line-work.component";
import { OutputStartDirective } from "../output-start.directive";
import { RequestCardComponent } from "../request-card/request-card.component";
import { RequestLineComponent } from "../request-line/request-line.component";
import { ReplyStatsComponent } from "../reply-stats/reply-stats.component";
import { RowWords } from "../row-words";
import { StatsWidthDirective } from "../stats-width.directive";
import { TextClickDirective } from "../text-click.directive";

@Component({
  selector: "nol-teamrun-work-line",
  imports: [ActivityBlockComponent, ButtonComponent, CutNamesDirective, EditedFilesComponent,
    IconButtonComponent, LineWorkComponent, MarkdownViewComponent, NgTemplateOutlet, OutputStartDirective, PopoverTriggerDirective,
    ReplyStatsComponent, RequestCardComponent, RequestLineComponent, StatsWidthDirective, TextClickDirective, ToolCallComponent, TooltipDirective],
  providers: [ImageViewerService.provider, ClippedContentService.provider, ReplyLinksService],
  templateUrl: "./work-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../fold-line.css", "../sent-message/sent-message.component.css", "../raw-output.css", "../jump-mark.css",
    "../running-dot.css", "./work-line.component.css"],
  host: { class: "nol-teamrun-column", "[class.opened]": "isOpen()", "[class.has-work]": "needsWorkRow()", "[class.only-stops]": "onlyStops()", "[class.crowded]": "isCrowded()", "[style.--nol-teamrun-reply-flash-delay.ms]": "flashDelay()" }
})
export class WorkLineComponent implements ICopiedLine {
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly headers: MessageHeaders = new MessageHeaders(this.store, this.formatter, this.tasks);
  private readonly state: LiveState = new LiveState(this.store, this.formatter);
  private readonly copiedLines: CopiedLinesService = inject(CopiedLinesService);
  protected readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly clock: ClockService = inject(ClockService);
  private readonly rowReveal: IRowReveal | null = inject(ScrollReveal.rows, { optional: true });
  private drawnMoves: number | undefined;
  private stepPlaces: readonly StepPlace[] = [];
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly groupActivity: GroupActivityService | null = inject(GroupActivityService, { optional: true });
  protected readonly clipboard: ClipboardWriter | null = inject(ClipboardWriter, { optional: true });
  protected readonly copied: CopiedMoment<boolean> = new CopiedMoment<boolean>(this.clock);
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly start: OverlayAlignment = OverlayAlignment.Start;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly loading: ToolCallOutputState = ToolCallOutputState.Loading;
  protected readonly failed: ToolCallOutputState = ToolCallOutputState.Failed;
  protected readonly idle: ToolCallOutputState = ToolCallOutputState.Idle;
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly steer: MessageDelivery.Steer = MessageDelivery.Steer;
  private readonly moving: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly outputs: Map<string, ToolCall> = new Map();

  public readonly run: InputSignal<WorkRun> = input.required<WorkRun>();
  public readonly headerGroups: InputSignal<HeaderGroups | null> = input.required<HeaderGroups | null>();
  public readonly lines: InputSignal<WorkLines> = input.required<WorkLines>();
  public readonly rows: InputSignal<SourceRows> = input.required<SourceRows>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);
  public readonly flashedEntry: InputSignal<string | null> = input<string | null>(null);
  public readonly flashStart: InputSignal<Date | null> = input<Date | null>(null);
  public readonly flashReady: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  protected readonly folder: Signal<string | null> = computed(() => this.store.folderOf(this.run().first.chatId));
  protected readonly references: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.folder);
  private readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;
  private readonly entries: Signal<readonly WorkEntry[]> = computed(() => this.run().entries);
  protected readonly tally: Signal<WorkTally> = computed(() => new WorkTally(this.entries()));
  private readonly textFolders: Signal<readonly (string | null)[]> = computed(() => [...new Set(this.entries().map(t => this.textFolderOf(t)))],
    { equal: (a, b) => a.length === b.length && a.every((t, index) => t === b[index]) });
  private readonly textReferences: Signal<ReadonlyMap<string | null, ILinkReferenceSource | null>> = computed(() =>
    new Map(this.textFolders().map(t => [t, GitLinkReferences.of(t)])));
  protected readonly isOpen: Signal<boolean> = computed(() => this.lines().isOpen(this.run()));
  protected readonly flashDelay: Signal<number | null> = computed(() => {
    const start = this.flashStart();
    return Object.isNull(start) || Object.isNull(this.flashedEntry()) ? null : -Math.min(this.clock.now() - start.getTime(), Resources.flashMilliseconds);
  });
  protected readonly part: Signal<ReplyPart | null> = computed(() => {
    const groups = this.headerGroups();
    const line = this.lines().lineOf(this.run().first);
    return Object.isNull(groups) || Object.isNull(line) ? null : groups.partUnder(line);
  }, { equal: (a, b) => a === b || !Object.isNull(a) && !Object.isNull(b) && a.equals(b) });
  private readonly workers: Signal<readonly Message[]> = computed(() => this.part()?.workers ?? []);
  private readonly workedFor: Signal<number | null> = computed(() => this.lines().workedIn(this.run(), this.workers()));
  protected readonly isBusy: Signal<boolean> = computed(() => this.lines().isBusy(this.run(), this.workers()));
  private readonly now: WritableSignal<number> = signal(this.clock.now());
  private readonly started: Signal<number | null> = computed(() => this.lines().startedIn(this.run(), this.workers()));
  private readonly workingFor: Signal<number | null> = computed(() => {
    const started = this.started();
    return Object.isNull(started) ? null : Math.max(0, this.now() - started);
  });
  protected readonly saysWorking: Signal<boolean> = computed(() => this.headerGroups()?.isUnderReply(this.run()) === true && this.showsWork()
    && !Object.isNull(this.workingFor()));
  protected readonly working: Signal<readonly Message[]> = computed(() => this.lines().workingIn(this.run(), this.workers(), this.part()?.joinedStart));
  protected readonly waiting: Signal<readonly WaitingEntry[]> = computed(() => this.lines().waitingIn(this.run(), this.workers()));
  protected readonly counted: Signal<readonly Message[]> = computed(() => this.working().filter(t => this.headerGroups()?.isCounted(t) !== true));
  private readonly runningWork: Signal<readonly string[]> = computed(() => this.headers.runningWorkOf(this.counted()).map(t => t.label));
  protected readonly runningKinds: Signal<number> = computed(() => this.runningWork().length);
  protected readonly showsWork: Signal<boolean> = computed(() => this.runningKinds() > 0 || this.waiting().length > 0
    || this.working().some(t => this.formatter.canStop(t)));
  protected readonly isCrowded: Signal<boolean> = computed(() => this.runningKinds() > 1
    || this.runningKinds() > 0 && this.waiting().length > 0);
  protected readonly shown: Signal<readonly WorkEntry[]> = computed(() => [...this.isOpen() ? this.tally().listed : [],
    ...this.lines().isWaitingShown(this.run()) ? this.run().waiting.flatMap(t => t.entries) : []]);
  private readonly loadedEntries: Signal<ReadonlyMap<string, WorkEntry>> = computed(() => new Map(this.shown().filter(t => this.isEntryOpen(t))
    .map(t => [t.key, this.lines().loadedOf(t, this.clipped.withLoaded(t.message))])));
  private readonly waitingKeys: Signal<ReadonlySet<string>> = computed(() =>
    new Set(this.run().waiting.filter(t => t.waitsByName).flatMap(t => t.entries).map(t => t.key)));
  private readonly liveRow: Signal<WorkEntry | null> = computed(() => {
    const live = this.state.liveIn(this.working());
    if (Object.isNull(live) || !Object.isNull(this.state.of(live)))
      return null;
    const isWriting = !Object.isNull(this.state.writtenOf(live));
    return this.entries().findLast(t => t.message.id === live.id
      && (!Object.isNull(t.runningCall) || isWriting && t.kind === WorkEntryKind.Note)) ?? null;
  });
  protected readonly isListed: Signal<boolean> = computed(() => this.isOpen() && !Object.isNull(this.liveRow()));
  protected readonly worker: Signal<string> = computed(() =>
    Resources.formatNameList([this.headerGroups()].filter(t => !Object.isNull(t)).flatMap(t => t.othersOn(this.run(), this.workers()))));
  private readonly isNamed: Signal<boolean> = computed(() => this.worker() !== String.empty);
  protected readonly namesFirst: Signal<boolean> = computed(() => this.isNamed() && this.tally().received === 0);
  protected readonly onlyStops: Signal<boolean> = computed(() => this.isListed() && this.runningKinds() === 0 && this.waiting().length === 0);
  protected readonly namesWork: Signal<boolean> = computed(() => this.isNamed() && this.tally().received > 0);
  protected readonly count: Signal<string> = computed(() => {
    const worked = this.workedFor();
    const working = this.workingFor();
    if (this.tally().received > 0)
      return Resources.formatGroupedCount(this.tally().received);
    if (!Object.isNull(worked))
      return this.isNamed() ? Resources.formatNamedWork(Resources.formatDuration(worked)) : Resources.formatWorkedFor(Resources.formatDuration(worked));
    if (!this.isNamed())
      return this.untimed();
    return Object.isNull(working) ? `${Resources.workSeparator}${this.untimed()}` : Resources.formatNamedWorking(Resources.formatDuration(working));
  });
  private readonly untimed: Signal<string> = computed(() => {
    const entries = this.entries();
    const { sent, commands } = this.tally();
    if (sent > 0)
      return Resources.formatWorkSent(sent);
    if (commands === 0)
      return entries.find(t => t.kind !== WorkEntryKind.Request)?.lead ?? RequestEntry.tallyOf(this.tally().requests);
    const tasks = entries.filter(t => !Object.isNull(t.wakeKind));
    if (tasks.length === 0)
      return Resources.formatWorkCommands(commands);
    const running = tasks.filter(t => t.isRunning).length;
    const agents = tasks.filter(t => t.wakeKind === ProtocolResources.wakeSubAgentTask).length;
    const reminders = tasks.filter(t => t.wakeKind === ProtocolResources.wakeReminderTask).length;
    const unreached = tasks.filter(t => t.wakeKind === ProtocolResources.wakeUnreachedTask).length;
    const finished = Resources.formatTasksWakeLabel(tasks.length - running, 0, agents, reminders, unreached);
    return [finished, running > 0 ? Resources.formatRunningTasks(running) : String.empty].filter(t => t.length > 0).join(Resources.workSeparator);
  });
  protected readonly failures: Signal<string> = computed(() => Resources.formatGroupedFailed(this.tally().failedTasks));
  protected readonly sent: Signal<string> = computed(() => Resources.formatGroupedSent(this.tally().received > 0 || !Object.isNull(this.workedFor()) ? this.tally().sent : 0));
  protected readonly worked: Signal<string> = computed(() => {
    const worked = this.workedFor();
    const working = this.workingFor();
    if (this.tally().received === 0)
      return String.empty;
    if (!Object.isNull(working))
      return this.isNamed() ? Resources.formatNamedWorking(Resources.formatDuration(working)) : Resources.formatGroupedWorking(Resources.formatDuration(working));
    if (Object.isNull(worked))
      return String.empty;
    return this.isNamed() ? Resources.formatNamedWork(Resources.formatDuration(worked)) : Resources.formatGroupedWork(Resources.formatDuration(worked));
  });
  protected readonly requests: Signal<string> = computed(() => {
    const tally = RequestEntry.tallyOf(this.tally().requests);
    return tally.length === 0 || this.count().endsWith(tally) ? String.empty : `${Resources.workSeparator}${tally}`;
  });
  private readonly told: Signal<string> = computed(() =>
    [...this.namesWork() ? [this.worked(), this.sent()] : [this.sent(), this.worked()], this.failures(), this.requests()].join(String.empty));
  protected readonly joint: Signal<string> = computed(() =>
    !this.isNamed() && this.tally().received > 0 && this.told().length > 0 ? Resources.workSeparator : String.empty);
  protected readonly work: Signal<string> = computed(() => this.told().slice(this.joint().length));
  private readonly minute: Signal<number> = computed(() => Math.floor(this.now() / Resources.minuteMilliseconds) * Resources.minuteMilliseconds);
  private readonly ended: Signal<readonly string[]> = computed(() => this.lines().endedIn(this.run(), this.workers()));
  protected readonly time: Signal<string> = computed(() => {
    const entries = this.entries().filter(t => t.kind !== WorkEntryKind.Empty);
    const replies = [...this.run().replies, ...this.workers()].filter(t => t.status !== MessageStatus.Pending)
      .map(t => Date.parse(TimeFormatService.messageTime(t)));
    const start = Math.min(Date.parse(entries.reduce(earliest => earliest).time), ...replies);
    const said = [start, ...entries.filter(t => !t.isRunningTask).map(t => Date.parse(t.time)), ...replies];
    const end = Math.max(...said, ...Object.isNull(this.started()) ? this.ended().map(t => Date.parse(t)) : [this.minute()]);
    return Resources.formatGroupedTimes(this.times.timeRange(start, end));
  });
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  protected readonly tools: ReplyTools = new ReplyTools(this.part, this.rows);
  private readonly statsTrigger: Signal<PopoverTriggerDirective | undefined> = viewChild<PopoverTriggerDirective>("statsTrigger");
  protected readonly stats: Signal<ReplyStats | null> = linkedSignal<LineStats, ReplyStats | null>({
    source: () => new LineStats(this.tools.stats(), this.statsTrigger()?.isOpen() === true),
    computation: (line, previous) => Object.isUndefined(previous) ? line.stats : line.shownAfter(previous.value)
  });
  protected readonly statsLabel: Signal<string | null> = computed(() => ReplyTools.labelOf(this.stats()));
  protected readonly needsWorkRow: Signal<boolean> = computed(() => this.runningKinds() > 0 || this.waiting().length > 0
    || this.showsWork() && (this.isNamed() || !Object.isNull(this.statsLabel())));
  protected readonly showsTools: Signal<boolean> = computed(() => ChatDetails.footerAlways() || this.groupActivity?.isApproached(this.tools.messages(), this.part()?.joinedStart) === true);
  private readonly list: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("entries");
  private readonly live: Signal<ElementRef<HTMLElement> | undefined> = viewChild<LineWorkComponent, ElementRef<HTMLElement>>(LineWorkComponent, { read: ElementRef });
  private readonly head: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("head");
  protected readonly names: Signal<readonly string[]> = computed(() => Resources.cutNamesOf(this.tally().names));
  protected readonly besideNames: Signal<string> = computed(() => [this.worker(), this.count(), this.sent(), this.worked(), this.failures(), this.requests(), this.time(), this.working().length,
    this.waiting().length, Object.isNull(this.part()), ...this.runningWork(), this.needsWorkRow()].join());
  private readonly cut: WritableSignal<ReadonlySet<string | undefined>> = signal(new Set(),
    { equal: (a, b) => a.size === b.size && [...a].every(t => b.has(t)) });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() =>
    [...this.run().hasEntries ? this.copiedHead() : [], ...this.showsWork() ? this.copiedWork() : [], ...this.shown().flatMap((t, index) => this.copiedEntry(t, index))]);

  public constructor() {
    effect(onCleanup => {
      if (!this.isBusy())
        return;
      untracked(() => this.now.set(this.clock.now()));
      onCleanup(this.clock.every(Resources.clockIntervalMilliseconds, () => this.now.set(this.clock.now())));
    });
    const unread = computed(() => this.lines().unreadAround(this.run()));
    effect(onCleanup => {
      if (unread() === String.empty)
        return;
      const left = new AbortController();
      onCleanup(() => left.abort());
      untracked(() => void this.lines().readAroundAsync(this.run(), left.signal).catch(() => undefined));
    });
    effect(onCleanup => {
      if (Object.isNull(this.tools.readableAfter()))
        return;
      const left = new AbortController();
      onCleanup(() => left.abort());
      untracked(() => void this.tools.readLaterAsync(left.signal));
    });
    let wasOpen = false;
    effect(() => {
      const isOpen = this.isOpen();
      const cut = isOpen ? this.run().replies.filter(t => t.hasEarlierDetails) : [];
      const isOpened = isOpen && !wasOpen;
      wasOpen = isOpen;
      if (cut.length > 0)
        untracked(() => this.store.completeShown(cut, isOpened));
    });
    inject(DestroyRef).onDestroy(() => {
      this.clipped.release(this);
      this.copied.dispose();
    });
    effect(() => {
      const open = this.shown().filter(t => this.isEntryOpen(t));
      const files = new Map(open.map(t => [t, this.expansionOf(t).openOf(t.files)]));
      untracked(() => {
        this.clipped.holdChanges(this, open.map(t => t.message));
        for (const [entry, opened] of files)
          void this.clipped.loadAsync(entry.message, [...this.cutsIn(entry).map(t => t.sequence),
            ...entry.steps.map(t => t.detail).filter(t => ClippedContentService.loadsByItself(t)).map(t => t.sequence),
            ...opened.flatMap(t => this.clipped.changesLeftOf(entry.message, t.path))]);
      });
    });
    effect(() => {
      const joined = new Set(this.shown().filter(t => t.steps.length > 1).map(t => t.key));
      untracked(() => this.keepJoinedSteps(joined));
    });
    afterRenderEffect(onCleanup => {
      const moves = this.rowReveal?.moves();
      const drawn = new ResizeObserver(() => {
        drawn.disconnect();
        this.drawnMoves = moves;
      });
      drawn.observe(this.host);
      onCleanup(() => drawn.disconnect());
    });
    afterRenderEffect(onCleanup => {
      this.shown();
      const list = this.list()?.nativeElement;
      if (Object.isUndefined(list)) {
        this.stepPlaces = [];
        return;
      }
      const live = this.live()?.nativeElement;
      untracked(() => this.measure(list));
      const sizes = new ResizeObserver(() => {
        this.measure(list);
        if (!Object.isUndefined(live))
          this.host.style.setProperty(Resources.workLiveProperty, `${live.offsetHeight}px`);
        this.stepPlaces = [...list.querySelectorAll(Resources.loneStepSelector)].flatMap(t => StepPlace.of(t, this.host));
      });
      [this.host, list, ...list.children].forEach(t => sizes.observe(t));
      onCleanup(() => sizes.disconnect());
    });
    effect(onCleanup => {
      if (Object.isNull(this.flashedEntry()) || !this.isOpen() || !Object.isNull(this.flashStart()))
        return;
      const render = untracked(() => afterNextRender(() => this.revealFlashed(), { injector: this.injector }));
      onCleanup(() => render.destroy());
    });
  }

  private copiedHead(): readonly CopiedPart[] {
    const [names = String.empty] = this.names();
    const from = this.tally().received > 0 ? Resources.groupedFrom : String.empty;
    return [CopiedPart.words(this.namesFirst() ? this.worker() : String.empty, this.count(), from, names,
      ...this.namesWork() ? [Resources.workSeparator, this.worker()] : [], this.joint(), this.work()), CopiedPart.words(this.time())];
  }

  private copiedWork(): readonly CopiedPart[] {
    return this.copiedLines.of(LineWorkComponent, new Map<string, unknown>([["replies", this.working()], ["counted", this.counted()], ["isListed", this.isListed()]]));
  }

  private copiedEntry(entry: WorkEntry, index: number): readonly CopiedPart[] {
    const request = this.requestOf(entry);
    const loaded = Object.isNull(request) ? this.loadedOf(entry) : null;
    const isOpened = !Object.isNull(loaded);
    const isReplaced = isOpened && !Object.isNull(entry.text);
    const lead = `${entry.lead}${this.waits(entry) ? this.waitWordOf(entry) : String.empty}${this.urgentOf(entry)}`;
    const words = Object.isNull(request) ? [lead, ...isReplaced ? [] : [entry.rest]].filter(t => t.length > 0).join(Resources.workSeparator) : request.said;
    const said = isOpened && this.isNote(entry) ? []
      : [CopiedPart.words(words), ...Object.isNull(request) && entry.isRunning ? [CopiedPart.words(Resources.workRunning)] : []];
    return [...this.saysTime(entry, index) ? [CopiedPart.words(this.timeOf(entry))] : [], ...said, ...!Object.isNull(loaded) ? this.copiedBody(entry, loaded) : []];
  }

  private copiedBody(entry: WorkEntry, loaded: WorkEntry): readonly CopiedPart[] {
    const text = String.isNullOrEmpty(loaded.text) ? [] : [CopiedPart.markdown(this.linked(this.bodyOf(loaded, loaded.text)))];
    const output = String.isNullOrEmpty(loaded.output) ? [] : CopiedPart.call(this.outputOf(entry, loaded.output));
    const files = entry.files.length === 0 ? [] : this.copiedLines.of(EditedFilesComponent, new Map<string, unknown>([["edits", entry.files],
      ["fullEdits", this.lines().editsOf(loaded.message)], ["rootPath", this.folder()], ["expansion", this.expansionOf(entry)], ["hasHeader", false]]));
    const steps = entry.steps.length === 0 || entry.isThought ? [] : this.copiedLines.of(ActivityBlockComponent, new Map<string, unknown>([
      ["message", loaded.message], ["entries", loaded.steps], ["hasSummary", false], ["bodyOnly", entry.steps.length === 1], ["partial", false], ["rootPath", this.folder()],
      ["teammates", this.store.teammates()], ["expansion", this.expansionOf(entry)], ["references", this.references()], ["chatTitleOf", this.chatTitleOf]]));
    const isCut = this.cutsIn(loaded).length > 0 || this.hasCutFile(loaded);
    return [...text, ...output, ...files, ...steps, ...isCut ? [CopiedPart.missing] : []];
  }

  private cutsIn(entry: WorkEntry): readonly MessageDetail[] {
    const { kind, message, output, step, text, wakeKind } = entry;
    if (Object.isNull(text ?? output))
      return [];
    const wake = kind === WorkEntryKind.From || !Object.isNull(wakeKind) ? FormatterService.wakeDetailOf(message) : null;
    return message.details.filter(t => t.isPartial
      && (t === wake || (kind === WorkEntryKind.From ? t.kind === DetailKind.Text : t.sequence === step || t.text === text)));
  }

  private hasCutFile(entry: WorkEntry): boolean {
    return entry.message.hasEarlierDetails && this.expansionOf(entry).openOf(entry.files).length > 0 || this.cutChangesIn(entry).length > 0;
  }

  private cutChangesIn(entry: WorkEntry): readonly number[] {
    return this.expansionOf(entry).openOf(entry.files).flatMap(t => this.clipped.changesLeftOf(entry.message, t.path));
  }

  private revealFlashed(): void {
    for (const row of this.host.querySelectorAll<HTMLElement>(`${Resources.flashedEntrySelector} > ${Resources.workRowSelector}`)) {
      const top = row.getBoundingClientRect().top - this.host.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(row).scrollMarginBlockStart);
      this.rowReveal?.revealAt(this.run().first.sequence, Math.max(0, top));
      this.flashReady.emit();
    }
  }

  protected async copy(clipboard: ClipboardWriter): Promise<void> {
    const source = this.tools.copySource();
    const text = Object.isNull(source) ? this.tools.copyText() : await source();
    const isTaken = !Object.isNull(text) && await clipboard.writeTextAsync(text);
    if (isTaken)
      this.copied.show(true);
  }

  protected toggle(): void {
    const viewport = this.host.closest<HTMLElement>(Resources.listViewportSelector);
    const isPinned = this.isOpen() && !Object.isNull(viewport) && this.host.getBoundingClientRect().top < viewport.getBoundingClientRect().top;
    const end = this.host.getBoundingClientRect().bottom;
    const pinnedAt = this.head().nativeElement.getBoundingClientRect().top;
    this.lines().toggle(this.run());
    if (isPinned)
      afterNextRender({
        write: () => {
          const closed = new ResizeObserver(() => {
            closed.disconnect();
            this.keepPlace(viewport, end, pinnedAt);
          });
          closed.observe(this.host);
        }
      }, { injector: this.injector });
  }

  private keepJoinedSteps(joined: ReadonlySet<string>): void {
    const viewport = this.host.closest<HTMLElement>(Resources.listViewportSelector);
    const rows = this.rowReveal;
    if (Object.isNull(viewport) || rows?.isReaderAtEnd() !== false)
      return;
    const places = this.stepPlaces.filter(t => joined.has(t.key));
    if (places.length === 0)
      return;
    new DrawnRow(this.host, viewport, rows, this.injector).placeNext(this.drawnMoves, () => this.keepWords(rows, viewport.getBoundingClientRect(), places));
  }

  private keepWords(rows: IRowReveal, view: DOMRect, places: readonly StepPlace[]): void {
    const { top, bottom } = this.host.getBoundingClientRect();
    const was = places.findLast(t => top + t.top < view.bottom);
    if (Object.isUndefined(was) || !was.body.isConnected || bottom <= view.top)
      return;
    const isRead = top + was.bottom > view.top;
    StepPlace.of(was.body, this.host).forEach(t =>
      rows.placeAt(this.lines().hostOf(this.run()).sequence, top - view.top + (isRead ? was.movedTo(t) : was.end - t.end)));
    this.drawnMoves = rows.moves();
  }

  private keepPlace(viewport: HTMLElement, end: number, pinnedAt: number): void {
    const line = this.host.getBoundingClientRect();
    const lift = this.head().nativeElement.getBoundingClientRect().top - line.top;
    const top = end < viewport.getBoundingClientRect().bottom ? Math.max(pinnedAt - lift, end - line.height) : pinnedAt - lift;
    this.rowReveal?.placeAt(this.lines().hostOf(this.run()).sequence, top - viewport.getBoundingClientRect().top);
  }

  protected toggleEntry(entry: WorkEntry): void {
    this.lines().toggleEntry(entry, this.entries());
    if (entry.steps.length === 1)
      entry.steps.forEach(t => this.expansionOf(entry).noteOpening(t.detail.sequence, this.isEntryOpen(entry)));
  }

  protected loadedOf(entry: WorkEntry): WorkEntry | null {
    return this.loadedEntries().get(entry.key) ?? null;
  }

  protected bodyOf(loaded: WorkEntry, text: string): string {
    if (loaded.kind !== WorkEntryKind.From || !Object.isNull(FormatterService.wakeReceivedOf(loaded.message)))
      return text;
    return loaded.message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.paragraphSeparator);
  }

  protected clipOf(loaded: WorkEntry): ClippedNote | null {
    const body = String.isNullOrEmpty(loaded.text) ? loaded.output : this.bodyOf(loaded, loaded.text);
    for (const detail of this.cutsIn(loaded)) {
      const item = detail.toJson();
      for (const clip of detail.clips) {
        const value = clip.valueIn(item);
        if (Object.isString(value) && body?.includes(value.trim()) === true)
          return new ClippedNote(detail.sequence, Resources.formatOutputShown(value.length, clip.length));
      }
    }
    return null;
  }

  protected clipStateOf(entry: WorkEntry, clip: ClippedNote): ToolCallOutputState {
    return this.clipped.stateOf(entry.message.id, [clip.sequence]);
  }

  protected retryClip(entry: WorkEntry, clip: ClippedNote): void {
    void this.clipped.loadAsync(entry.message, [clip.sequence]);
  }

  protected filesStateOf(loaded: WorkEntry): ToolCallOutputState {
    if (!this.hasCutFile(loaded))
      return ToolCallOutputState.Idle;
    const { message } = loaded;
    const state = this.clipped.stateOf(message.id, this.cutChangesIn(loaded));
    const isUnread = message.hasEarlierDetails && this.store.hasUnreadRest(message.id);
    const isReading = state === ToolCallOutputState.Loading || message.hasEarlierDetails && !isUnread;
    return !isReading && (isUnread || state === ToolCallOutputState.Failed) ? ToolCallOutputState.Failed : ToolCallOutputState.Loading;
  }

  protected retryFiles(loaded: WorkEntry): void {
    const { message } = loaded;
    void this.clipped.loadAsync(message, this.cutChangesIn(loaded));
    if (message.hasEarlierDetails)
      this.store.retryRest(message);
  }

  protected isEntryOpen(entry: WorkEntry): boolean {
    return entry.isOpenable && this.lines().isEntryOpen(entry);
  }

  protected needsOpening(entry: WorkEntry): boolean {
    return entry.isOpenable && (!entry.isWhole || !Object.isNull(entry.text) && new RowBody(this.chatTitleOf, this.textReferencesOf(entry)).hasLink(entry.text) || this.cut().has(entry.key) || this.lines().isEntryOpen(entry));
  }

  protected requestOf(entry: WorkEntry): RequestEntry | null {
    return entry instanceof RequestEntry ? entry : null;
  }

  protected queuedOf(entry: WorkEntry): WaitingEntry | null {
    return this.run().waiting.find(t => t.entry.key === entry.key) ?? null;
  }

  protected waits(entry: WorkEntry): boolean {
    return this.waitingKeys().has(entry.key);
  }

  protected fromWordOf(entry: WorkEntry): string {
    return entry.names.some(t => entry.lead === Resources.formatReplyFrom(t)) ? Resources.formatReplyFrom(String.empty) : String.empty;
  }

  protected urgentOf(entry: WorkEntry): string {
    return entry.kind === WorkEntryKind.From && FormatterService.isUrgent(entry.message) ? `${Resources.workSeparator}${Resources.urgentChip}` : String.empty;
  }

  protected wordsOf(entry: WorkEntry): string {
    return [`${entry.lead}${this.waitWordOf(entry)}${this.urgentOf(entry)}`, entry.rest].filter(t => t.length > 0).join(Resources.workSeparator);
  }

  protected waitWordOf(entry: WorkEntry): string {
    return this.isSteering(entry) ? Resources.workSteers : Resources.workWaits;
  }

  protected isSteering(entry: WorkEntry): boolean {
    return entry.kind === WorkEntryKind.From && FormatterService.isSteered(entry.message);
  }

  protected describe(queued: WaitingEntry): string {
    return `${queued.lead}, ${this.timeOf(queued.entry)}`;
  }

  protected movableOf(entry: WorkEntry): number | null {
    const sequence = entry.runningCall;
    if (Object.isNull(sequence) || entry.kind !== WorkEntryKind.Command)
      return null;
    const reply = entry.message;
    const kind = this.store.kinds().find(t => t.id === reply.provenance?.requested.kind);
    if (kind?.abilities?.cellOf(ProviderAbility.MoveCommand).answer !== AbilityAnswer.Works)
      return null;
    const command = reply.details.find(t => t.sequence === sequence);
    return FormatterService.isMovable(command) ? sequence : null;
  }

  protected isMoving(entry: WorkEntry, sequence: number): boolean {
    return this.moving().has(`${entry.message.id}:${String(sequence)}`);
  }

  protected async moveCommand(entry: WorkEntry, sequence: number): Promise<void> {
    const key = `${entry.message.id}:${String(sequence)}`;
    if (this.moving().has(key))
      return;
    this.moving.update(t => new Set([...t, key]));
    try {
      await this.store.moveCommand(entry.message, sequence);
    }
    finally {
      this.moving.update(t => new Set([...t].filter(u => u !== key)));
    }
  }

  protected steerIn(queued: WaitingEntry): void {
    if (!this.isSteering(queued.entry))
      void this.store.steerWaiting(queued.reply);
  }

  protected removeFromQueue(reply: Message): void {
    void this.store.cancel(reply.id);
  }

  protected isCommand(entry: WorkEntry): boolean {
    return entry.kind === WorkEntryKind.Command;
  }

  protected isNotice(entry: WorkEntry): boolean {
    return entry.kind === WorkEntryKind.Notice;
  }

  protected isNote(entry: WorkEntry): boolean {
    return entry.kind === WorkEntryKind.Note || this.isNotice(entry) || entry.isThought;
  }

  protected hasFailed(entry: WorkEntry): boolean {
    return entry.rest.startsWith(Resources.workFailedWord);
  }

  protected timeOf(entry: WorkEntry): string {
    return this.times.time(entry.time);
  }

  protected saysTime(entry: WorkEntry, index: number): boolean {
    const previous = this.shown()[index - 1];
    return Object.isUndefined(previous) || Math.floor(Date.parse(previous.time) / Resources.minuteMilliseconds) !== Math.floor(Date.parse(entry.time) / Resources.minuteMilliseconds);
  }

  protected fullTimeOf(entry: WorkEntry): string {
    return this.times.dateTime(entry.time);
  }

  protected expansionOf(entry: WorkEntry): ReplyExpansion {
    return this.lines().expansionOf(entry) ?? this.lines().choices.expansionFor(entry.key);
  }

  protected outputOf(entry: WorkEntry, output: string): ToolCall {
    const known = this.outputs.get(entry.key);
    if (known?.output === output)
      return known;
    const call = new ToolCall(entry.key, entry.lead, ToolCallKind.RunCommand, entry.isRunning ? ToolCallStatus.Running : ToolCallStatus.Succeeded, { output });
    this.outputs.set(entry.key, call);
    return call;
  }

  protected isRunning(entry: WorkEntry): boolean {
    return entry.isRunning || entry === this.liveRow();
  }

  protected viewsOf(call: ToolCall): ToolCallViews {
    return ToolCallViews.empty.withExpanded(call, true).withAllLines(call);
  }

  private measure(list: HTMLElement): void {
    const open = new Set<string | undefined>(this.shown().filter(t => this.isEntryOpen(t)).map(t => t.key));
    this.cut.set(new Set([...list.querySelectorAll<HTMLElement>("[data-entry]")].filter(t => open.has(t.dataset["entry"])
      || RowWords.areCut(t, Resources.workRoomSelector, Resources.workArrowSelector)).map(t => t.dataset["entry"])));
  }

  protected linked(text: string): string {
    return ChatLinks.linkedWhole(text.replace(Resources.workAddressPattern, String.empty), this.chatTitleOf);
  }

  protected sourceChatOf(entry: WorkEntry): string {
    return entry.kind === WorkEntryKind.From ? FormatterService.repliedChatOf(entry.message) : entry.message.chatId;
  }

  protected textReferencesOf(entry: WorkEntry): ILinkReferenceSource | null {
    return this.textReferences().get(this.textFolderOf(entry)) ?? null;
  }

  protected openLink(opened: LinkOpenEvent, entry: WorkEntry): void {
    this.links.openLink(opened.url, opened.gesture, this.textFolderOf(entry));
  }

  protected openFile(target: string, entry: WorkEntry): void {
    this.links.openFile(target, entry.message, this.textFolderOf(entry));
  }

  private textFolderOf(entry: WorkEntry): string | null {
    return this.store.folderOf(this.sourceChatOf(entry));
  }
}
