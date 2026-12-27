/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, type InputSignal, output, type OutputEmitterRef, type Signal, untracked
} from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Chat, ContentClip, DetailKind, type Message, type MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import {
  ButtonComponent, ButtonSize, ButtonVariant, type ILinkReferenceSource, type LinkOpenEvent, MarkdownLinkSchemes, type MentionCandidate,
  MessageText, ToolCallOutputState, TooltipDirective
} from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import type { IRowReveal } from "../../interfaces/i-row-reveal";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import { CopiedPart } from "../../models/copied-part";
import { ScrollReveal } from "../../models/scroll-reveal";
import type { SourceRows } from "../../models/source-rows";
import type { WakeReceived } from "../../models/wake-received";
import type { WakeReply } from "../../models/wake-reply";
import { ChatLinkReferences } from "../../services/chat-link-references";
import { ClippedContentService } from "../../services/clipped-content.service";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { ConversationActions } from "../../services/conversation-actions";
import { FormatterService } from "../../services/formatter.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { TimeFormatService } from "../../services/time-format.service";
import { KeepsTabDirective } from "../keeps-tab.directive";

@Component({
  selector: "nol-teamrun-reply-line",
  imports: [ButtonComponent, KeepsTabDirective, MarkdownViewComponent, TooltipDirective],
  providers: [ImageViewerService.provider, ClippedContentService.provider, ReplyLinksService],
  templateUrl: "./reply-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../fold-line.css", "../sent-message/sent-message.component.css", "../jump-mark.css", "./reply-line.component.css"],
  host: {
    class: "nol-teamrun-column", "[class.nol-teamrun-reply-line-flashing]": "flashStart() !== null",
    "[style.--nol-teamrun-reply-flash-delay.ms]": "flashDelay()", "[attr.data-line]": "replyIndex()"
  }
})
export class ReplyLineComponent implements ICopiedLine {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly injector: Injector = inject(Injector);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly rowReveal: IRowReveal | null = inject(ScrollReveal.rows, { optional: true });
  private readonly shown: Signal<Message> = computed(() => this.clipped.withLoaded(this.message()));

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly received: InputSignal<WakeReceived> = input.required<WakeReceived>();
  public readonly reply: InputSignal<WakeReply> = input.required<WakeReply>();
  public readonly replyIndex: InputSignal<number> = input.required<number>();
  public readonly rows: InputSignal<SourceRows> = input.required<SourceRows>();
  public readonly counted: InputSignal<boolean> = input<boolean>(false);
  public readonly replyRow: InputSignal<number | null> = input<number | null>(null);
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);
  public readonly flashStart: InputSignal<Date | null> = input<Date | null>(null);
  public readonly awaitsFlash: InputSignal<boolean> = input<boolean>(false);
  public readonly flashReady: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly textVariant: ButtonVariant = ButtonVariant.Text;
  protected readonly loading: ToolCallOutputState = ToolCallOutputState.Loading;
  protected readonly failed: ToolCallOutputState = ToolCallOutputState.Failed;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  protected readonly sourceChatId: Signal<string> = computed(() => FormatterService.repliedChatOf(this.message()));
  private readonly folder: Signal<string | null> = computed(() => this.store.folderOf(this.sourceChatId()));
  protected readonly references: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.folder);
  protected readonly label: Signal<string> = computed(() => this.counted()
    ? `${Resources.formatGroupedCount(1)}${Resources.groupedFrom}${this.reply().name}` : Resources.formatReplyFrom(this.reply().name));
  protected readonly isUrgent: Signal<boolean> = computed(() => FormatterService.isUrgent(this.message()));
  protected readonly chat: Signal<Chat | null> = computed(() => {
    const chatId = this.received().chatId;
    return Object.isNull(chatId) ? null : this.store.conversation(chatId);
  });
  protected readonly outcome: Signal<string | null> = computed(() => {
    const reply = this.reply();
    return reply.status === MessageStatus.Completed && !Object.isNull(reply.text) ? null
      : Resources.formatWakeReplyHeading(reply.name, reply.status, reply.text, reply.ending);
  });
  protected readonly texts: Signal<readonly (MessageDetail | MessageText)[]> = computed(() => {
    const message = this.shown();
    if (FormatterService.wakeReceivedOf(message)?.isChatReply() === true) {
      const text = this.reply().body;
      return Object.isNull(text) ? [] : [new MessageText(text)];
    }
    return message.details.filter(t => t.kind === DetailKind.Text);
  });
  private readonly clippedNotes: Signal<readonly ClippedNote[]> = computed(() => this.shown().details.flatMap(t => {
    const clip = t.kind === DetailKind.Text ? t.clips.find(u => u.path === ContentClip.pathOf([ProtocolResources.textField])) : undefined;
    return Object.isUndefined(clip) ? [] : [new ClippedNote(t.sequence, Resources.formatOutputShown(t.text.length, clip.length))];
  }));
  private readonly isCut: Signal<boolean> = computed(() => FormatterService.isWakeCut(this.message())
    || this.shown().details.some(t => t.kind === DetailKind.Text && t.isPartial));
  protected readonly notes: Signal<readonly string[]> = computed(() => this.replyIndex() === this.received().replies.length - 1
    ? this.message().details.filter(t => t.kind === DetailKind.Note).map(t => t.text) : []);
  protected readonly time: Signal<string> = computed(() => this.times.time(this.message().createdAt));
  protected readonly fullTime: Signal<string> = computed(() => this.times.dateTime(this.message().createdAt));
  protected readonly isOpen: Signal<boolean> = computed(() => this.rows().isLineOpen(this.message(), this.replyIndex()));
  protected readonly chatLabel: Signal<string | null> = computed(() =>
    this.rows().labels.chatLabelOf(this.reply().name, this.received().chatId));
  protected readonly flashDelay: Signal<number | null> = computed(() => {
    const start = this.flashStart();
    return Object.isNull(start) ? null : -Math.min(this.clock.now() - start.getTime(), Resources.flashMilliseconds);
  });
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => {
    const place = this.counted() ? null : this.chatLabel();
    const outcome = this.outcome();
    const opened = [...Object.isNull(outcome) ? [] : [CopiedPart.block(outcome)], ...this.texts().map(t => CopiedPart.markdown(this.linked(t.text))),
      ...this.isCut() ? [CopiedPart.missing] : []];
    return [CopiedPart.words(this.label()), ...Object.isNull(place) ? [] : [CopiedPart.words(place)],
      ...this.isUrgent() ? [CopiedPart.words(Resources.timeJoint, Resources.urgentChip)] : [], CopiedPart.words(Resources.timeJoint, this.time()),
      ...this.isOpen() ? opened : [], ...this.notes().map(t => CopiedPart.block(t))];
  });

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.clipped.release(this));
    effect(() => {
      const message = this.message();
      if (this.isOpen())
        untracked(() => this.clipped.loadShown(this, message));
    });
    effect(() => {
      if (!this.awaitsFlash())
        return;
      untracked(() => {
        if (!this.isOpen())
          this.toggle();
        this.flashReady.emit();
      });
    });
    effect(() => {
      if (Object.isNull(this.flashStart()))
        return;
      untracked(() => {
        if (!this.isOpen())
          this.toggle();
      });
    });
    effect(onCleanup => {
      const row = this.replyRow();
      if (Object.isNull(row) || Object.isNull(this.flashStart()))
        return;
      const render = untracked(() => afterNextRender(() => this.rowReveal?.revealPart(row, this.host), { injector: this.injector }));
      onCleanup(() => render.destroy());
    });
  }

  protected toggle(): void {
    this.rows().toggleLine(this.message(), this.replyIndex());
  }

  protected open(chat: Chat): void {
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected keep(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat, false);
  }

  protected clippedNoteOf(part: MessageDetail | MessageText): ClippedNote | undefined {
    return part instanceof MessageText ? undefined : this.clippedNotes().find(t => t.sequence === part.sequence);
  }

  protected clippedStateOf(sequence: number): ToolCallOutputState {
    return this.clipped.stateOf(this.message().id, [sequence]);
  }

  protected retryClipped(sequence: number): void {
    void this.clipped.loadAsync(this.message(), [sequence]);
  }

  protected linked(text: string): string {
    return ChatLinks.linkedWhole(text, t => this.store.conversation(t)?.title ?? null);
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.folder());
  }

  protected openFile(target: string): void {
    this.links.openFile(target, this.message(), this.folder());
  }
}
