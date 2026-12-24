/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type Signal, type WritableSignal, computed, inject, signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type UnusedCheckpoints, UnusedCheckpointsOutcome, type UnusedFiles, UnusedFilesKind } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ConfigurationTableComponent, ConfigurationTableDirective,
  ConfigurationTableFillDirective, DialogService } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ConfirmRequest } from "../../models/confirm-request";
import { UnusedFilesRow } from "../../models/unused-files-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ScratchFolders } from "../../services/scratch-folders";
import { TimeFormatService } from "../../services/time-format.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";
import { ScratchDialogComponent } from "../scratch-dialog/scratch-dialog.component";

@Component({
  selector: "nol-teamrun-unused-files",
  imports: [ButtonComponent, ConfigurationTableComponent, ConfigurationTableDirective, ConfigurationTableFillDirective],
  templateUrl: "./unused-files.component.html",
  styleUrls: ["../failure-row.css", "../scratch-table.css", "./unused-files.component.css"]
})
export class UnusedFilesComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly notice: WritableSignal<string | null> = signal(null);
  protected readonly deleting: WritableSignal<string | null> = signal(null);
  protected readonly limit: WritableSignal<number> = signal(Resources.scratchChatLimit);
  private readonly isCounting: WritableSignal<boolean> = signal(false);
  private readonly files: WritableSignal<ReadonlyMap<UnusedFilesKind, UnusedFiles>> = signal(new Map());
  private readonly checkpoints: WritableSignal<readonly UnusedCheckpoints[]> = signal([]);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly folders: ScratchFolders = new ScratchFolders(this.context);
  private readonly leaving: AbortController = new AbortController();

  protected readonly rows: Signal<readonly UnusedFilesRow[]> = computed(() => [
    ...Object.values(UnusedFilesKind).flatMap(t => this.rowOf(t)),
    ...this.checkpoints().map(t => new UnusedFilesRow(t.id, null, Resources.unusedCheckpointsLabel, t.path ?? Resources.unusedCheckpointsNoFolder, t.size, 0, null, t))
  ]);
  protected readonly shown: Signal<readonly UnusedFilesRow[]> = computed(() => this.rows().slice(0, this.limit()));
  protected readonly total: Signal<string> = computed(() => {
    const ofFiles = this.rows().filter(t => !Object.isNull(t.kind));
    return Resources.formatUnusedTotal(ofFiles.reduce((sum, t) => sum + t.files, 0),
      Resources.formatScratchSize(ofFiles.reduce((sum, t) => sum + t.size, 0), this.isCounting()), this.checkpoints().reduce((sum, t) => sum + t.size, 0));
  });

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.leaving.abort());
    void this.readAsync();
  }

  protected showAll(): void {
    this.limit.set(Number.MAX_SAFE_INTEGER);
  }

  protected retry(): void {
    void this.readAsync();
  }

  protected open(kind: UnusedFilesKind): void {
    const dialog = this.dialogs.open(ScratchDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("context", this.context);
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("unusedKind", kind);
    dialog.componentInstance?.closed.subscribe(() => {
      dialog.close();
      void this.attemptAsync(() => this.readFilesAsync(kind));
    });
  }

  protected askDelete({ id, path, size }: UnusedCheckpoints): void {
    const folder = Object.isNull(path) ? null : ConversationActions.folderNameOf(path);
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.unusedCheckpointsDeleteTitle,
      Resources.formatUnusedCheckpointsQuestion(folder, Resources.formatFileSize(size)), Resources.deleteLabel, null, true));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void this.deleteAsync(id, folder);
    });
  }

  private async deleteAsync(id: string, folder: string | null): Promise<void> {
    this.deleting.set(id);
    this.notice.set(null);
    try {
      const outcome = await this.folders.deleteUnusedCheckpointsAsync(id);
      if (outcome === UnusedCheckpointsOutcome.Deleted)
        this.announcer.announce(Resources.unusedCheckpointsDeleted, AnnouncementPoliteness.Polite);
      else
        this.notice.set(outcome === UnusedCheckpointsOutcome.HeldUp ? Resources.formatUnusedCheckpointsHeldUp(folder) : Resources.formatUnusedCheckpointsKept(folder));
    }
    catch (error) {
      this.notice.set(OrganizationStoreService.messageOf(error));
    }
    await this.attemptAsync(() => this.readCheckpointsAsync());
    this.deleting.set(null);
  }

  private rowOf(kind: UnusedFilesKind): readonly UnusedFilesRow[] {
    const items = this.files().get(kind)?.items ?? [];
    if (items.length === 0)
      return [];
    const changedAt = items.map(t => t.changedAt).reduce((last, t) => t > last ? t : last);
    return [new UnusedFilesRow(kind, kind, Resources.unusedFilesLabels[kind], null, items.reduce((sum, t) => sum + t.size, 0),
      items.reduce((sum, t) => sum + t.files, 0), this.times.shortDate(changedAt), null)];
  }

  private async readAsync(): Promise<void> {
    this.error.set(null);
    this.isCounting.set(true);
    for (const kind of Object.values(UnusedFilesKind))
      await this.attemptAsync(() => this.readFilesAsync(kind));
    this.isCounting.set(false);
    await this.attemptAsync(() => this.readCheckpointsAsync());
  }

  private async readCheckpointsAsync(): Promise<void> {
    this.checkpoints.set(await this.folders.listUnusedCheckpointsAsync(this.leaving.signal));
  }

  private async readFilesAsync(kind: UnusedFilesKind): Promise<void> {
    const read = await this.folders.readUnusedAsync(kind, this.leaving.signal);
    this.files.update(t => new Map(t).set(kind, read));
  }

  private async attemptAsync(read: () => Promise<void>): Promise<void> {
    if (this.leaving.signal.aborted)
      return;
    try {
      await read();
    }
    catch (error) {
      if (!this.leaving.signal.aborted)
        this.error.set(OrganizationStoreService.messageOf(error));
    }
  }
}
