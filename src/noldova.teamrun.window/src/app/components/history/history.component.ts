/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, Component, type ComponentRef, computed, createComponent, DestroyRef, effect, ElementRef, EnvironmentInjector, forwardRef, inject, Injector,
  input, type InputSignal, runInInjectionContext, type Signal, signal, untracked, type Type, viewChild,
  type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, type Message, MessageAuthor, type MessageDetail, MessageStatus, WorkCheck, WorkCheckState } from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  type IVirtualRowContext,
  VirtualCopyMessages,
  VirtualListAlign,
  VirtualListComponent,
  type VirtualListJump,
  VirtualListKind,
  VirtualListPosition,
  type VirtualRowCopy,
  VirtualRowDirective,
  VirtualRowEndDirective,
  VirtualRowLight
} from "@noldova/ui.components.angular";

import type { ICopiedLine } from "../../interfaces/i-copied-line";
import type { IRowReveal } from "../../interfaces/i-row-reveal";
import type { ConversationHistorySource } from "../../models/conversation-history-source";
import { HeaderGroups } from "../../models/header-groups";
import { NameFolds } from "../../models/name-folds";
import { MemberSettingsNote } from "../../models/member-settings-note";
import type { MessageFocus } from "../../models/message-focus";
import { MessageHeaders } from "../../models/message-headers";
import { NoteRows } from "../../models/note-rows";
import { ReadingPosition } from "../../models/reading-position";
import { ReplyGroups } from "../../models/reply-groups";
import { RequestFocus } from "../../models/request-focus";
import { RequestReads } from "../../models/request-reads";
import { ScrollReveal } from "../../models/scroll-reveal";
import { CopiedPart } from "../../models/copied-part";
import { CopiedRow } from "../../models/copied-row";
import { RowClass } from "../../models/row-class";
import { RowPlace } from "../../models/row-place";
import { SessionCompactedNote } from "../../models/session-compacted-note";
import { SessionResetNote } from "../../models/session-reset-note";
import { SourceLabels } from "../../models/source-labels";
import { SourceRows } from "../../models/source-rows";
import { WaitingNote } from "../../models/waiting-note";
import { WakeReceived } from "../../models/wake-received";
import type { WorkRun } from "../../models/work-run";
import { Resources } from "../../../resources";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClippedContentService } from "../../services/clipped-content.service";
import { ClockService } from "../../services/clock.service";
import { ConversationActions } from "../../services/conversation-actions";
import { CopiedLinesService } from "../../services/copied-lines.service";
import { FormatterService } from "../../services/formatter.service";
import { GroupActivityService } from "../../services/group-activity.service";
import { HistoryWarmUpService } from "../../services/history-warm-up.service";
import { LightRowsService } from "../../services/light-rows.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { PaintPacerService } from "../../services/paint-pacer.service";
import { RequestSightService } from "../../services/request-sight.service";
import { DragBarsComponent } from "../drag-bars/drag-bars.component";
import { CheckedCardComponent } from "../checked-card/checked-card.component";
import { EditedFilesComponent } from "../edited-files/edited-files.component";
import { CopiedMessageRow } from "../history-message/copied-message-row";
import { DrawnCheck } from "../history-message/drawn-check";
import { HistoryMessageComponent } from "../history-message/history-message.component";
import { HistoryWarmUpComponent } from "../history-warm-up/history-warm-up.component";
import { LightMessageRow } from "../history-message/light-message-row";
import { MemberSettingsLineComponent } from "../member-settings-line/member-settings-line.component";
import { ReplyLineComponent } from "../reply-line/reply-line.component";
import { RequestOutOfSightComponent } from "../request-out-of-sight/request-out-of-sight.component";
import { SessionCompactedLineComponent } from "../session-compacted-line/session-compacted-line.component";
import { SessionResetLineComponent } from "../session-reset-line/session-reset-line.component";
import { UsageHandOffLineComponent } from "../usage-hand-off-line/usage-hand-off-line.component";
import { WaitingLineComponent } from "../waiting-line/waiting-line.component";
import { WakeLineComponent } from "../wake-line/wake-line.component";
import { WorkCheckComponent } from "../work-check/work-check.component";
import { WorkLineComponent } from "../work-line/work-line.component";

