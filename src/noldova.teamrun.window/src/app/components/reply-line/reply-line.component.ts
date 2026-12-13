/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, DestroyRef, effect, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal, untracked } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Chat, ContentClip, DetailKind, type Message, type MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import {
  ButtonComponent, ButtonSize, ButtonVariant, IconButtonComponent, type ILinkReferenceSource, type LinkOpenEvent, MarkdownLinkSchemes, type MentionCandidate,
  MessageText, ToolCallOutputState, TooltipDirective
} from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import { OrganizationPlace } from "../../models/organization-place";
import { SourceChoices } from "../../models/source-choices";
import { SourceLabel } from "../../models/source-label";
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
import { OrganizationCatalog } from "../../services/organization-catalog";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-reply-line",
  imports: [ButtonComponent, IconButtonComponent, MarkdownViewComponent, TooltipDirective],
  providers: [ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./reply-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../fold-line.css", "../sent-message/sent-message.component.css", "./reply-line.component.css"],
  host: {
    class: "nol-teamrun-column", "[class.nol-teamrun-reply-line-open]": "isOpen()", "[class.nol-teamrun-reply-line-grouped]": "isGrouped()",
    "[class.nol-teamrun-reply-line-tight]": "isTight()", "[class.nol-teamrun-reply-line-flashing]": "flashStart() !== null",
    "[style.--nol-teamrun-reply-flash-delay.ms]": "flashDelay()"
  }
})
export class ReplyLineComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly folder: Signal<string | null> = computed(() => this.store.folderOf(this.message().chatId));
  private readonly shown: Signal<Message> = computed(() => this.clipped.withLoaded(this.message()));

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly received: InputSignal<WakeReceived> = input.required<WakeReceived>();
  public readonly reply: InputSignal<WakeReply> = input.required<WakeReply>();
  public readonly replyIndex: InputSignal<number> = input.required<number>();
  public readonly rows: InputSignal<SourceRows> = input.required<SourceRows>();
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
  protected readonly references: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.folder);
  protected readonly label: Signal<string> = computed(() => Resources.formatReplyFrom(this.reply().name));
  protected readonly chat: Signal<Chat | null> = computed(() => {
    const chatId = this.received().chatId;
    return Object.isNull(chatId) ? null : this.store.conversation(chatId);
  });
  protected readonly outcome: Signal<string | null> = computed(() => {
    const reply = this.reply();
    return reply.status === MessageStatus.Completed && !Object.isNull(reply.text) ? null
      : Resources.formatWakeReplyHeading(reply.name, reply.status, reply.text);
  });
  protected readonly texts: Signal<readonly (MessageDetail | MessageText)[]> = computed(() => {
    const message = this.shown();
    if (FormatterService.wakeReceivedOf(message)?.isChatReply() === true) {
      const text = this.reply().text;
      return Object.isNull(text) ? [] : [new MessageText(text)];
    }
    return message.details.filter(t => t.kind === DetailKind.Text);
  });
  private readonly clippedNotes: Signal<readonly ClippedNote[]> = computed(() => this.shown().details.flatMap(t => {
    const clip = t.kind === DetailKind.Text ? t.clips.find(u => u.path === ContentClip.pathOf([ProtocolResources.textField])) : undefined;
    return Object.isUndefined(clip) ? [] : [new ClippedNote(t.sequence, Resources.formatOutputShown(t.text.length, clip.length))];
  }));
  protected readonly notes: Signal<readonly string[]> = computed(() => this.replyIndex() === this.received().replies.length - 1
    ? this.message().details.filter(t => t.kind === DetailKind.Note).map(t => t.text) : []);
  protected readonly time: Signal<string> = computed(() => this.times.time(this.message().createdAt));
  protected readonly fullTime: Signal<string> = computed(() => this.times.dateTime(this.message().createdAt));
  protected readonly isOpen: Signal<boolean> = computed(() => this.rows().isLineOpen(this.message(), this.replyIndex()));
  protected readonly isGrouped: Signal<boolean> = computed(() => !Object.isNull(this.rows().runOf(this.message())));
  protected readonly isTight: Signal<boolean> = computed(() => this.rows().isTight(this.message(), this.replyIndex()));
  protected readonly chatLabel: Signal<string | null> = computed(() => {
    const chat = this.chat();
    return !Object.isNull(chat) ? this.chatLabelOf(chat) : Object.isNull(this.received().chatId) ? null : Resources.sentChatGone;
  });
  protected readonly sourceLabels: Signal<readonly SourceLabel[]> = computed(() => this.rows().columns.labels());
  protected readonly longestTimes: Signal<readonly string[]> = computed(() => Resources.longestTimes
    .map(t => this.times.time(t).replace(Resources.digitPattern, Resources.widestDigit)));
  private readonly emptyReplies: Signal<readonly Message[]> = computed(() =>
    this.replyIndex() === this.received().replies.length - 1 ? this.rows().emptyRepliesTo(this.message()) : []);
  protected readonly hasEmptyReply: Signal<boolean> = computed(() => this.emptyReplies().length > 0);
  protected readonly isEmptyReplyOpen: Signal<boolean> = computed(() => this.rows().areRepliesOpen(this.message()));
  protected readonly emptyReplyLabel: Signal<string> = computed(() => this.emptyReplies()
    .map(t => Resources.formatEmptyReplyLabel(this.authorOf(t), this.times.time(t.createdAt))).join(Resources.teammateDocumentSeparator));
  protected readonly emptyReplyDetails: Signal<string> = computed(() => this.emptyReplies()
    .map(t => Resources.formatEmptyReply(this.authorOf(t), this.times.time(t.createdAt),
      Resources.formatDuration(FormatterService.workedOf(t, this.clock.now()))))
    .join(Resources.teammateDocumentSeparator));
  protected readonly flashDelay: Signal<number | null> = computed(() => {
    const start = this.flashStart();
    return Object.isNull(start) ? null : -Math.min(this.clock.now() - start.getTime(), Resources.flashMilliseconds);
  });
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.clipped.release(this));
    effect(() => {
      const message = this.message();
      if (this.isOpen())
        untracked(() => this.clipped.loadShown(this, message));
    });
    effect(() => {
      const label = new SourceLabel(this.label(), this.chatLabel());
      const line = SourceChoices.lineKeyOf(this.message().id, this.replyIndex());
      const columns = this.rows().columns;
      untracked(() => columns.set(line, label));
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
  }

  protected toggle(): void {
    this.rows().toggleLine(this.message(), this.replyIndex());
  }

  protected toggleEmptyReplies(): void {
    this.rows().toggleReplies(this.message());
  }

  protected chatLabelOf(chat: Chat): string {
    const name = this.reply().name;
    const ids = this.store.teammates().filter(t => t.name === name).map(t => t.id);
    const place = OrganizationPlace.of(chat, ids, this.organizations.organizations());
    return Object.isNull(place) ? Resources.formatSentChat(chat.title) : Resources.formatOrganizationPlace(place);
  }

  protected open(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat);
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

  private authorOf(reply: Message): string {
    return this.formatter.authorLabel(reply, this.store.kinds(), this.store.providers());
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
