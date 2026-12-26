/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, DestroyRef, effect, ElementRef, inject, input, type InputSignal, output, type OutputEmitterRef,
  type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import {
  type FileChangeSummary, FileChangeReader, type FileEdit, type Message, type PermissionPayload, ReplyPanel, type ReplyPlan, type ReplySummary, type Teammate
} from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonSize,
  ButtonVariant,
  type ILinkReferenceSource,
  type LinkOpenEvent,
  type MessageAuthor as Author,
  type MessageBlock,
  MessageComponent,
  MessageLayout,
  MessageSelectionLook,
  MessageSlot,
  MessageSlotDirective,
  MessageTimeFormat,
  ToolCallOutputState
} from "@noldova/ui.components.angular";

import type { ICopiedLine } from "../../interfaces/i-copied-line";
import type { ActivityEntry } from "../../models/activity-entry";
import { CopiedPart } from "../../models/copied-part";
import { MessageHeaders } from "../../models/message-headers";
import type { ModelCatalog } from "../../models/model-catalog";
import type { ReplyExpansion } from "../../models/reply-expansion";
import { TakenChanges } from "../../models/taken-changes";
import { Resources } from "../../../resources";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatFileReferences } from "../../services/chat-file-references";
import { ChatLinkReferences } from "../../services/chat-link-references";
import { ChatStoreService } from "../../services/chat-store.service";
import { CheckpointNoteDismissalsService } from "../../services/checkpoint-note-dismissals.service";
import { ClippedContentService } from "../../services/clipped-content.service";
import { CopiedLinesService } from "../../services/copied-lines.service";
import { FormatterService } from "../../services/formatter.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyHistoryService } from "../../services/reply-history.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TimeFormatService } from "../../services/time-format.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { ActivityBlockComponent } from "../activity-block/activity-block.component";
import { CheckpointNoteComponent } from "../checkpoint-note/checkpoint-note.component";
import { EditedFilesComponent } from "../edited-files/edited-files.component";
import { FileMenuComponent } from "../file-menu/file-menu.component";
import { PlanCardComponent } from "../plan-card/plan-card.component";