@Component({
  selector: "nol-teamrun-history",
  imports: [ButtonComponent, DragBarsComponent, HistoryMessageComponent, MemberSettingsLineComponent, ReplyLineComponent, RequestOutOfSightComponent, SessionCompactedLineComponent,
    SessionResetLineComponent, UsageHandOffLineComponent, VirtualListComponent, VirtualRowDirective, VirtualRowEndDirective,
    WaitingLineComponent, WakeLineComponent, WorkLineComponent],
  providers: [BackgroundTaskStoreService.provider, ClippedContentService.provider, CopiedLinesService, GroupActivityService, LightRowsService, RequestSightService,
    { provide: ScrollReveal.rows, useExisting: forwardRef(() => HistoryComponent) }],
  host: { "class": "nol-type-scope", "(window:focus)": "returnFocus()" },
  templateUrl: "./history.component.html",
  styleUrls: ["../column.css", "./history.component.css"]
})
export class HistoryComponent implements IRowReveal {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly clock: ClockService = inject(ClockService);
  private readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  private readonly formatter: FormatterService = inject(FormatterService);
  protected readonly dragBars: Signal<DragBarsComponent | undefined> = viewChild(DragBarsComponent);
  private readonly list: Signal<VirtualListComponent<Message> | undefined> = viewChild<VirtualListComponent<Message>>(VirtualListComponent);
  protected readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly environment: EnvironmentInjector = inject(EnvironmentInjector);
  private readonly lightRows: LightRowsService = inject(LightRowsService);
  private readonly copiedLines: CopiedLinesService = inject(CopiedLinesService);
  private readonly pacer: PaintPacerService = inject(PaintPacerService);
  private readonly isTabPainted: WritableSignal<boolean> = signal(true);
  private readonly drawnChecks: WritableSignal<ReadonlyMap<string, DrawnCheck>> = signal(new Map());
  private samples: readonly ComponentRef<unknown>[] = [];
  private stopFlash: (() => void) | null = null;
  private stopSave: (() => void) | null = null;
  private stopPaint: (() => void) | null = null;
  private rowWait: AbortController = new AbortController();
  private flashChatId: string | null = null;
  private isAtReveal: boolean = false;
  private shapedRows: SourceRows | null = null;
  private leftFocusMove: (() => void) | null = null;
  protected readonly isOpening: WritableSignal<boolean> = signal(false);
  protected readonly drawnChatId: WritableSignal<string> = signal(String.empty);
  private readonly opensAtMessage: WritableSignal<boolean> = signal(false);
  private readonly openingLength: WritableSignal<number> = signal(0);

  public readonly chatId: InputSignal<string> = input.required<string>();
  public readonly isReaderAtEnd: WritableSignal<boolean> = signal(true);
  public readonly moves: WritableSignal<number> = signal(0);

