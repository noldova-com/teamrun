/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Chat, Message } from "@noldova/teamrun.protocol";
import { type LinkOpenEvent, MarkdownLinkSchemes, type MentionCandidate } from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { ChatLinks } from "../../models/chat-links";
import { CopiedPart } from "../../models/copied-part";
import type { MessageControlState } from "../../models/message-control-state";
import { OrganizationPlace } from "../../models/organization-place";
import type { SentMessage } from "../../models/sent-message";
import { ChatDetails } from "../../services/chat-details";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { ImageViewerService } from "../../services/image-viewer.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { KeepsTabDirective } from "../keeps-tab.directive";

@Component({
  selector: "nol-teamrun-sent-message",
  imports: [KeepsTabDirective, MarkdownViewComponent],
  providers: [ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./sent-message.component.html",
  styleUrls: ["../fold-line.css", "./sent-message.component.css"]
})
export class SentMessageComponent implements ICopiedLine {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly sent: InputSignal<SentMessage> = input.required<SentMessage>();
  public readonly state: InputSignal<MessageControlState> = input.required<MessageControlState>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  protected readonly chat: Signal<Chat | null> = computed(() => {
    const chatId = this.sent().chatId;
    return Object.isNull(chatId) ? null : this.store.conversation(chatId);
  });
  protected readonly recipients: Signal<readonly string[]> = computed(() => this.sent().recipientsIn(this.store.teammates()));
  protected readonly recipientIds: Signal<readonly string[]> = computed(() => {
    const { teammateIds, teammateId } = this.sent();
    return teammateIds.length > 0 || Object.isNull(teammateId) ? teammateIds : [teammateId];
  });
  protected readonly label: Signal<string> = computed(() => Resources.formatSentNames(this.recipients(), this.sent().isReply));
  protected readonly toggleLabel: Signal<string> = computed(() => this.sent().isReply ? this.label() : Resources.formatSentToggleLabel(this.chat()?.title ?? null));
  protected readonly isOpen: Signal<boolean> = computed(() => this.state().sentChoices().get(this.sent().sequence) ?? ChatDetails.otherChatsOpen());
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  private readonly isCut: Signal<boolean> = computed(() => this.message().details.some(t => t.sequence === this.sent().sequence && t.isPartial));
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => {
    const chat = this.chat();
    const place = !Object.isNull(chat) ? [CopiedPart.words(this.chatLabelOf(chat))]
      : Object.isNull(this.sent().chatId) ? [] : [CopiedPart.words(Resources.sentChatGone)];
    const words = [CopiedPart.markdown(this.linked(this.sent().text)), ...this.isCut() ? [CopiedPart.missing] : []];
    return [CopiedPart.words(this.label()), ...place, ...this.isOpen() ? words : []];
  });

  protected toggle(): void {
    const open = !this.isOpen();
    this.state().sentChoices.update(t => new Map(t).set(this.sent().sequence, open));
  }

  protected chatLabelOf(chat: Chat): string {
    return OrganizationPlace.labelOf(chat, this.recipientIds(), this.organizations.organizations(), t => Resources.formatSentChat(t));
  }

  protected open(chat: Chat): void {
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected keep(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat, false);
  }

  protected linked(text: string): string {
    return ChatLinks.linkedWhole(text, t => this.store.conversation(t)?.title ?? null);
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture);
  }

  protected openFile(target: string): void {
    const message = this.message();
    this.links.openFile(target, message, this.store.folderOf(message.chatId));
  }
}
