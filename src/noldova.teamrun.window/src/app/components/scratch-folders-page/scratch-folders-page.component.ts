/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, ElementRef, type Signal, type WritableSignal, computed, effect, inject, signal, viewChild } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Chat, ChatScratchSize } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, ConfigurationTableComponent, ConfigurationTableDirective, ConfigurationTableFillDirective,
  DialogService } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ScratchChatRow } from "../../models/scratch-chat-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ScratchFolders } from "../../services/scratch-folders";
import { TimeFormatService } from "../../services/time-format.service";
import { ScratchDialogComponent } from "../scratch-dialog/scratch-dialog.component";
import { ScratchRulesComponent } from "../scratch-rules/scratch-rules.component";
import { UnusedFilesComponent } from "../unused-files/unused-files.component";

@Component({
  selector: "nol-teamrun-scratch-folders-page",
  imports: [ButtonComponent, ConfigurationTableComponent, ConfigurationTableDirective, ConfigurationTableFillDirective, ScratchRulesComponent,
    UnusedFilesComponent],
  providers: [ChatStoreService.provider],
  templateUrl: "./scratch-folders-page.component.html",
  styleUrls: ["../failure-row.css", "../scratch-table.css", "../stacking-rows.css", "./scratch-folders-page.component.css"]
})
export class ScratchFoldersPageComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly isCounting: WritableSignal<boolean> = signal(false);
  protected readonly isRead: WritableSignal<boolean> = signal(false);
  protected readonly limit: WritableSignal<number> = signal(Resources.scratchChatLimit);
  private readonly sizes: WritableSignal<ReadonlyMap<string, ChatScratchSize>> = signal(new Map());
  private readonly chats: Signal<ElementRef<HTMLElement>> = viewChild.required("chats", { read: ElementRef });
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly catalog: OrganizationCatalog = OrganizationCatalog.of(this.context);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly folders: ScratchFolders = new ScratchFolders(this.context);
  private readonly leaving: AbortController = new AbortController();
  private readonly working: Signal<readonly string[]> = computed(() => [...this.sizes().keys()].filter(t => this.store.isWorking(t)));
  private replying: readonly string[] = [];

  protected readonly rows: Signal<readonly ScratchChatRow[]> = computed(() => [...this.sizes()].flatMap(([chatId, { size, usedAt }]) => {
    const chat = this.store.conversation(chatId);
    return Object.isNull(chat) ? [] : [new ScratchChatRow(chatId, chat.title, this.placeOf(chat), size, this.usedOf(chatId, usedAt))];
  }).sort((a, b) => ScratchChatRow.compare(a, b)));
  protected readonly shown: Signal<readonly ScratchChatRow[]> = computed(() => this.rows().slice(0, this.limit()));
  protected readonly total: Signal<string> = computed(() => Resources.formatScratchTotal(
    Resources.formatScratchSize(this.rows().reduce((sum, t) => sum + (t.size ?? 0), 0), this.isCounting()), this.rows().length));

  public constructor() {
    effect(() => this.follow(this.working()));
    inject(DestroyRef).onDestroy(() => this.leaving.abort());
    void this.readAsync();
  }

  protected sizeOf(row: ScratchChatRow): string {
    return Object.isNull(row.size) ? this.isCounting() ? Resources.scratchCountingLabel : Resources.scratchUnknownSize : Resources.formatFileSize(row.size);
  }

  protected showAll(): void {
    this.limit.set(Number.MAX_SAFE_INTEGER);
  }

  protected retry(): void {
    void this.readAsync();
  }

  protected focusChats(): void {
    this.chats().nativeElement.focus();
  }

  protected open(row: ScratchChatRow): void {
    const dialog = this.dialogs.open(ScratchDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("context", this.context);
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("conversationId", row.chatId);
    dialog.componentInstance?.closed.subscribe(() => {
      dialog.close();
      void this.recountAsync([row.chatId]);
    });
  }

  private placeOf(chat: Chat): string | null {
    const organizationId = chat.organizationChat?.organizationId ?? chat.place?.organizationId ?? null;
    if (!Object.isNull(organizationId))
      return this.catalog.organizations().find(t => t.id === organizationId)?.name ?? null;
    return this.store.projects().find(t => t.id === chat.projectId)?.name ?? null;
  }

  private usedOf(chatId: string, usedAt: string): string {
    if (this.store.isWorking(chatId))
      return Resources.scratchReplyRunning;
    return new Date(usedAt).toDateString() === new Date().toDateString() ? Resources.scratchTodayLabel : this.times.shortDate(usedAt);
  }

  private follow(working: readonly string[]): void {
    const before = this.replying;
    this.replying = working;
    if (before.some(t => !working.includes(t)))
      void this.readUsesAsync();
  }

  private async readUsesAsync(): Promise<void> {
    try {
      const uses = new Map((await this.folders.listAsync(this.leaving.signal)).map(t => [t.chatId, t.usedAt]));
      this.sizes.update(t => new Map([...t].map(([chatId, listed]) =>
        [chatId, new ChatScratchSize(chatId, listed.size, uses.get(chatId) ?? listed.usedAt)])));
    }
    catch (error) {
      this.fail(error);
    }
  }

  private async readAsync(): Promise<void> {
    this.error.set(null);
    try {
      const listed = await this.folders.listAsync(this.leaving.signal);
      this.sizes.set(new Map(listed.map(t => [t.chatId, t])));
      this.isRead.set(true);
      await this.recountAsync(listed.map(t => t.chatId));
    }
    catch (error) {
      this.fail(error);
    }
  }

  private async recountAsync(chatIds: readonly string[]): Promise<void> {
    this.isCounting.set(true);
    for (const chatId of chatIds)
      try {
        const size = await this.folders.measureAsync(chatId, null, this.leaving.signal);
        this.sizes.update(t => new Map([...t].filter(u => u[0] !== chatId || size > 0).map(u =>
          u[0] === chatId ? [chatId, new ChatScratchSize(chatId, size, u[1].usedAt)] : u)));
      }
      catch (error) {
        if (this.leaving.signal.aborted)
          return;
        if (!Object.isNull(this.store.conversation(chatId)))
          this.fail(error);
      }
    this.isCounting.set(false);
  }

  private fail(error: unknown): void {
    if (!this.leaving.signal.aborted)
      this.error.set(OrganizationStoreService.messageOf(error));
  }
}