  protected readonly resources: typeof Resources = Resources;
  protected readonly feed: VirtualListKind = VirtualListKind.Feed;
  protected readonly outlined: ButtonVariant = ButtonVariant.Outlined;
  protected readonly source: WritableSignal<ConversationHistorySource | null> = signal(null);
  protected readonly position: WritableSignal<VirtualListPosition | null> = signal(null);
  protected readonly flashId: WritableSignal<string | null> = signal(null);
  protected readonly flashStart: WritableSignal<Date | null> = signal(null);
  protected readonly flashesPlan: WritableSignal<boolean> = signal(false);
  protected readonly flashStep: WritableSignal<number | null> = signal(null);
  protected readonly flashText: WritableSignal<string | null> = signal(null);
  protected readonly flashRowId: Signal<string | null> = computed(() => {
    const id = this.flashId();
    return Object.isNull(id) ? null : this.store.steeredIntoOf(id) ?? id;
  });
  protected readonly rows: WritableSignal<SourceRows | null> = signal(null);
  protected readonly lastRowId: Signal<string | undefined> = computed(() => this.rows()?.lastShownWhere(t => this.isPassedOver(t)));
  protected readonly rowOpenedAtEnd: Signal<string | undefined> = computed(() =>
    this.isOpening() && this.isReaderAtEnd() && !this.opensAtMessage()
      ? this.rows()?.lastShownWhere(t => this.isPassedOver(t) || this.hasJustBegun(t), this.openingLength()) : undefined);
  protected readonly noteRows: WritableSignal<NoteRows | null> = signal(null);
  protected readonly nameFolds: WritableSignal<NameFolds | null> = signal(null);
  protected readonly isRowHidden: (item: Message) => boolean = (item: Message): boolean => this.isHidden(item) || this.nameFolds()?.hides(item) === true;
  private readonly isHidden: (item: Message) => boolean = (item: Message): boolean => this.isTurnHidden(item)
    || this.rows()?.hides(item) === true || !Object.isNull(this.replyBefore(item));
  protected readonly chatReplyOf: (item: Message) => WakeReceived | null = (item: Message): WakeReceived | null => {
    const received = item.author === MessageAuthor.User ? FormatterService.wakeReceivedOf(item) : null;
    return !Object.isNull(received) && received.isChatReply() ? received : FormatterService.startedElsewhereOf(item);
  };
  protected readonly wakeOf: (item: Message) => WakeReceived | null = (item: Message): WakeReceived | null => {
    const received = item.author === MessageAuthor.User ? FormatterService.wakeReceivedOf(item) : null;
    return Object.isNull(received) || received.isChatReply() ? null : received;
  };
  protected readonly flashedRepliesOf: (item: Message, received: WakeReceived) => readonly number[] = (item: Message, received: WakeReceived): readonly number[] =>
    item.id === this.flashRowId() ? received.repliesHolding(this.flashText()) : [];
  protected readonly flashedEntryOf: (run: WorkRun) => string | null = (run: WorkRun): string | null =>
    run.entryHolding([this.flashId(), this.flashRowId()], this.flashStep(), this.flashText())?.key ?? null;
  protected readonly shownOf: (item: Message) => Message = (item: Message): Message => this.clipped.withLoaded(item);
  protected readonly usageHandOffOf: (item: Message) => MessageDetail | null = (item: Message): MessageDetail | null => FormatterService.usageHandOffOf(item);
  protected readonly sessionResetOf: (item: Message) => SessionResetNote | null = (item: Message): SessionResetNote | null => SessionResetNote.of(item);
  protected readonly memberSettingsOf: (item: Message) => MemberSettingsNote | null = (item: Message): MemberSettingsNote | null => MemberSettingsNote.of(item);
  protected readonly sessionCompactedOf: (item: Message) => SessionCompactedNote | null = (item: Message): SessionCompactedNote | null =>
    SessionCompactedNote.of(item);
  protected readonly waitingOf: (item: Message) => WaitingNote | null = (item: Message): WaitingNote | null => WaitingNote.of(item);
  private readonly waitingNotes: Signal<readonly WaitingNote[]> = computed(() => {
    const source = this.source();
    source?.revision();
    return (source?.held ?? []).map(t => WaitingNote.of(t)).filter(t => !Object.isNull(t));
  }, { equal: (a, b) => a.length === b.length && a.every((t, index) => t.messageId === b[index]?.messageId && t.chatId === b[index]?.chatId) });
  protected readonly otherNoteOf: (item: Message) => MessageDetail | null = (item: Message): MessageDetail | null => FormatterService.teamRunNoteOf(item);
  protected readonly lightRowOf: (context: IVirtualRowContext<Message>) => VirtualRowLight | null = (context: IVirtualRowContext<Message>) =>
    untracked(() => this.drawLight(context));
  protected readonly groups: WritableSignal<ReplyGroups | null> = signal(null);
  protected readonly headerGroups: WritableSignal<HeaderGroups | null> = signal(null);
  private readonly place: RowPlace = new RowPlace(this.groups, this.headerGroups, this.nameFolds, this.rows, this.noteRows, this.isReaderAtEnd);
  protected readonly copyMessages: VirtualCopyMessages = new VirtualCopyMessages(Resources.copyMessagesLoading, Resources.copyMessagesFailed, Resources.copyMessagesTooMany);
  protected readonly copiedRowOf: (item: Message) => VirtualRowCopy | null = (item: Message) => untracked(() => this.copyRow(item));
  protected readonly groupActivity: GroupActivityService = inject(GroupActivityService);
  protected readonly isEmpty: Signal<boolean> = computed(() => this.source()?.length() === 0);
  protected readonly isBusy: Signal<boolean> = computed(() => this.store.isWorking(this.chatId()));
  protected readonly offersFolder: Signal<boolean> = computed(() => this.store.loaded() && this.store.projects().length === 0
    && Object.isNull(this.store.conversation(this.chatId())?.attachedFolder ?? null));

