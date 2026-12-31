/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgComponentOutlet } from "@angular/common";
import { afterRenderEffect, Component, computed, createEnvironmentInjector, DestroyRef, effect, ElementRef, EnvironmentInjector, inject, input, type InputSignal, type Signal,
  type Type, untracked, viewChild } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Chat } from "@noldova/teamrun.protocol";
import { Announcer } from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { BoxAboveWatch } from "../../models/box-above-watch";
import { ChatFileActions } from "../../models/chat-file-actions";
import { ChatStoreService } from "../../services/chat-store.service";
import { CommandTargetsService } from "../../services/command-targets.service";
import { ConversationActions } from "../../services/conversation-actions";
import { FormatterService } from "../../services/formatter.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { OrganizationTabs } from "../../services/organization-tabs";
import { ReplyAnnouncements } from "../../services/reply-announcements";
import { ReplyLinksService } from "../../services/reply-links.service";
import { ComposerComponent } from "../composer/composer.component";
import { ConversationMembersComponent } from "../conversation-members/conversation-members.component";
import { HistoryComponent } from "../history/history.component";
import { QuoteButtonComponent } from "../quote-button/quote-button.component";

@Component({
  selector: "nol-teamrun-conversation",
  imports: [ComposerComponent, ConversationMembersComponent, NgComponentOutlet, QuoteButtonComponent],
  providers: [ChatStoreService.provider, ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./conversation.component.html",
  styleUrl: "./conversation.component.css",
  host: {
    "[attr.data-nol-teamrun-conversation]": "instance()",
    "(focusin)": "activate()",
    "(pointerdown)": "activate(); leaveFocus($event)",
    "(keydown)": "composer()?.stopOnEscape($event)",
    "(document:keydown)": "stopOnPageEscape($event)",
    "(document:pointerdown)": "noteInteraction($event)",
    "(document:focusin)": "noteInteraction($event)"
  }
})
export class ConversationComponent {
  protected readonly resources: typeof Resources = Resources;
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly announcements: ReplyAnnouncements = new ReplyAnnouncements(inject(Announcer),
    t => this.formatter.authorLabel(t, this.store.kinds(), this.store.providers()));
  private readonly composerBox: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ComposerComponent, ElementRef<HTMLElement>>(ComposerComponent, { read: ElementRef });
  private readonly historyBox: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("historyBox");
  private shownTitle: string | null = null;
  private shownPlace: string | null = null;
  private placeMissed: boolean = false;
  private interactedInTeamRun: boolean = false;

  public readonly instance: InputSignal<string> = input.required<string>();
  public readonly title: InputSignal<string> = input<string>(String.empty);

  protected readonly composer: Signal<ComposerComponent | undefined> = viewChild(ComposerComponent);
  protected readonly isDeleted: Signal<boolean> = computed(() => this.store.isDeleted(this.instance()));
  protected readonly history: Type<HistoryComponent> = HistoryComponent;
  protected readonly environment: EnvironmentInjector = createEnvironmentInjector([provideMarkdown(), provideCodeHighlighting({ preload: Resources.preloadedCodeLanguages })],
    inject(EnvironmentInjector));
  protected readonly historyInputs: Signal<Record<string, unknown>> = computed(() => ({ chatId: this.instance() }));

  public constructor() {
    const stopAnnouncing = this.store.onReplyEnded(t => this.announcements.ended(t));
    const destroy = inject(DestroyRef);
    afterRenderEffect(onCleanup => {
      const [composer, history] = [this.composerBox(), this.historyBox()];
      if (Object.isUndefined(composer) || Object.isUndefined(history))
        return;
      const watch = new BoxAboveWatch(composer.nativeElement, history.nativeElement);
      onCleanup(() => watch.stop());
    });
    destroy.onDestroy(() => {
      stopAnnouncing();
      this.store.conversationOutOfView(this.instance());
      this.environment.destroy();
    });
    effect(onCleanup => {
      const instance = this.instance();
      onCleanup(CommandTargetsService.of(this.context).provideFiles(instance, new ChatFileActions(
        (path, messageId, sourceChatId) => this.openFile(instance, path, messageId, sourceChatId),
        (path, sourceChatId) => this.links.showInFolder(path, sourceChatId))));
    });
    effect(onCleanup => {
      if (this.isShown())
        onCleanup(this.store.keepMembers(this.instance()));
    });
    effect(onCleanup => {
      if (this.isShown())
        onCleanup(this.store.viewConversation(this.instance()));
    }, { injector: this.environment });
    effect(() => {
      const instance = this.instance();
      if (this.isShown() && this.store.loaded())
        untracked(() => this.show(instance));
    });
    effect(() => {
      const instance = this.instance();
      if (this.store.loaded())
        untracked(() => void this.confirmAsync(instance));
    });
    effect(() => {
      const instance = this.instance();
      if (!this.store.loaded() || !this.store.isHistoryLoaded(instance))
        return;
      const onScreen = this.isShown() && this.store.screenConversationId() === instance;
      const [replies, approvals] = [this.store.workingReplies(), this.store.pendingApprovals()];
      untracked(() => this.announcements.update(instance, onScreen, replies, approvals, t => this.store.historyOf(instance)?.find(t) ?? null));
    });
    effect(() => {
      const id = this.instance();
      const chat = this.store.conversation(id);
      const title = Object.isNull(chat) ? null : OrganizationTabs.titleOf(this.context, this.store, chat);
      untracked(() => this.follow(id, title));
    });
    effect(() => {
      const id = this.instance();
      const conversation = this.store.conversation(id);
      const breadcrumb = Object.isNull(conversation) ? [] : ConversationActions.breadcrumbOf(this.store, conversation.projectId, conversation.attachedFolder);
      untracked(() => this.followPlace(id, conversation, breadcrumb));
    });
  }

  protected stopOnPageEscape(event: KeyboardEvent): void {
    if (event.target === document.body && this.interactedInTeamRun && this.isShown() && this.store.screenConversationId() === this.instance())
      this.composer()?.stopOnEscape(event);
  }

  protected noteInteraction(event: globalThis.Event): void {
    this.interactedInTeamRun = ConversationComponent.isInTeamRun(event.target);
  }

  protected leaveFocus(event: PointerEvent): void {
    if (!ConversationComponent.isWithin(event.target, Resources.planCardSelector))
      this.store.clearPlanFocus();
    const focus = this.store.subAgentFocus();
    if (!Object.isNull(focus) && !ConversationComponent.isWithin(event.target, Resources.formatSubAgentStepSelector(focus.messageId, focus.step)))
      this.store.clearSubAgentFocus();
  }

  protected activate(): void {
    void this.store.activateConversation(this.instance());
  }

  private openFile(chatId: string, path: string, messageId: string | null, sourceChatId: string): void {
    const message = Object.isNull(messageId) ? null : this.store.historyOf(chatId)?.find(messageId) ?? null;
    if (Object.isNull(message))
      this.links.openChatFile(path, sourceChatId, this.store.folderOf(sourceChatId));
    else
      this.links.openFile(path, message, this.store.folderOf(sourceChatId));
  }

  private async confirmAsync(instance: string): Promise<void> {
    if (this.store.hasConversation(instance))
      return;
    if (await this.store.confirmConversation(instance) && this.store.hasConversation(instance) && this.isShown() && this.instance() === instance)
      this.show(instance);
  }

  private show(instance: string): void {
    void this.store.conversationInView(instance);
  }

  private follow(id: string, title: string | null): void {
    const shown = this.shownTitle ?? this.title();
    this.shownTitle = title ?? shown;
    if (!Object.isNull(title) && title !== shown)
      this.context.updateDocument(Resources.conversationDocumentName, id, { title });
  }

  private followPlace(id: string, conversation: Chat | null, breadcrumb: readonly string[]): void {
    if (Object.isNull(conversation) || breadcrumb.length === 0) {
      if (this.store.loaded())
        this.placeMissed = true;
      return;
    }
    const shown = this.shownPlace;
    const place = JSON.stringify(breadcrumb);
    this.shownPlace = place;
    if (Object.isNull(shown) ? this.placeMissed || !Object.isNull(conversation.attachedFolder) : shown !== place)
      this.context.updateDocument(Resources.conversationDocumentName, id, { breadcrumb });
  }

  private static isWithin(target: EventTarget | null, selector: string): boolean {
    return target instanceof Element && !Object.isNull(target.closest(selector));
  }

  private static isInTeamRun(target: EventTarget | null): boolean {
    for (let element = target instanceof Element ? target : null; !Object.isNull(element); element = element.parentElement)
      if (element.localName.startsWith(Resources.teamRunTagPrefix))
        return true;
    return false;
  }
}
