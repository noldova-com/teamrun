/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, type InputSignal, type Signal, signal, untracked, viewChild, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { ReplyPanel, type ReplySummary } from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  IconButtonComponent,
  TooltipDirective,
  VirtualCopyMessages,
  VirtualListAlign,
  VirtualListComponent,
  VirtualListEdge,
  VirtualListKind,
  type VirtualListPosition,
  type VirtualRowCopy,
  VirtualRowDirective
} from "@noldova/ui.components.angular";

import { CopiedRow } from "../../models/copied-row";
import { MessageFocus } from "../../models/message-focus";
import type { ReplyHistorySource } from "../../models/reply-history-source";
import { Resources } from "../../../resources";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClippedContentService } from "../../services/clipped-content.service";
import { CopiedLinesService } from "../../services/copied-lines.service";
import { ReplyHistoryService } from "../../services/reply-history.service";
import { ReplyHistoryRowComponent } from "../reply-history-row/reply-history-row.component";

@Component({
  selector: "nol-teamrun-reply-history",
  imports: [ButtonComponent, IconButtonComponent, ReplyHistoryRowComponent, TooltipDirective, VirtualListComponent, VirtualRowDirective],
  providers: [ChatStoreService.provider, ClippedContentService.provider, CopiedLinesService, ReplyHistoryService],
  host: { "(wheel)": "unpin()", "(pointerdown)": "unpin()", "(keydown)": "unpin()" },
  templateUrl: "./reply-history.component.html",
  styleUrl: "./reply-history.component.css"
})
export class ReplyHistoryComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly injector: Injector = inject(Injector);
  private readonly copiedLines: CopiedLinesService = inject(CopiedLinesService);
  private readonly list: Signal<VirtualListComponent<ReplySummary> | undefined> = viewChild(VirtualListComponent);
  private readonly heading: Signal<ElementRef<HTMLElement> | undefined> = viewChild("heading", { read: ElementRef });
  private readonly clearButton: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild("clearButton", { read: ElementRef });
  private shownFocus: MessageFocus | null = null;
  private pinnedId: string | null = null;
  private revealing: MessageFocus | null = null;
  private pinFrame: number | null = null;

  public readonly panel: InputSignal<ReplyPanel> = input.required<ReplyPanel>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly history: ReplyHistoryService = inject(ReplyHistoryService);
  protected readonly feed: VirtualListKind = VirtualListKind.Feed;
  protected readonly newestLast: VirtualListEdge = VirtualListEdge.End;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly copyMessages: VirtualCopyMessages = new VirtualCopyMessages(Resources.copyMessagesLoading, Resources.copyMessagesFailed, Resources.copyMessagesTooMany);
  protected readonly copiedRowOf: (item: ReplySummary) => VirtualRowCopy | null = (item: ReplySummary) => untracked(() => this.copyOf(item));
  protected readonly label: Signal<string> = computed(() => Resources.replyPanelTitles[this.panel()]);
  protected readonly emptyText: Signal<string> = computed(() => {
    if (Object.isNull(this.store.shownConversationId()))
      return Resources.noChatOpenText;
    return this.panel() === ReplyPanel.Changes && this.history.ranCommands() ? Resources.noFolderChangesText : Resources.replyPanelEmptyTexts[this.panel()];
  });
  protected readonly hasHeader: Signal<boolean> = computed(() => this.panel() === ReplyPanel.Plan && !Object.isNull(this.store.shownConversationId()));
  protected readonly canClear: Signal<boolean> = computed(() => {
    const source = this.history.source();
    source?.changes();
    return this.history.hasMore() || (source?.items.some(t => this.history.isFinishedPlan(t)) ?? false);
  });
  protected readonly selectedId: WritableSignal<string | null> = signal(null);
  protected readonly isReaderAtEnd: WritableSignal<boolean> = signal(true);
  protected readonly isEmpty: Signal<boolean> = computed(() =>
    (this.history.source()?.length() ?? 0) === 0 && !this.history.loading() && !this.history.hasUnreadable() && Object.isNull(this.history.error()));

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (!Object.isNull(this.pinFrame))
        cancelAnimationFrame(this.pinFrame);
    });
    effect(() => {
      const conversationId = this.store.shownConversationId();
      const panel = this.panel();
      this.store.resyncs();
      untracked(() => {
        this.selectedId.set(null);
        this.shownFocus = null;
        this.isReaderAtEnd.set(true);
        this.unpin();
        this.history.select(conversationId, panel);
      });
    });
    effect(() => {
      const focus = this.store.planFocus();
      const list = this.list();
      if (this.panel() === ReplyPanel.Plan && Object.isNull(focus)) {
        untracked(() => this.clearSelection());
        return;
      }
      if (this.panel() !== ReplyPanel.Plan || Object.isNull(focus) || focus === this.shownFocus || Object.isUndefined(list)
        || focus.conversationId !== this.store.shownConversationId())
        return;
      this.history.source()?.length();
      untracked(() => void this.show(focus, list));
    });
  }

  private async show(focus: MessageFocus, list: VirtualListComponent<ReplySummary>): Promise<void> {
    this.shownFocus = focus;
    this.pinnedId = null;
    this.revealing = focus;
    const index = await this.history.indexOf(focus.messageId);
    if (focus !== this.store.planFocus())
      return;
    if (Object.isNull(index)) {
      this.shownFocus = null;
      return;
    }
    this.selectedId.set(focus.messageId);
    if (this.revealing !== focus)
      return;
    this.pinnedId = focus.messageId;
    list.reveal(index, VirtualListAlign.Start);
  }

  protected async clear(): Promise<void> {
    const button = this.clearButton()?.nativeElement;
    const hadFocus = !Object.isUndefined(button) && button.ownerDocument.activeElement === button;
    await this.history.clearFinishedPlans();
    if (hadFocus)
      afterNextRender(() => {
        const owner = button.ownerDocument;
        if (button.disabled && (owner.activeElement === button || owner.activeElement === owner.body))
          this.heading()?.nativeElement.focus();
      }, { injector: this.injector });
  }

  protected choose(summary: ReplySummary): void {
    const focus = new MessageFocus(summary.preview.chatId, summary.preview.id, summary.preview.sequence, true);
    this.unpin();
    this.shownFocus = focus;
    this.selectedId.set(focus.messageId);
    this.store.showPlan(focus);
  }

  protected keepPinned(source: ReplyHistorySource, list: VirtualListComponent<ReplySummary>): void {
    if (Object.isNull(this.pinnedId) || !Object.isNull(this.pinFrame))
      return;
    this.pinFrame = requestAnimationFrame(() => {
      this.pinFrame = null;
      this.revealPinned(source, list);
    });
  }

  private revealPinned(source: ReplyHistorySource, list: VirtualListComponent<ReplySummary>): void {
    const index = source.items.findIndex(t => t.preview.id === this.pinnedId);
    if (index < 0)
      this.pinnedId = null;
    else
      list.reveal(index, VirtualListAlign.Start);
  }

  private copyOf(item: ReplySummary): VirtualRowCopy | null {
    const { id } = item.preview;
    const { activity, files } = this.history.expansionOf(id);
    const isOpened = this.panel() !== ReplyPanel.Plan && activity().size + files().size > 0;
    if (isOpened && Object.isNull(this.history.shownDetailsOf(id))) {
      this.history.readOpened(id);
      return null;
    }
    const row = new CopiedRow(() => this.copiedLines.of(ReplyHistoryRowComponent, new Map<string, unknown>([["summary", item], ["panel", this.panel()]])));
    return isOpened && row.isCut ? null : row;
  }

  private clearSelection(): void {
    this.selectedId.set(null);
    this.shownFocus = null;
    this.unpin();
  }

  protected unpin(): void {
    this.pinnedId = null;
    this.revealing = null;
  }

  protected remember(position: VirtualListPosition): void {
    if (position.isFollowing && !this.isReaderAtEnd())
      this.history.forgetShownPlans();
    this.isReaderAtEnd.set(position.isFollowing);
    if (position.index < Resources.replyEdgeRows)
      void this.history.loadOlder();
  }
}
