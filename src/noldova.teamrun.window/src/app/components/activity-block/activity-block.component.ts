/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, type InputSignal, type OnInit, output,
  type OutputEmitterRef, type Signal, signal, untracked, type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { NgTemplateOutlet } from "@angular/common";
import { ContentClip, DetailKind, type FileChangeSummary, type Message, MessageDetail, type PermissionPayload, Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";
import {
  AnnouncementPoliteness, Announcer, ButtonComponent, ButtonSize, ButtonVariant, GraphemeText, type ILinkReferenceSource, type LinkMenuEvent, type LinkOpenEvent, MarkdownLinkSchemes,
  type MentionCandidate, type Plan, PlanComponent, ShellRunOutputDirective, type ShellRunState,
  TextReveal, type ToolCall, ToolCallComponent, ToolCallOutputDirective, ToolCallOutputState,
  ToolCallStatus, ToolCallViews
} from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import type { ICopiedLine } from "../../interfaces/i-copied-line";
import type { IRowReveal } from "../../interfaces/i-row-reveal";
import type { IShellRunAt } from "../../interfaces/i-shell-run-at";
import { ActivityEntry } from "../../models/activity-entry";
import { ActivityRow } from "../../models/activity-row";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import { CopiedPart } from "../../models/copied-part";
import type { ActivityStep } from "../../models/activity-step";
import { KeptRows } from "../../models/kept-rows";
import type { ModelCatalog } from "../../models/model-catalog";
import { OpeningPace } from "../../models/opening-pace";
import { ReplyExpansion } from "../../models/reply-expansion";
import { RowBody } from "../../models/row-body";
import { ScrollReveal } from "../../models/scroll-reveal";
import { SentRow } from "../../models/sent-row";
import type { StepRoster } from "../../models/step-roster";
import { TitleReveal } from "../../models/title-reveal";
import type { ViewedImage } from "../../models/viewed-image";
import { ChatDetails } from "../../services/chat-details";
import { ClippedContentService } from "../../services/clipped-content.service";
import { WorkLines } from "../../models/work-lines";
import { FormatterService } from "../../services/formatter.service";
import { MotionPreferenceService } from "../../services/motion-preference.service";
import { PaintPacerService } from "../../services/paint-pacer.service";
import { Resources } from "../../../resources";
import { ImagePreviewComponent } from "../image-preview/image-preview.component";
import { InlineTerminalComponent } from "../inline-terminal/inline-terminal.component";
import { OutputStartDirective } from "../output-start.directive";
import { RowWords } from "../row-words";

@Component({
  selector: "nol-teamrun-activity-block",
  imports: [ButtonComponent, ImagePreviewComponent, InlineTerminalComponent, MarkdownViewComponent, NgTemplateOutlet, OutputStartDirective, PlanComponent, ShellRunOutputDirective, ToolCallComponent,
    ToolCallOutputDirective],
  templateUrl: "./activity-block.component.html",
  styleUrls: ["../note-line.css", "../raw-output.css", "../running-dot.css", "../thought-text.css", "./activity-block.component.css"]
})
export class ActivityBlockComponent implements OnInit, ICopiedLine {
  private static readonly textPath: string = ContentClip.pathOf([ProtocolResources.textField]);
  private static readonly sentTextPath: string = ContentClip.pathOf([ProtocolResources.payloadField, ProtocolResources.servedInputField, Resources.sentTextField]);

  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  private readonly motion: MotionPreferenceService = inject(MotionPreferenceService);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector: Injector = inject(Injector);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly noRuns: ReadonlySet<number> = new Set();
  private readonly noRunStates: ReadonlyMap<number, ShellRunState> = new Map();
  private endedCalls: ReadonlyMap<string, boolean> = new Map();
  private readonly rowReveal: IRowReveal | null = inject(ScrollReveal.rows, { optional: true });
  private readonly reveals: Map<number, TextReveal> = new Map();
  private readonly texts: Map<number, GraphemeText> = new Map();
  private readonly frame: WritableSignal<number> = signal(0);
  private readonly titleReveal: TitleReveal = new TitleReveal(() => this.frame.update(t => t + 1));
  private readonly titles: Signal<ReadonlyMap<string, string>> = computed(() => new Map(this.formatter.callsOf(this.message(),
    this.entries().filter(t => t.detail.kind !== DetailKind.Text && t.detail.kind !== DetailKind.Reasoning), this.rootPath(),
    false, false, null, undefined, [], null, this.roster())
    .flatMap(t => ActivityBlockComponent.treeOf(t)).map(t => [t.id, t.title] as const)));
  private readonly keptRows: KeptRows = new KeptRows();
  private readonly pace: OpeningPace = new OpeningPace(inject(PaintPacerService));
  private readonly roster: Signal<StepRoster> = computed(() => this.formatter.rosterOf(this.message(), this.teammates()));
  private initial: ReadonlySet<number> = new Set();
  private initialTitles: ReadonlySet<string> = new Set();
  private wasStreaming: boolean = false;
  private sizing: ResizeObserver | null = null;
  private pressedStep: string | null = null;
  private bareStep: string | null = null;

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly entries: InputSignal<readonly ActivityEntry[]> = input.required<readonly ActivityEntry[]>();
  public readonly rootPath: InputSignal<string | null> = input<string | null>(null);
  public readonly expansion: InputSignal<ReplyExpansion> = input(new ReplyExpansion());
  public readonly changedFiles: InputSignal<readonly FileChangeSummary[] | null> = input<readonly FileChangeSummary[] | null>(null);
  public readonly hasSummary: InputSignal<boolean> = input(true);
  public readonly partial: InputSignal<boolean> = input(false);
  public readonly beforeExpand: InputSignal<(() => Promise<boolean>) | null> = input<(() => Promise<boolean>) | null>(null);
  public readonly streaming: InputSignal<boolean> = input(false);
  public readonly entering: InputSignal<boolean> = input(false);
  public readonly named: InputSignal<ReadonlySet<string>> = input<ReadonlySet<string>>(new Set());
  public readonly lineStep: InputSignal<ActivityEntry | null> = input<ActivityEntry | null>(null);
  public readonly growing: InputSignal<boolean> = input(false);
  public readonly asking: InputSignal<boolean> = input(false);
  public readonly askers: InputSignal<ReadonlySet<string | null> | null> = input<ReadonlySet<string | null> | null>(null);
  public readonly catalog: InputSignal<ModelCatalog | undefined> = input<ModelCatalog | undefined>(undefined);
  public readonly asked: InputSignal<readonly PermissionPayload[]> = input<readonly PermissionPayload[]>([]);
  public readonly revealStep: InputSignal<number | null> = input<number | null>(null);
  public readonly revealStart: InputSignal<Date | null> = input<Date | null>(null);
  public readonly mentions: InputSignal<readonly MentionCandidate[]> = input<readonly MentionCandidate[]>([]);
  public readonly teammates: InputSignal<readonly Teammate[]> = input<readonly Teammate[]>([]);
  public readonly references: InputSignal<ILinkReferenceSource | null> = input<ILinkReferenceSource | null>(null);
  public readonly shellRuns: InputSignal<boolean> = input<boolean>(false);
  public readonly chatTitleOf: InputSignal<(chatId: string) => string | null> = input<(chatId: string) => string | null>(() => null);
  public readonly linkOpen: OutputEmitterRef<LinkOpenEvent> = output<LinkOpenEvent>();
  public readonly linkMenu: OutputEmitterRef<LinkMenuEvent> = output<LinkMenuEvent>();
  public readonly fileActivate: OutputEmitterRef<string> = output<string>();
  public readonly pageActivate: OutputEmitterRef<void> = output<void>();
  public readonly runBlocks: InputSignal<ReadonlyMap<string, ReadonlySet<number>>> = input<ReadonlyMap<string, ReadonlySet<number>>>(new Map());
  public readonly runStates: InputSignal<ReadonlyMap<string, ReadonlyMap<number, ShellRunState>>> = input<ReadonlyMap<string, ReadonlyMap<number, ShellRunState>>>(new Map());
  public readonly terminalOwner: InputSignal<string | null> = input<string | null>(null);
  public readonly shellRun: OutputEmitterRef<IShellRunAt> = output<IShellRunAt>();
  public readonly movesCommands: InputSignal<boolean> = input(false);
  public readonly bodyOnly: InputSignal<boolean> = input(false);
  public readonly headline: InputSignal<string | null> = input<string | null>(null);
  public readonly movingSteps: InputSignal<ReadonlySet<number>> = input<ReadonlySet<number>>(new Set());
  public readonly commandMove: OutputEmitterRef<number> = output<number>();
  public readonly openingHeight: InputSignal<number | null> = input<number | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly runningCall: ToolCallStatus = ToolCallStatus.Running;
  protected readonly failedCall: ToolCallStatus = ToolCallStatus.Failed;
  protected readonly smallButton: ButtonSize = ButtonSize.Compact;
  protected readonly loadingOutput: ToolCallOutputState = ToolCallOutputState.Loading;
  protected readonly failedOutput: ToolCallOutputState = ToolCallOutputState.Failed;
  protected readonly subAgentSteps: Signal<ReadonlySet<string>> = computed(() =>
    new Set(this.entries().filter(t => t.detail.kind === DetailKind.SubAgent).map(t => String(t.detail.sequence))));
  protected readonly summary: Signal<string> = computed(() => this.formatter.activitySummary(this.entries(), this.changedFiles()));
  protected readonly shownEntries: Signal<readonly ActivityEntry[]> = computed(() => {
    this.frame();
    return this.entries().map(t => this.shown(t));
  }, { equal: (a, b) => a.length === b.length && a.every((t, index) => t.detail === b[index]?.detail && t.result === b[index]?.result) });
  protected readonly calls: Signal<readonly ToolCall[]> = computed(() => {
    const entries = ActivityBlockComponent.calledIn(this.shownEntries());
    return this.callsOf(entries, this.growing() && !entries.some((t, index) => index === entries.length - 1 && this.expansion().activity().has(t.detail.sequence)));
  });
  private readonly lineCalls: Signal<readonly ToolCall[]> = computed(() => {
    const step = this.lineStep();
    return Object.isNull(step) || this.entries().includes(step) ? [] : this.callsOf(ActivityBlockComponent.calledIn([step]), this.growing());
  });
  protected readonly shownTitles: Signal<ReadonlyMap<string, string>> = computed(() => {
    this.frame();
    return new Map([...this.titles()].map(([key, title]) => [key, this.titleReveal.shownOf(key, title)] as const));
  });
  protected readonly plans: Signal<ReadonlyMap<string, Plan>> = computed(() => new Map(this.calls().flatMap(t => {
    const plan = this.formatter.subAgentPlanOf(this.message(), Number(t.id));
    return Object.isNull(plan) ? [] : [[t.id, plan] as const];
  })));
  protected readonly screenshots: Signal<ReadonlyMap<string, ViewedImage>> = computed(() => new Map(this.calls().flatMap(t => {
    const shot = this.formatter.screenshotOf(this.message(), Number(t.id));
    return Object.isNull(shot) ? [] : [[t.id, shot] as const];
  })));
  protected readonly pages: Signal<ReadonlyMap<string, string>> = computed(() => new Map(this.calls().flatMap(t => {
    const page = this.formatter.pageOf(this.message(), Number(t.id));
    return Object.isNull(page) ? [] : [[t.id, page] as const];
  })));
  protected readonly movableSteps: Signal<ReadonlySet<string>> = computed(() => {
    if (!this.movesCommands())
      return new Set();
    const commands = new Set(this.entries().filter(t => FormatterService.isMovable(t.detail))
      .map(t => String(t.detail.sequence)));
    return new Set(this.calls().filter(t => t.status === ToolCallStatus.Running && commands.has(t.id)).map(t => t.id));
  });
  protected readonly rows: Signal<readonly ActivityRow[]> = computed(() => {
    const calls = new Map(this.calls().map(t => [t.id, t]));
    const titles = this.shownTitles();
    return this.keptRows.of(this.shownEntries().map(t => {
      const key = String(t.detail.sequence);
      const call = calls.get(key) ?? null;
      return Object.isNull(call) ? new ActivityRow(key, null, t.detail.text, t.detail.isUnreadable)
        : new ActivityRow(key, call, t.detail.text, t.detail.isUnreadable, this.viewsOf(call), ActivityBlockComponent.titlesIn(call, titles));
    }));
  });
  protected readonly drawnRows: Signal<readonly ActivityRow[]> = computed(() => this.rows().slice(0, this.pace.limit()));
  protected readonly steps: Signal<readonly ActivityStep[]> = computed(() =>
    this.shownEntries().map(t => this.formatter.stepOf(t, this.rootPath(), this.roster())));

  protected readonly glyphs: Signal<ReadonlyMap<string, string>> = computed(() => new Map(this.steps().map(t => [String(t.sequence), t.glyph] as const)));
  protected readonly notes: Signal<ReadonlySet<string>> = computed(() =>
    new Set(this.entries().filter(t => this.formatter.isWrittenNote(t.detail)).map(t => String(t.detail.sequence))));
  private readonly rowBody: Signal<RowBody> = computed(() => new RowBody(this.chatTitleOf(), this.references()));
  protected readonly sentRows: Signal<ReadonlyMap<string, SentRow>> = computed(() =>
    new Map(this.formatter.sentOf(this.message(), this.entries()).map(t => [String(t.sequence),
      new SentRow(Resources.formatSentNames(t.recipientsIn(this.teammates())), WorkLines.firstWords(t.text), t.text, this.rowBody().isWholeMessage(t.text))] as const)));
  public readonly endsInClosedCall: Signal<boolean> = computed(() => !this.bodyOnly()
    && this.rows().slice(-1).some(t => !Object.isNull(t.call) && (this.partial() || !this.opensBody(t.call, t) || !t.views.isExpanded(t.call))));
  private readonly openedCalls: WritableSignal<ReadonlySet<number>> = signal(new Set());
  private readonly cutRows: WritableSignal<ReadonlySet<string>> = signal(new Set(), { equal: (a, b) => [...a].join() === [...b].join() });
  private readonly cutTitles: WritableSignal<ReadonlySet<string>> = signal(new Set(), { equal: (a, b) => [...a].join() === [...b].join() });
  private readonly measuredRows: Signal<readonly ActivityRow[]> = computed(() => this.bodyOnly() ? []
    : this.drawnRows().filter(t => !Object.isNull(t.call) && (this.saysWhole(t, t.call) || this.isBareThought(t) || this.isThought(t) && t.views.isExpanded(t.call))));
  private readonly openedRows: Signal<readonly ActivityRow[]> = computed(() => Object.isNull(this.beforeExpand()) || this.partial() || this.bodyOnly() ? []
    : this.drawnRows().filter(t => !Object.isNull(t.call) && t.views.isExpanded(t.call)));
  private readonly hasMeasuredRows: Signal<boolean> = computed(() => this.measuredRows().length > 0);
  private readonly thoughts: Signal<ReadonlySet<string>> = computed(() =>
    new Set(this.entries().filter(t => t.detail.kind === DetailKind.Reasoning).map(t => String(t.detail.sequence))));
  protected readonly clippedNotes: Signal<ReadonlyMap<string, ClippedNote>> = computed(() => {
    const sent = this.sentRows();
    return new Map(this.entries().flatMap(({ detail }) => {
      const key = String(detail.sequence);
      const note = ClippedNote.of(detail, sent.has(key) ? ActivityBlockComponent.sentTextPath : ActivityBlockComponent.textPath);
      return Object.isNull(note) ? [] : [[key, note] as const];
    }));
  });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() =>
    [...this.hasSummary() ? [CopiedPart.words(this.summary())] : [], ...this.rows().flatMap(t => this.copiedStep(t))]);

  public constructor() {
    effect(() => {
      const calls = [...this.calls(), ...this.lineCalls()].flatMap(t => ActivityBlockComponent.treeOf(t));
      const before = this.endedCalls;
      this.endedCalls = new Map(calls.map(t => [t.id, t.hasEnded]));
      untracked(() => calls.filter(t => t.hasEnded && before.get(t.id) === false).forEach(t => this.announcer.announce(Resources.formatStepEnded(t.title, t.status),
        AnnouncementPoliteness.Polite, { key: Resources.formatStepEndedKey(t.id, t.status) })));
    });
    effect(() => {
      const message = this.message();
      const opened = this.rows().filter(t => this.sentRows().has(t.key) && !Object.isNull(t.call) && this.isShown(t, t.call)).map(t => this.sequenceOf(t.key));
      untracked(() => this.clipped.loadNew(message, opened));
    });
    effect(() => this.follow(this.entries(), this.streaming(), !this.motion.reduced()));
    effect(() => {
      this.titleReveal.follow(this.titles(), new Set([...this.initialTitles, ...this.named()]), this.streaming(), !this.motion.reduced());
      this.frame.update(t => t + 1);
    });
    effect(() => {
      if (!Object.isNull(this.revealStart()))
        this.pace.finish();
    });
    effect(onCleanup => {
      const step = this.revealStep();
      if (Object.isNull(step) || Object.isNull(this.revealStart()))
        return;
      const render = untracked(() => afterNextRender(() => [...this.host.querySelectorAll(Resources.formatStepSelector(step))].slice(0, 1)
        .forEach(t => this.revealSized(t)), { injector: this.injector }));
      onCleanup(() => {
        render.destroy();
        this.sizing?.disconnect();
      });
    });
    afterRenderEffect(() => {
      const rows = this.measuredRows();
      const opened = this.openedRows();
      const isPartial = this.partial();
      untracked(() => {
        this.measure(rows);
        this.closeBare(opened);
        this.keepFocus(isPartial);
      });
    });
    effect(onCleanup => {
      if (!this.hasMeasuredRows())
        return;
      const sizes = new ResizeObserver(() => {
        this.measure(this.measuredRows());
        this.closeBare(this.openedRows());
      });
      sizes.observe(this.host);
      onCleanup(() => sizes.disconnect());
    });
    inject(DestroyRef).onDestroy(() => {
      this.pace.finish();
      this.reveals.forEach(t => t.dispose());
      this.titleReveal.dispose();
    });
  }

  public ngOnInit(): void {
    this.initial = this.entering() ? new Set() : new Set(this.entries().map(t => t.detail.sequence));
    this.initialTitles = new Set(this.titles().keys());
    this.openedCalls.set(this.expansion().takeOpenings(this.entries().map(t => t.detail.sequence)));
    const height = this.openingHeight();
    if (Object.isNull(height) || !Object.isNull(this.revealStart()) || this.rows().length <= Resources.rowsDrawnAtOnce)
      return;
    this.pace.begin(height, () => this.rows().length, () => this.holdNext());
    this.pace.finishOnInput(this.host.ownerDocument, () => this.holdNext());
  }

  private static calledIn(entries: readonly ActivityEntry[]): readonly ActivityEntry[] {
    return entries.filter(t => t.detail.kind !== DetailKind.Text && !t.detail.isUnreadable);
  }

  private callsOf(entries: readonly ActivityEntry[], isGrowing: boolean): readonly ToolCall[] {
    return this.formatter.callsOf(this.message(), entries, this.rootPath(), isGrowing, this.asking(), this.askers(), this.catalog(), this.asked(), this.clipped,
      this.roster());
  }

  private holdNext(): void {
    const viewport = this.host.closest(Resources.listViewportSelector);
    const next = this.host.closest(Resources.runRoomSelector)?.nextElementSibling;
    if (!Object.isNull(viewport) && !Object.isNullOrUndefined(next) && next.getBoundingClientRect().top < viewport.getBoundingClientRect().bottom)
      this.rowReveal?.holdPart(this.message().sequence, next);
  }

  protected sequenceOf(id: string): number {
    return Number(id);
  }

  protected moveClicked(key: string): void {
    const sequence = this.sequenceOf(key);
    if (!this.movingSteps().has(sequence))
      this.commandMove.emit(sequence);
  }

  protected linked(text: string): string {
    return ChatLinks.linkedWhole(text, this.chatTitleOf());
  }

  protected viewsOf(call: ToolCall): ToolCallViews {
    const expansion = this.expansion();
    const opensFailed = Object.isNull(this.beforeExpand()) && ChatDetails.openFailedSteps();
    const found = ActivityBlockComponent.treeOf(call).reduce((views, t) => {
      const sequence = Number(t.id);
      const isOpen = expansion.activity().has(sequence);
      const isFolded = expansion.activityClosed().has(sequence) || (t.status === ToolCallStatus.Failed && !opensFailed);
      const expanded = isOpen || isFolded ? views.withExpanded(t, isOpen) : views;
      const shown = expansion.activityChildren().get(sequence);
      const more = Object.isUndefined(shown) ? expanded : expanded.withShownChildren(t, shown);
      return more.withAllLines(t);
    }, ToolCallViews.empty);
    return this.bodyOnly() ? found.withExpanded(call, true) : found;
  }

  protected isThought(row: ActivityRow): boolean {
    return this.thoughts().has(row.key);
  }

  protected opensBody(call: ToolCall, row: ActivityRow): boolean {
    return this.saysWhole(row, call) ? this.cutRows().has(row.key) || this.staysOpen(row, call)
      : this.sentRows().has(row.key) || this.isThought(row) || FormatterService.hasBody(call);
  }

  protected thoughtOf(row: ActivityRow, call: ToolCall): string {
    const title = this.bodyOnly() ? this.headline() : this.cutTitles().has(row.key) ? null : call.title;
    return Object.isNull(title) ? row.text : this.rowBody().openedThought(row.text, title);
  }

  protected mayOpen(row: ActivityRow): boolean {
    return !this.expansion().activityBare().has(this.sequenceOf(row.key)) || this.isThought(row) && this.cutRows().has(row.key);
  }

  private isBareThought(row: ActivityRow): boolean {
    return this.partial() && this.isThought(row) && this.expansion().activityBare().has(this.sequenceOf(row.key));
  }

  private closeBare(opened: readonly ActivityRow[]): void {
    const rows = this.host.offsetWidth === 0 ? [] : opened.filter(t => !Object.isNull(t.call) && !this.opensBody(t.call, t));
    if (rows.length === 0)
      return;
    const bare = rows.map(t => this.sequenceOf(t.key));
    if (!this.formatter.isActive(this.message()))
      this.expansion().activityBare.update(t => new Set([...t, ...rows.filter(u => u.call?.hasEnded).map(u => this.sequenceOf(u.key))]));
    this.expansion().activity.update(t => new Set([...t].filter(u => !bare.includes(u))));
    this.bareStep = rows.find(t => t.key === this.pressedStep)?.key ?? null;
  }

  private keepFocus(isPartial: boolean): void {
    if (!isPartial)
      this.pressedStep = null;
    if (Object.isNull(this.bareStep))
      return;
    const row = this.rowOf(this.bareStep);
    const expansion = this.expansion();
    const isPlain = !Object.isNull(row) && !(row instanceof HTMLButtonElement);
    if (isPartial || isPlain && expansion.activity().size + expansion.files().size > 0)
      this.bareStep = null;
    const owner = this.host.ownerDocument;
    if (Object.isNull(row) || owner.activeElement !== owner.body)
      return;
    if (isPlain)
      row.tabIndex = -1;
    row.focus({ preventScroll: true });
  }

  private isShown(row: ActivityRow, call: ToolCall): boolean {
    return this.bodyOnly() || !this.partial() && this.opensBody(call, row) && row.views.isExpanded(call);
  }

  private copiedStep(row: ActivityRow): readonly CopiedPart[] {
    const { call } = row;
    if (Object.isNull(call))
      return [row.isUnreadable ? CopiedPart.block(row.text) : CopiedPart.markdown(row.text), ...this.missingIn(row)];
    const sent = this.sentRows().get(row.key);
    const isShown = this.isShown(row, call);
    const words = Object.isUndefined(sent)
      ? [row.titles.get(call.id) ?? call.title, call.note ?? String.empty, Resources.formatStepEnding(call.status, call.error)].filter(t => t.length > 0)
      : [sent.lead, ...isShown ? [] : [sent.words]];
    const state = Object.isUndefined(sent) && call.status === this.runningCall ? [CopiedPart.words(Resources.workRunning)] : [];
    return [...this.bodyOnly() ? [] : [CopiedPart.words(words.join(Resources.workSeparator)), ...state], ...isShown ? this.copiedBody(row, call, sent) : []];
  }

  private copiedBody(row: ActivityRow, call: ToolCall, sent: SentRow | undefined): readonly CopiedPart[] {
    if (!Object.isUndefined(sent))
      return [CopiedPart.markdown(this.linked(sent.text)), ...this.missingIn(row)];
    return this.isThought(row) ? [CopiedPart.markdown(this.linked(this.thoughtOf(row, call))), ...this.missingIn(row)] : CopiedPart.call(call);
  }

  private missingIn(row: ActivityRow): readonly CopiedPart[] {
    return this.entries().some(t => String(t.detail.sequence) === row.key && t.detail.isPartial) ? [CopiedPart.missing] : [];
  }

  private rowOf(key: string): HTMLElement | null {
    return this.host.querySelector<HTMLElement>(`${Resources.formatStepSelector(this.sequenceOf(key))} > ${Resources.callRowSelector}`);
  }

  private saysWhole(row: ActivityRow, call: ToolCall): boolean {
    return this.sentRows().get(row.key)?.isWhole ?? (this.isThought(row) && this.rowBody().isWholeThought(row.text, call.title));
  }

  private staysOpen(row: ActivityRow, call: ToolCall): boolean {
    return row.views.isExpanded(call) && (Object.isNull(this.beforeExpand()) || this.sentRows().has(row.key));
  }

  private measure(rows: readonly ActivityRow[]): void {
    if (rows.length === 0)
      return;
    const titles = new Map([...this.host.querySelectorAll<HTMLElement>(Resources.callSelector)].map(t => [t.dataset["step"], t.querySelector<HTMLElement>(Resources.callTitleSelector)]));
    const cut = new Set(rows.filter(row => {
      const title = titles.get(row.key);
      return !Object.isNullOrUndefined(title) && RowWords.areCut(title, Resources.callRoomSelector, Resources.callArrowSelector);
    }).map(t => t.key));
    this.cutTitles.set(cut);
    this.cutRows.set(new Set(rows.filter(t => cut.has(t.key) || !Object.isNull(t.call) && this.staysOpen(t, t.call)).map(t => t.key)));
  }

  protected async toggleCall(row: ActivityRow, call: ToolCall): Promise<void> {
    const isOpening = this.partial() || !row.views.isExpanded(call);
    const load = this.beforeExpand();
    const isFocused = this.rowOf(row.key) === this.host.ownerDocument.activeElement;
    if (isOpening && !Object.isNull(load)) {
      if (!await load())
        return;
      this.pressedStep = isFocused ? row.key : null;
    }
    this.remember(call, row.views.withExpanded(call, isOpening));
  }

  protected clipStateOf(clip: ClippedNote): ToolCallOutputState {
    return this.clipped.stateOf(this.message().id, [clip.sequence]);
  }

  protected retryClip(clip: ClippedNote): void {
    void this.clipped.loadAsync(this.message(), [clip.sequence]);
  }

  protected loadOutput(call: ToolCall): void {
    void this.clipped.loadCallAsync(this.message(), call.id);
  }

  protected remember(call: ToolCall, views: ToolCallViews): void {
    const tree = ActivityBlockComponent.treeOf(call);
    const before = this.viewsOf(call);
    const toggled = tree.filter(t => before.isExpanded(t) !== views.isExpanded(t));
    this.expansion().activity.update(t => toggled.reduce((u, v) => ActivityBlockComponent.with(u, Number(v.id), views.isExpanded(v)), t));
    this.openedCalls.update(t => toggled.reduce((u, v) => ActivityBlockComponent.with(u, Number(v.id), views.isExpanded(v)), t));
    this.expansion().activityClosed.update(t => toggled.reduce((u, v) => ActivityBlockComponent.with(u, Number(v.id), !views.isExpanded(v)), t));
    const shown = tree.filter(t => views.shownChildrenOf(t, Resources.activityChildrenStep) > Resources.activityChildrenStep);
    if (shown.length > 0)
      this.expansion().activityChildren.update(t => new Map([...t, ...shown.map(u => [Number(u.id), views.shownChildrenOf(u, Resources.activityChildrenStep)] as const)]));
  }

  protected drawsInPieces(id: string, text: string): boolean {
    return text.length > Resources.gradualTextLength && this.openedCalls().has(Number(id));
  }

  protected siteOf(key: string): string {
    return `${Resources.runStepSitePrefix}${key}`;
  }

  protected runOutputsOf(key: string): ReadonlySet<number> {
    return this.runBlocks().get(this.siteOf(key)) ?? this.noRuns;
  }

  protected runStatesOf(key: string): ReadonlyMap<number, ShellRunState> {
    return this.runStates().get(this.siteOf(key)) ?? this.noRunStates;
  }

  private revealSized(step: Element): void {
    this.sizing = ScrollReveal.whenSized(step, () => this.rowReveal?.revealPart(this.message().sequence, step));
  }

  private shown(entry: ActivityEntry): ActivityEntry {
    const detail = entry.detail;
    const reveal = this.reveals.get(detail.sequence);
    if (Object.isUndefined(reveal))
      return entry;
    const text = this.texts.get(detail.sequence)!;
    if (reveal.count >= text.count)
      return entry;
    return new ActivityEntry(new MessageDetail(detail.sequence, detail.kind, text.prefix(reveal.count), detail.payload, detail.createdAt), entry.result);
  }

  private follow(entries: readonly ActivityEntry[], streaming: boolean, motionAllowed: boolean): void {
    const current = new Set<number>();
    for (const entry of entries) {
      const detail = entry.detail;
      if (detail.kind !== DetailKind.Reasoning)
        continue;
      current.add(detail.sequence);
      const known = this.texts.get(detail.sequence);
      const text = known?.text === detail.text ? known : new GraphemeText(detail.text);
      this.texts.set(detail.sequence, text);
      let reveal = this.reveals.get(detail.sequence);
      if (Object.isUndefined(reveal)) {
        reveal = new TextReveal(streaming && !this.initial.has(detail.sequence) && !this.named().has(String(detail.sequence)) ? 0 : text.count,
          () => this.frame.update(t => t + 1));
        this.reveals.set(detail.sequence, reveal);
      }
      reveal.follow(text.count, !streaming, motionAllowed && (streaming || this.wasStreaming || text === known));
    }
    for (const [sequence, reveal] of this.reveals)
      if (!current.has(sequence)) {
        reveal.dispose();
        this.reveals.delete(sequence);
        this.texts.delete(sequence);
      }
    this.wasStreaming = streaming;
    this.frame.update(t => t + 1);
  }


  private static titlesIn(call: ToolCall, titles: ReadonlyMap<string, string>): ReadonlyMap<string, string> {
    return new Map(ActivityBlockComponent.treeOf(call).flatMap(t => {
      const title = titles.get(t.id);
      return Object.isUndefined(title) ? [] : [[t.id, title] as const];
    }));
  }

  private static treeOf(call: ToolCall): readonly ToolCall[] {
    return [call, ...call.children.flatMap(t => ActivityBlockComponent.treeOf(t))];
  }

  private static with(current: ReadonlySet<number>, sequence: number, isIncluded: boolean): ReadonlySet<number> {
    const next = new Set(current);
    if (isIncluded)
      next.add(sequence);
    else
      next.delete(sequence);
    return next;
  }
}
