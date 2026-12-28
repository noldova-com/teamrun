/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, type Signal, signal, viewChild, viewChildren,
  type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Chat } from "@noldova/teamrun.protocol";
import { ConfigurationTableComponent, DialogService, IconButtonComponent, TextFieldComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ChatPlacement } from "../../services/chat-placement";
import { ChatRemoval } from "../../services/chat-removal";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { ConversationActions } from "../../services/conversation-actions";
import { TimeFormatService } from "../../services/time-format.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";

@Component({
  selector: "nol-teamrun-archived-chats-view",
  imports: [ConfigurationTableComponent, IconButtonComponent, TextFieldComponent, TooltipDirective],
  providers: [ChatStoreService.provider],
  templateUrl: "./archived-chats-view.component.html",
  styleUrls: ["../settings-view.css", "./archived-chats-view.component.css"]
})
export class ArchivedChatsViewComponent {
  protected readonly resources: typeof Resources = Resources;
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly injector: Injector = inject(Injector);
  private readonly host: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly view: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("view");
  private readonly titles: Signal<readonly ElementRef<HTMLElement>[]> = viewChildren<ElementRef<HTMLElement>>("title");
  private readonly now: WritableSignal<number>;
  private readonly limit: WritableSignal<number> = signal(Resources.archivedChatsShown);
  private readonly isOverflowing: WritableSignal<boolean> = signal(false);

  protected readonly query: WritableSignal<string> = signal(String.empty);
  protected readonly chats: Signal<readonly Chat[]> = this.store.archivedConversations;
  protected readonly found: Signal<readonly Chat[]> = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.chats().filter(t => t.title.toLowerCase().includes(query) || this.projectOf(t).toLowerCase().includes(query));
  });
  protected readonly shown: Signal<readonly Chat[]> = computed(() => this.found().slice(0, this.limit()));
  protected readonly isLong: Signal<boolean> = computed(() => this.isOverflowing() || !String.isNullOrWhitespace(this.query()));

  public constructor() {
    const clock = inject(ClockService);
    const destroy = inject(DestroyRef);
    this.now = signal(clock.now());
    destroy.onDestroy(clock.every(Resources.minuteMilliseconds, () => this.now.set(clock.now())));
    effect(() => {
      this.chats();
      this.now.set(clock.now());
    });
    afterNextRender(() => {
      const sizes = new ResizeObserver(() => this.measure());
      sizes.observe(this.host.nativeElement);
      sizes.observe(this.view().nativeElement);
      destroy.onDestroy(() => sizes.disconnect());
    });
  }

  protected projectOf(chat: Chat): string {
    return this.store.projects().find(t => t.id === chat.projectId)?.name ?? Resources.noProjectLabel;
  }

  protected archivedAt(chat: Chat): string {
    return Object.isNull(chat.archive) ? String.empty : this.times.agoOrDate(chat.archive.at, this.now());
  }

  protected labelOf(chat: Chat): string {
    return chat.archive?.hasNews === true ? Resources.formatUnreadChat(chat.title) : chat.title;
  }

  protected search(event: Event): void {
    if (event.target instanceof HTMLInputElement)
      this.query.set(event.target.value);
  }

  protected showMore(): void {
    this.limit.update(t => t + Resources.archivedChatsShown);
  }

  protected open(chat: Chat): void {
    this.store.leaveOrganization();
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected async unarchiveAsync(chat: Chat): Promise<void> {
    const index = this.shown().indexOf(chat);
    if (await this.store.unarchiveConversation(chat.id))
      this.focusRow(index);
  }

  protected async removeAsync(chat: Chat): Promise<void> {
    const request = await ChatRemoval.requestAsync(this.store, chat);
    if (Object.isNull(request))
      return;
    const index = this.shown().indexOf(chat);
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", request);
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void this.store.deleteConversation(chat.id).then(() => this.focusRow(index));
    });
    dialog.componentInstance?.other.subscribe(() => {
      dialog.close();
      void new ChatPlacement(this.context, this.store, this.dialogs).moveToFolder(chat);
    });
  }

  private focusRow(index: number): void {
    afterNextRender(() => {
      const titles = this.titles();
      titles[Math.min(index, titles.length - 1)]?.nativeElement.focus();
    }, { injector: this.injector });
  }

  private measure(): void {
    if (String.isNullOrWhitespace(this.query()))
      this.isOverflowing.set(this.host.nativeElement.scrollHeight > this.host.nativeElement.clientHeight);
  }
}