  public constructor() {
    effect(onCleanup => {
      const id = this.chatId();
      if (this.store.loaded())
        onCleanup(untracked(() => this.store.showConversation(id)));
    });
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.moves.update(t => t + 1);
      this.endFlash();
      this.stopPaint?.();
      this.samples.forEach(t => t.destroy());
    });
    this.lightRows.watch(this.host);
    inject(HistoryWarmUpService).schedule(this.environment, this.injector, destroyRef);
    effect(() => {
      const id = this.chatId();
      this.leftFocusMove = null;
      untracked(() => this.tasks.watch(id));
    });
    effect(() => {
      const id = this.chatId();
      if (!Object.isNull(this.flashChatId) && this.flashChatId !== id)
        untracked(() => this.endFlash());
    });
    effect(onCleanup => {
      const history = this.store.historyOf(this.chatId());
      if (Object.isNull(history))
        untracked(() => this.paintTabFirst());
      if (Object.isNull(history) || !this.isTabPainted())
        return;
      onCleanup(history.keepAround(() => this.drawnRows(), () => this.hasSelection()));
      untracked(() => this.start(history));
    });
    effect(() => {
      const focus = this.store.focus();
      const list = this.list();
      const count = this.source()?.length() ?? 0;
      if (!Object.isUndefined(list) && !Object.isNull(focus) && focus.conversationId === this.chatId() && focus.sequence < count)
        untracked(() => this.reveal(focus));
    });
    effect(() => {
      const rows = this.rows();
      if (Object.isNull(rows) || this.isOpening())
        return;
      ChatDetails.otherChatsOpen();
      rows.shape();
      if (this.shapedRows === rows)
        untracked(() => this.holdReader(rows));
      this.shapedRows = rows;
    });
    RequestReads.follow(this.store, () => this.waitingNotes());
    effect(() => {
      const outdated = new Map([...this.drawnChecks()].filter(([, t]) => t.isOutdated));
      if (outdated.size > 0)
        untracked(() => this.drawChecksAgain(outdated));
    });
    effect(() => {
      if (this.list()?.isSettled() === true)
        this.isOpening.set(false);
    });
    effect(() => {
      const id = this.flashRowId();
      const source = this.source();
      const rows = this.rows();
      const folds = this.nameFolds();
      if (Object.isNull(id) || Object.isNull(source) || Object.isNull(rows) || Object.isNull(folds) || !Object.isNull(this.flashStart()))
        return;
      source.revision();
      const message = source.find(id);
      if (Object.isNull(message))
        return;
      const run = rows.work.runOf(message);
      const first = (run?.first ?? message).sequence;
      const name = folds.closedNameOver(message);
      if (!Object.isNull(name))
        untracked(() => {
          folds.setOpen(name, true);
          this.revealAt(first, 0);
        });
      untracked(() => folds.openSteer(message, this.flashId()));
      if (!Object.isNull(run) && rows.isFolded(message))
        untracked(() => {
          rows.show(message);
          this.revealAt(first, 0);
        });
    });
  }

  public revealPart(index: number, part: Element): void {
    this.revealIn(index, VirtualListAlign.Nearest, part);
  }

  public revealAt(index: number, top: number): void {
    this.revealIn(index, VirtualListAlign.Start, top - Resources.jumpMarkRoom);
  }

  public placeAt(index: number, top: number): void {
    this.revealIn(index, VirtualListAlign.Start, -top);
  }

  public holdPart(index: number, part: Element): void {
    this.list()?.hold(index, part);
  }

  private revealIn(index: number, align: VirtualListAlign, part: number | Element): void {
    this.moves.update(t => t + 1);
    this.list()?.reveal(index, align, part);
  }

  protected approachPointer(target: EventTarget | null): void {
    const isInRow = target instanceof Element && !Object.isNull(target.closest(Resources.listRowSelector));
    this.groupActivity.pointedId.set(this.messageIdAt(target) ?? (isInRow ? Resources.otherRowId : null));
  }

  protected approachFocus(target: EventTarget | null): void {
    this.groupActivity.focusedId.set(this.messageIdAt(target));
    this.groupActivity.isFocusVisible.set(target instanceof Element && target.matches(Resources.focusVisibleSelector));
  }

  protected leaveFocus(event: FocusEvent, rows: SourceRows): void {
    this.approachFocus(event.relatedTarget);
    const move = this.requestFocusMoveOf(event.target, rows) ?? this.lineFocusMoveOf(event.target, rows);
    const isWindowLeft = event.target === this.host.ownerDocument.activeElement;
    this.leftFocusMove = isWindowLeft ? move : null;
    if (!isWindowLeft && !Object.isNull(move))
      afterNextRender(move, { injector: this.injector });
  }

  protected returnFocus(): void {
    const move = this.leftFocusMove;
    this.leftFocusMove = null;
    move?.();
  }

  private messageIdAt(target: EventTarget | null): string | null {
    return HistoryComponent.partAt(target, Resources.messageIdSelector)?.getAttribute(Resources.messageIdAttribute) ?? null;
  }

  private static partAt(target: EventTarget | null, selector: string): Element | null {
    return target instanceof Element ? target.closest(selector) : null;
  }

  protected placeOf(item: Message, rows: SourceRows, previousEnd: string | null): readonly string[] {
    const after = this.runBelow(item, rows);
    return RowClass.namesOf([
      new RowClass(Resources.lastRowRowClass, item.id === this.lastRowId()),
      new RowClass(Resources.afterLineRowClass, !Object.isNull(previousEnd)),
      new RowClass(Resources.afterWorkRowClass, this.isAfterWork(item, rows)),
      new RowClass(Resources.beforeWorkRowClass, !Object.isNull(after)),
      new RowClass(Resources.beforeWaitingRowClass, !Object.isNull(after) && rows.work.showsOnlyWaiting(after)),
      new RowClass(Resources.beforeOwnLineRowClass, !Object.isNull(after) && this.headerGroups()?.spans(after) !== true),
      new RowClass(Resources.beforeBoxRowClass, this.isBeforeBox(item, rows))
    ]);
  }

  protected isAfterWork(item: Message, rows: SourceRows): boolean {
    const run = rows.work.runBefore(item);
    return !Object.isNull(run) && this.nameFolds()?.hidesLine(run) !== true;
  }

  protected isBeforeBox(item: Message, rows: SourceRows): boolean {
    let next = rows.source.rowAt(item.sequence + 1);
    while (!Object.isNull(next) && this.isRowHidden(next))
      next = rows.source.rowAt(next.sequence + 1);
    return !Object.isNull(next) && MessageHeaders.isOwnWords(next);
  }

  protected runBelow(item: Message, rows: SourceRows): WorkRun | null {
    const run = rows.work.runAfter(item);
    return Object.isNull(run) || this.nameFolds()?.hidesLine(run) === true ? null : run;
  }

  private drawLight({ $implicit: item, labelId, previousEnd }: IVirtualRowContext<Message>): VirtualRowLight | null {
    const rows = this.rows();
    if (Object.isNull(rows) || item.id === this.lastRowId() || item.id === this.flashRowId() || !this.isMessageRow(item, rows))
      return null;
    const row = runInInjectionContext(this.injector, () => new LightMessageRow(this.shownOf(item), this.place));
    const look = row.look();
    if (Object.isNull(look))
      return null;
    const element = this.lightRows.draw(look, labelId, this.placeOf(item, rows, previousEnd));
    if (Object.isNull(element))
      return null;
    if (this.samples.length === 0)
      this.samples = this.createSamples();
    if (!Object.isNull(look.files))
      this.drawnChecks.update(t =>
        new Map([...t].filter(([id]) => id !== item.id).slice(1 - Resources.lightCopyLimit)).set(item.id, new DrawnCheck(row, element)));
    return new VirtualRowLight(element, row.end);
  }

  private drawChecksAgain(outdated: ReadonlyMap<string, DrawnCheck>): void {
    const source = this.source();
    this.drawnChecks.update(t => new Map([...t].filter(([id]) => !outdated.has(id))));
    source?.held.filter(t => outdated.get(t.id)?.isShown === true).forEach(t => source.reportUpdated(t.sequence, 1));
  }

  private isMessageRow(item: Message, rows: SourceRows): boolean {
    return [rows.workLineOf(item), this.usageHandOffOf(item), this.sessionResetOf(item), this.memberSettingsOf(item), this.sessionCompactedOf(item),
      this.waitingOf(item), this.wakeOf(item), this.chatReplyOf(item), this.otherNoteOf(item)].every(t => Object.isNull(t));
  }

  private copyRow(item: Message): VirtualRowCopy | null {
    const rows = this.rows();
    return Object.isNull(rows) || this.isRowCut(item, rows) ? null : new CopiedRow(() => this.copiedPartsOf(item, rows));
  }

  private isRowCut(item: Message, rows: SourceRows): boolean {
    return this.messagesIn(item, rows).some(t => HistoryComponent.isHeldInPart(t)) && new CopiedRow(() => this.copiedPartsOf(item, rows)).isCut;
  }

  private messagesIn(item: Message, rows: SourceRows): readonly Message[] {
    const run = rows.workLineOf(item);
    if (!Object.isNull(run))
      return [...run.listed, ...run.waiting.flatMap(t => t.entries)].filter(t => rows.work.isEntryOpen(t)).map(t => t.message);
    const groups = [this.headerGroups()].filter(t => !Object.isNull(t));
    const parts = groups.flatMap(t => [t.partOf(item), t.partBeforeSteer(item)]).filter(t => !Object.isNull(t));
    const folded = [this.nameFolds()].filter(t => !Object.isNull(t)).flatMap(folds => parts.flatMap(t => folds.repliesFoldedWith(t.first)));
    return [item, ...this.store.steersOf(item.id), ...parts.flatMap(t => t.members), ...folded];
  }

  private copiedPartsOf(item: Message, rows: SourceRows): readonly CopiedPart[] {
    const run = rows.workLineOf(item);
    if (!Object.isNull(run))
      return this.copyLine(WorkLineComponent, [["run", run], ["headerGroups", this.headerGroups()], ["lines", rows.work], ["rows", rows]]);
    return this.isMessageRow(item, rows) ? this.copiedMessage(this.shownOf(item)).parts() : this.copyNote(item, rows);
  }

  private copyNote(item: Message, rows: SourceRows): readonly CopiedPart[] {
    const [handOff, reset, settings, compacted] = [this.usageHandOffOf(item), this.sessionResetOf(item), this.memberSettingsOf(item), this.sessionCompactedOf(item)];
    if (!Object.isNull(handOff))
      return [CopiedPart.block(handOff.text)];
    if (!Object.isNull(reset))
      return this.copyLine(SessionResetLineComponent, [["note", reset]]);
    if (!Object.isNull(settings))
      return this.copyLine(MemberSettingsLineComponent, [["note", settings]]);
    if (!Object.isNull(compacted))
      return this.copyLine(SessionCompactedLineComponent, [["note", compacted]]);
    const [waiting, wake, answered] = [this.waitingOf(item), this.wakeOf(this.shownOf(item)), this.chatReplyOf(item)];
    if (!Object.isNull(waiting))
      return this.copyLine(WaitingLineComponent, [["note", waiting], ["noteId", item.id], ["historyChatId", this.chatId()]]);
    if (!Object.isNull(wake))
      return this.copyLine(WakeLineComponent, [["message", this.shownOf(item)], ["received", wake], ["state", null], ["alone", true]]);
    if (!Object.isNull(answered))
      return answered.replies.flatMap((reply, index) => this.copyLine(ReplyLineComponent, [["message", item], ["received", answered], ["reply", reply], ["replyIndex", index],
        ["rows", rows], ["replyRow", null], ["counted", false]]));
    return [this.otherNoteOf(item)].filter(t => !Object.isNull(t)).map(t => CopiedPart.block(t.text));
  }

  private copyLine(type: Type<ICopiedLine>, inputs: readonly (readonly [string, unknown])[]): readonly CopiedPart[] {
    return this.copiedLines.of(type, new Map(inputs));
  }

  private copiedMessage(message: Message): CopiedMessageRow {
    return runInInjectionContext(this.injector, () => new CopiedMessageRow(message, this.place, this.copiedLines, this.injector));
  }

  private static isHeldInPart(message: Message): boolean {
    return message.hasEarlierDetails || message.details.some(t => t.isPartial);
  }

  private createSamples(): readonly ComponentRef<unknown>[] {
    const place = { environmentInjector: this.environment, elementInjector: this.injector };
    const chat = createComponent(HistoryWarmUpComponent, place);
    const card = createComponent(EditedFilesComponent, place);
    card.setInput(Resources.editsInput, []);
    const id = Resources.historyWarmUpTag;
    const check = createComponent(WorkCheckComponent, place);
    check.setInput(Resources.chatIdInput, this.chatId());
    check.setInput(Resources.messageIdInput, id);
    check.setInput(Resources.writerInput, String.empty);
    const checked = createComponent(CheckedCardComponent, place);
    checked.setInput(Resources.workInput, new WorkCheck(id, id, id, id, id, id, WorkCheckState.Done, String.empty));
    checked.setInput(Resources.timeInput, String.empty);
    const samples = [chat, card, check, checked];
    for (const sample of samples)
      sample.changeDetectorRef.detectChanges();
    return samples;
  }

  private isPassedOver(id: string): boolean {
    return this.groupActivity.isBlank(id) || this.isFoldedAway(id);
  }

  private hasJustBegun(id: string): boolean {
    const message = this.rows()?.source.find(id);
    return !Object.isNullOrUndefined(message) && this.formatter.isActive(message) && message.details.length === 0 && !message.hasEarlierDetails;
  }

  private isFoldedAway(id: string): boolean {
    const message = this.rows()?.source.find(id);
    return !Object.isNullOrUndefined(message) && this.nameFolds()?.hides(message) === true;
  }

  protected openFolder(): Promise<void> {
    return ConversationActions.openProject(this.context, this.store);
  }

  protected jumpToLatest(jump: VirtualListJump): void {
    this.moves.update(t => t + 1);
    this.store.leaveMessageShow(this.chatId());
    if (this.source()?.holdsNewest() !== false)
      return;
    jump.holdForSource();
    const moves = this.moves();
    void this.store.showLatest(this.chatId(), () => this.moves() === moves).then(isShown => {
      if (!isShown)
        jump.release();
    });
  }

  protected remember(position: VirtualListPosition): void {
    this.isOpening.set(false);
    this.isReaderAtEnd.set(position.isFollowing);
    if (!Object.isNull(position.key))
      this.store.rememberPosition(this.chatId(), new ReadingPosition(position.key, position.index, position.distance, position.isFollowing));
    else if (position.isFollowing)
      this.store.rememberPosition(this.chatId(), null);
    else
      return;
    this.saveSoon();
  }

  protected startFlash(): void {
    this.flashStart.set(new Date(this.clock.now()));
    this.stopFlash = this.clock.after(Resources.flashMilliseconds, () => this.endFlash());
  }

  private saveSoon(): void {
    if (!Object.isNull(this.stopSave))
      this.stopSave();
    this.stopSave = this.clock.after(Resources.positionSaveMilliseconds, () => {
      this.stopSave = null;
      void this.store.savePositions();
    });
  }

  private reveal(focus: MessageFocus): void {
    const source = this.source();
    const shown = source?.find(this.store.steeredIntoOf(focus.messageId) ?? focus.messageId) ?? null;
    const row = Object.isNull(shown) ? null : this.rows()?.work.holderOf(shown) ?? this.replyBefore(shown) ?? shown;
    const run = Object.isNull(row) ? null : this.rows()?.work.runOf(row) ?? null;
    const sequence = run?.first.sequence ?? row?.sequence ?? focus.sequence;
    source?.ask(sequence);
    this.revealAt(sequence, 0);
    this.endFlash();
    this.isAtReveal = true;
    this.flashId.set(focus.messageId);
    this.flashesPlan.set(focus.isPlan);
    this.flashStep.set(focus.step);
    this.flashText.set(focus.text);
    this.flashChatId = focus.conversationId;
    this.rowWait = new AbortController();
    for (const type of Resources.viewMoveEvents)
      this.host.addEventListener(type, () => this.leaveReveal(), { passive: true, signal: this.rowWait.signal });
    this.store.focusMessage(null);
  }

  private leaveReveal(): void {
    this.isAtReveal = false;
    if (Object.isNull(this.flashStart()))
      this.endFlash();
  }

  private endFlash(): void {
    if (!Object.isNull(this.stopFlash))
      this.stopFlash();
    this.stopFlash = null;
    this.rowWait.abort();
    this.flashChatId = null;
    this.isAtReveal = false;
    this.flashId.set(null);
    this.flashesPlan.set(false);
    this.flashStep.set(null);
    this.flashText.set(null);
    this.flashStart.set(null);
  }

  private replyBefore(item: Message): Message | null {
    return this.noteRows()?.replyBefore(item) ?? null;
  }

  private holdReader(rows: SourceRows): void {
    const list = this.list();
    const view = this.host.querySelector(Resources.listViewportSelector);
    if (Object.isUndefined(list) || Object.isNull(view) || this.isOpening() || this.isAtReveal || list.isAligning())
      return;
    const shown = view.getBoundingClientRect();
    for (const row of [...view.querySelectorAll(Resources.listRowSelector)].filter(t => HistoryComponent.isInView(t, shown))) {
      const index = Number(row.getAttribute(Resources.listRowAttribute));
      const message = rows.source.heldAt(index);
      const part = Object.isNull(message) || this.isRowHidden(message) ? undefined
        : HistoryComponent.partsInView(row, shown).find(t => HistoryComponent.staysShown(rows, message, t));
      if (!Object.isUndefined(part)) {
        this.holdPart(index, part);
        return;
      }
    }
  }

  private lineFocusMoveOf(left: EventTarget | null, rows: SourceRows): (() => void) | null {
    const button = HistoryComponent.partAt(left, Resources.lineButtonSelector);
    if (Object.isNull(button))
      return null;
    const index = Number(button.closest(Resources.listRowSelector)?.getAttribute(Resources.listRowAttribute));
    const message = rows.source.heldAt(index);
    return () => {
      if (Object.isNull(message) || button.isConnected || !this.isFocusLost())
        return;
      const buttons = [this.nameFolds()?.closedNameOver(message), rows.work.runOf(message)?.host].filter(t => !Object.isNullOrUndefined(t))
        .map(t => this.host.querySelector<HTMLElement>(Resources.formatGroupButtonSelector(t.sequence)));
      const next = [...this.host.querySelectorAll<HTMLElement>(Resources.listArticleSelector)]
        .find(t => Number(t.parentElement?.getAttribute(Resources.listRowAttribute)) > index);
      [...buttons, next].find(t => !Object.isNullOrUndefined(t))?.focus({ preventScroll: true });
    };
  }

  private requestFocusMoveOf(left: EventTarget | null, rows: SourceRows): (() => void) | null {
    const id = HistoryComponent.partAt(left, Resources.requestLineSelector)?.getAttribute(Resources.waitingNoteAttribute) ?? null;
    const note = Object.isNull(id) ? null : rows.source.find(id);
    if (Object.isNull(note))
      return null;
    return () => {
      const run = rows.work.runOf(note);
      const holder = rows.work.holderOf(note);
      const requests = run?.requests ?? (Object.isNull(holder) ? [] : rows.work.requestsIn(holder));
      if (requests.length === 0 || !this.isFocusLost())
        return;
      const isAnsweredHere = requests.some(t => t.message.id === note.id && this.store.isAnsweredHere(t.row.approval.id));
      if (isAnsweredHere && RequestFocus.moveOn(this.context, this.chatId(), [this.host]))
        return;
      const lines = [run?.host, ...Object.isNull(holder) ? [] : [rows.work.lineWith(holder)?.host, this.headerGroups()?.partOf(holder).first]]
        .filter(t => !Object.isNullOrUndefined(t)).map(t => Resources.formatGroupButtonSelector(t.sequence));
      const own = Object.isNull(holder) ? [] : [Resources.formatRequestButtonSelector(holder.sequence)];
      [...lines, ...own].map(t => this.host.querySelector<HTMLElement>(t)).find(t => !Object.isNull(t))?.focus({ preventScroll: true });
    };
  }

  private isFocusLost(): boolean {
    const { activeElement, body } = this.host.ownerDocument;
    return [body, ...this.host.querySelectorAll(Resources.lostFocusSelector)].some(t => t === activeElement);
  }

  private drawnRows(): readonly number[] {
    const view = this.host.querySelector(Resources.listViewportSelector);
    return [...this.host.querySelectorAll(Resources.listRowSelector)].filter(t => t.closest(Resources.listViewportSelector) === view)
      .map(t => Number(t.getAttribute(Resources.listRowAttribute)));
  }

  private hasSelection(): boolean {
    const selection = this.host.ownerDocument.getSelection();
    return !Object.isNull(selection) && !selection.isCollapsed && selection.containsNode(this.host, true);
  }

  private paintTabFirst(): void {
    if (this.drawnChatId() !== this.chatId()) {
      this.rows.set(null);
      this.source.set(null);
    }
    this.stopPaint?.();
    this.isTabPainted.set(this.host.ownerDocument.hidden);
    this.stopPaint = this.isTabPainted() ? null : this.pacer.afterPaint(() => this.isTabPainted.set(true));
  }

  private start(source: ConversationHistorySource): void {
    this.isOpening.set(true);
    this.drawnChatId.set(this.chatId());
    this.opensAtMessage.set(this.store.opensAtMessage(this.chatId()));
    const rows = new SourceRows(source, this.store.sourceChoicesOf(this.chatId()), this.store, this.formatter,
      new SourceLabels(this.store, OrganizationCatalog.of(this.context)), t => this.isTurnHidden(t), t => this.chatReplyOf(t),
      t => this.tasks.runningOf(t),
      t => this.headerGroups()?.joins(t) === true && this.nameFolds()?.isClosed(t) !== true, t => this.nameFolds()?.isRowOpen(t) === true);
    this.rows.set(rows);
    this.noteRows.set(new NoteRows(rows, t => this.isTurnHidden(t)));
    const pending = this.store.pendingPositionOf(this.chatId());
    this.store.consumePosition(this.chatId());
    this.isReaderAtEnd.set(Object.isNull(pending) || pending.isFollowing);
    this.position.set(Object.isNull(pending) ? null : new VirtualListPosition(pending.sequence, pending.messageId, pending.distance, pending.isFollowing));
    const headers = new MessageHeaders(this.store, this.formatter, this.tasks);
    const groups = new ReplyGroups(t => source.rowAt(t), t => this.isTurnHidden(t) || rows.isWork(t) || !Object.isNull(rows.work.holderOf(t))
      || !Object.isNull(this.replyBefore(t)),
      (before, t, beforeSteer) => rows.leavesLine(t) || headers.keepsName(before, t, beforeSteer), t => rows.work.isOnReplyAbove(t));
    this.groups.set(groups);
    const headerGroups = new HeaderGroups(rows, groups, headers, this.formatter, this.isHidden);
    this.headerGroups.set(headerGroups);
    this.nameFolds.set(new NameFolds(rows, headerGroups, this.formatter, this.store.sourceChoicesOf(this.chatId()), this.isReaderAtEnd));
    this.openingLength.set(source.length());
    this.source.set(source);
  }

  private static staysShown(rows: SourceRows, message: Message, part: Element): boolean {
    const line = part.closest<HTMLElement>(Resources.replyLineSelector);
    if (!Object.isNull(part.closest(Resources.pinnedLineHeadSelector)))
      return false;
    return Object.isNull(line) || Object.isNull(part.closest(Resources.sentTextSelector)) || rows.isLineOpen(message, Number(line.dataset[Resources.lineField]));
  }

  private static partsInView(row: Element, view: DOMRect): readonly Element[] {
    const parts = [...row.querySelectorAll(Resources.innermostElementSelector)].filter(t => HistoryComponent.isInView(t, view));
    return parts.length > 0 ? parts : [...row.querySelectorAll(Resources.anyElementSelector)].filter(t => HistoryComponent.isInView(t, view)).slice(-1);
  }

  private static isInView(element: Element, view: DOMRect): boolean {
    const box = element.getBoundingClientRect();
    return box.height > 0 && box.bottom >= view.top + 1 && box.top < view.bottom;
  }

  private isTurnHidden(item: Message): boolean {
    return this.isMovedEmpty(item) || !Object.isNull(FormatterService.steeredIntoOf(item)) || item.isReadElsewhere
      || FormatterService.startsTurn(item) && !HistoryComponent.isChatReply(item);
  }

  private isMovedEmpty(item: Message): boolean {
    return item.status === MessageStatus.Moved && item.attachments.length === 0 && item.details.every(t => t.kind === DetailKind.Error)
      && this.store.steersOf(item.id).length === 0;
  }

  private static isChatReply(item: Message): boolean {
    return FormatterService.wakeReceivedOf(item)?.isChatReply() === true;
  }
}