@Component({
  selector: "nol-teamrun-reply-history-row",
  imports: [ActivityBlockComponent, ButtonComponent, CheckpointNoteComponent, EditedFilesComponent, FileMenuComponent, MessageComponent, MessageSlotDirective, PlanCardComponent],
  providers: [ImageViewerService.provider, BackgroundTaskStoreService.provider, ClippedContentService.provider, ReplyLinksService],
  host: { "[class.nol-teamrun-reply-plan-row]": "panel() === planPanel" },
  templateUrl: "./reply-history-row.component.html",
  styleUrls: ["../note-line.css", "./reply-history-row.component.css"]
})
export class ReplyHistoryRowComponent implements ICopiedLine {
  private readonly history: ReplyHistoryService = inject(ReplyHistoryService);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly dismissals: CheckpointNoteDismissalsService = inject(CheckpointNoteDismissalsService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly copiedLines: CopiedLinesService = inject(CopiedLinesService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly headers: MessageHeaders = new MessageHeaders(this.store, this.formatter, inject(BackgroundTaskStoreService));
  private readonly details: WritableSignal<Message | null> = signal(null);
  private readonly held: Signal<Message | null> = computed(() => this.details() ?? this.history.shownDetailsOf(this.summary().preview.id));
  private loaded: ReplySummary | null = null;
  private pending: Promise<boolean> | null = null;
  private revision: number = 0;
  private shownId: string | null = null;
  private wasOpen: boolean = false;

  public readonly summary: InputSignal<ReplySummary> = input.required<ReplySummary>();
  public readonly panel: InputSignal<ReplyPanel> = input.required<ReplyPanel>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);
  public readonly selected: InputSignal<boolean> = input<boolean>(false);
  public readonly isReaderAtEnd: InputSignal<boolean> = input<boolean>(true);
  public readonly resized: OutputEmitterRef<void> = output<void>();
  public readonly chosen: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly activityPanel: ReplyPanel = ReplyPanel.Activity;
  protected readonly planPanel: ReplyPanel = ReplyPanel.Plan;
  protected readonly column: MessageLayout = MessageLayout.Column;
  protected readonly raisedSelection: MessageSelectionLook = MessageSelectionLook.Raised;
  protected readonly clockTime: MessageTimeFormat = MessageTimeFormat.Clock;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly loading: WritableSignal<boolean> = signal(false);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly message: Signal<Message> = computed(() => this.clipped.withLoaded(this.held() ?? this.summary().preview));
  protected readonly isPartial: Signal<boolean> = computed(() => Object.isNull(this.held()));
  protected readonly isAsking: Signal<boolean> = computed(() => this.headers.isAsking(this.message()));
  protected readonly askers: Signal<ReadonlySet<string | null> | null> = computed(() => this.headers.askersOf(this.message()));
  protected readonly asked: Signal<readonly PermissionPayload[]> = computed(() => this.headers.askedOf(this.message()));
  protected readonly catalog: Signal<ModelCatalog | undefined> = computed(() => this.store.loadedCatalogOf(this.message()));
  protected readonly chatTitleOf: (chatId: string) => string | null = (chatId: string): string | null => this.store.conversation(chatId)?.title ?? null;
  protected readonly entries: Signal<readonly ActivityEntry[]> = computed(() => this.formatter.activity(this.message()));
  protected readonly activityFiles: Signal<readonly FileChangeSummary[]> = computed(() => this.summary().files.filter(t => !t.commandOutput));
  protected readonly edits: Signal<readonly FileEdit[] | null> = computed(() => {
    return this.isPartial() ? null : new FileChangeReader().editsOf(this.message());
  });
  protected readonly clippedChanges: Signal<readonly number[]> = computed(() => this.isPartial() ? []
    : this.clipped.changesLeftOf(this.message()));
  protected readonly isClippedFailed: Signal<boolean> = computed(() => this.clipped.stateOf(this.message().id, this.clippedChanges()) === ToolCallOutputState.Failed);
  protected readonly author: Signal<string> = computed(() => this.formatter.authorLabel(this.summary().preview, this.store.kinds(), this.store.providers()));
  protected readonly replyAuthor: Signal<Author> = computed(() =>
    this.formatter.replyAuthor(this.summary().preview, this.store.kinds(), this.store.providers(),
      this.store.isReplyAuthorUnavailable(this.summary().preview.teammateId, this.summary().preview.chatId),
      this.store.teammateColor(this.summary().preview.teammateId)));
  protected readonly createdAt: Signal<Date> = computed(() => new Date(TimeFormatService.messageTime(this.summary().preview)));
  protected readonly plan: Signal<ReplyPlan | null> = computed(() => this.formatter.planOf(this.summary().preview));
  protected readonly planBlocks: readonly MessageBlock[] = [new MessageSlot(Resources.planBlockSlot)];
  protected readonly planCopyText: Signal<string | null> = computed(() => {
    const plan = this.plan();
    if (Object.isNull(plan))
      return null;
    const checklist = plan.steps.map(t => t.text).join(Resources.lineSeparator);
    return [plan.text ?? String.empty, checklist].filter(t => !String.isNullOrEmpty(t)).join(Resources.paragraphSeparator);
  });
  protected readonly time: Signal<string> = computed(() => this.times.time(TimeFormatService.messageTime(this.summary().preview)));
  protected readonly stats: Signal<string | null> = computed(() => this.panel() === ReplyPanel.Activity && !this.formatter.isActive(this.summary().preview)
    ? this.usage.replyStats(this.summary().preview) : null);
  protected readonly changesNotes: Signal<readonly string[]> = computed(() => this.formatter.changesNotesOf(this.summary().preview));
  protected readonly showsTooLargeNote: Signal<boolean> = computed(() => this.formatter.showsTooLargeNote(this.summary().preview)
    && !this.dismissals.isDismissed(this.summary().preview.id));
  protected readonly expansion: Signal<ReplyExpansion> = computed(() => this.history.expansionOf(this.summary().preview.id));
  protected readonly teammates: Signal<readonly Teammate[]> = this.store.teammates;
  private readonly chatId: Signal<string> = computed(() => this.message().chatId);
  protected readonly rootPath: Signal<string | null> = computed(() => this.store.folderOf(this.chatId()));
  private readonly fileReferences: Signal<ILinkReferenceSource | null> = ChatFileReferences.of(this.store, this.chatId, this.rootPath,
    computed(() => this.formatter.isActive(this.message())), this.isPartial);
  protected readonly references: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.rootPath, this.fileReferences);
  protected readonly isOpen: Signal<boolean> = computed(() => this.expansion().activity().size + this.expansion().files().size > 0);
  protected readonly isPlanFinished: Signal<boolean> = computed(() => this.plan()?.isUnfinished === false);
  protected readonly isPlanOpen: Signal<boolean> = computed(() => {
    const expansion = this.expansion();
    return expansion.planChoice() ?? !(expansion.planFinished() ?? this.isPlanFinished());
  });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => {
    if (this.panel() === ReplyPanel.Plan)
      return this.copiedLines.of(PlanCardComponent, new Map<string, unknown>([["plan", this.plan()], ["open", this.isPlanOpen()], ["author", this.replyAuthor()],
        ["time", this.time()]]));
    const head = [this.author(), this.time(), this.stats()].filter(t => !Object.isNull(t)).map(t => CopiedPart.words(t));
    return [...head, ...this.panel() === ReplyPanel.Activity ? this.copiedActivity() : this.copiedChanges()];
  });

  public readonly ensureDetails = (): Promise<boolean> => {
    if (this.loaded === this.summary())
      return Promise.resolve(true);
    if (Object.isNull(this.pending)) {
      const pending: Promise<boolean> = this.readDetails().finally(() => {
        if (this.pending === pending)
          this.pending = null;
      });
      this.pending = pending;
    }
    return this.pending;
  };

  public constructor() {
    const sizes = new ResizeObserver(() => this.resized.emit());
    sizes.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => {
      sizes.disconnect();
      this.revision++;
      this.clipped.release(this);
      this.history.dropShownDetails(this.details());
    });
    effect(() => {
      const isFinished = this.isPlanFinished();
      const isReaderAtEnd = this.isReaderAtEnd();
      const expansion = this.expansion();
      untracked(() => {
        if (isReaderAtEnd || Object.isNull(expansion.planFinished()))
          expansion.planFinished.set(isFinished);
      });
    });
    effect(() => {
      const message = this.details() ?? this.summary().preview;
      untracked(() => this.clipped.loadShown(this, message));
    });
    effect(() => {
      const summary = this.summary();
      const open = this.isOpen();
      untracked(() => {
        if (summary.preview.id !== this.shownId) {
          this.shownId = summary.preview.id;
          this.wasOpen = false;
          this.drop();
        }
        if (open) {
          this.wasOpen = true;
          if (this.loaded !== summary)
            void this.ensureDetails();
        }
        else if (this.wasOpen) {
          this.wasOpen = false;
          this.drop();
        }
      });
    });
  }

  protected choose(event: MouseEvent): void {
    if (!(event.target instanceof Element) || Object.isNull(event.target.closest(Resources.markdownLinkSelector)))
      this.chosen.emit();
  }

  protected togglePlan(): void {
    this.expansion().planChoice.set(!this.isPlanOpen());
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.rootPath());
  }

  protected openFile(target: string): void {
    this.links.openFile(target, this.message(), this.rootPath());
  }

  protected showChatPage(): void {
    this.links.showChatPage(this.message().chatId);
  }

  protected retryClipped(): void {
    void this.clipped.loadAsync(this.message(), this.clippedChanges());
  }

  protected dismissTooLargeNote(): void {
    this.dismissals.dismiss(this.summary().preview.id);
  }

  protected retry(): void {
    void this.ensureDetails();
  }

  private copiedActivity(): readonly CopiedPart[] {
    return this.copiedLines.of(ActivityBlockComponent, new Map<string, unknown>([["message", this.message()], ["entries", this.entries()], ["rootPath", this.rootPath()],
      ["teammates", this.teammates()], ["expansion", this.expansion()], ["changedFiles", this.activityFiles()], ["partial", this.isPartial()], ["asking", this.isAsking()],
      ["askers", this.askers()], ["asked", this.asked()], ["catalog", this.catalog()], ["chatTitleOf", this.chatTitleOf], ["references", this.references()]]));
  }

  private copiedChanges(): readonly CopiedPart[] {
    const { files } = this.summary();
    const tooLarge = this.showsTooLargeNote() ? this.copiedLines.of(CheckpointNoteComponent, new Map<string, unknown>()) : [];
    const edited = files.length === 0 ? [] : this.copiedLines.of(EditedFilesComponent, new Map<string, unknown>([["edits", files], ["fullEdits", this.edits()],
      ["rootPath", this.rootPath()], ["expansion", this.expansion()]]));
    const cut = this.clippedChanges().length === 0 ? [] : [this.isClippedFailed() ? Resources.clippedDiffsNote : Resources.loadingRestLabel];
    const isCut = !this.isPartial() && this.expansion().openOf(files).some(t => this.clipped.changesLeftOf(this.message(), t.path).length > 0);
    return [...tooLarge, ...this.changesNotes().map(t => CopiedPart.block(t)), ...edited, ...cut.map(t => CopiedPart.block(t)),
      ...isCut ? [CopiedPart.missing] : []];
  }

  private drop(): void {
    this.revision++;
    this.pending = null;
    this.loaded = null;
    this.history.dropShownDetails(this.details());
    this.details.set(null);
    this.loading.set(false);
    this.error.set(null);
  }

  private async readDetails(): Promise<boolean> {
    const revision = this.revision;
    this.loading.set(true);
    this.error.set(null);
    const taken: TakenChanges[] = [];
    try {
      let summary = this.summary();
      let details = await this.readFrom(this.details(), summary.preview.id, taken);
      while (revision === this.revision && !Object.isNull(details) && summary !== this.summary()) {
        summary = this.summary();
        details = await this.readFrom(details, summary.preview.id, taken);
      }
      if (revision !== this.revision || Object.isNull(details))
        return false;
      this.history.keepShownDetails(details);
      this.details.set(details);
      this.loaded = summary;
      return true;
    }
    catch (error) {
      for (const t of taken)
        this.history.restoreChanged(t.messageId, t.changed);
      if (revision === this.revision)
        this.error.set(error instanceof Error ? error.message : String(error));
      return false;
    }
    finally {
      if (revision === this.revision)
        this.loading.set(false);
    }
  }

  private async readFrom(held: Message | null, messageId: string, taken: TakenChanges[]): Promise<Message | null> {
    const changed = this.history.takeChanged(messageId);
    taken.push(new TakenChanges(messageId, changed));
    const last = held?.id === messageId ? held.details.at(-1) : undefined;
    if (Object.isNullOrUndefined(held) || Object.isUndefined(last) || changed.size > Resources.changedDetailsLimit)
      return await this.history.readDetails(messageId);
    const read = await this.history.readDetailsAfter(messageId, last.sequence, [...changed]);
    return Object.isNull(read) ? null : ReplyHistoryRowComponent.merge(held, last.sequence, read);
  }

  private static merge(held: Message, afterSequence: number, read: Message): Message {
    const fresh = new Map(read.details.map(t => [t.sequence, t]));
    return read.withDetails([...held.details.map(t => fresh.get(t.sequence) ?? t), ...read.details.filter(t => t.sequence > afterSequence)]);
  }
}
