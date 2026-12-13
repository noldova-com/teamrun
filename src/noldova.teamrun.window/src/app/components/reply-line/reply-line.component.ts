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
  ButtonComponent, ButtonSize, ButtonVariant, type ILinkReferenceSource, type LinkOpenEvent, MarkdownLinkSchemes, type MentionCandidate, MessageText, ToolCallOutputState
} from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import { MessageControlState } from "../../models/message-control-state";
import { OrganizationPlace } from "../../models/organization-place";
import type { WakeReceived } from "../../models/wake-received";
import type { WakeReply } from "../../models/wake-reply";
import { ChatDetails } from "../../services/chat-details";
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
  imports: [ButtonComponent, MarkdownViewComponent],
  providers: [ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./reply-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../fold-line.css", "../sent-message/sent-message.component.css", "./reply-line.component.css"],
  host: {
    class: "nol-teamrun-column", "[class.nol-teamrun-reply-line-open]": "isOpen()", "[class.nol-teamrun-reply-line-flashing]": "flashStart() !== null",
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
  private readonly fallback: MessageControlState = new MessageControlState();
  private readonly folder: Signal<string | null> = computed(() => this.store.folderOf(this.message().chatId));
  private readonly shown: Signal<Message> = computed(() => this.clipped.withLoaded(this.message()));

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly received: InputSignal<WakeReceived> = input.required<WakeReceived>();
  public readonly reply: InputSignal<WakeReply> = input.required<WakeReply>();
  public readonly replyIndex: InputSignal<number> = input.required<number>();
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
  private readonly controls: Signal<MessageControlState> = computed(() => {
    const message = this.message();
    return this.store.messageControlsOf(message.chatId, message.id) ?? this.fallback;
  });
  protected readonly isOpen: Signal<boolean> = computed(() => this.controls().sentChoices().get(this.replyIndex()) ?? ChatDetails.otherChatsOpen());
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
      const message = this.message();
      const controls = this.controls();
      controls.hasChanges;
      untracked(() => this.store.rememberMessageControls(message.id, controls, message.chatId));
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
    const open = !this.isOpen();
    this.controls().sentChoices.update(t => new Map(t).set(this.replyIndex(), open));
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
