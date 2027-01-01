/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type AfterRenderRef, Component, DestroyRef, ElementRef, Injector, type OutputEmitterRef, type Signal, type WritableSignal, afterNextRender, computed,
  inject, output, signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { ErrorCode, type UnusedCheckpoints, UnusedCheckpointsFinishOutcome, UnusedCheckpointsFinishResult, UnusedCheckpointsOutcome, type UnusedFiles,
  UnusedFilesKind } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, ConfigurationTableComponent, ConfigurationTableDirective,
  ConfigurationTableFillDirective, DialogService } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ConfirmRequest } from "../../models/confirm-request";
import { UnusedFilesRow } from "../../models/unused-files-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ScratchFolders } from "../../services/scratch-folders";
import { StoppedRestore } from "../../services/stopped-restore";
import { TimeFormatService } from "../../services/time-format.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";
import { ScratchDialogComponent } from "../scratch-dialog/scratch-dialog.component";

@Component({
  selector: "nol-teamrun-unused-files",
  imports: [ButtonComponent, ConfigurationTableComponent, ConfigurationTableDirective, ConfigurationTableFillDirective],
  templateUrl: "./unused-files.component.html",
  styleUrls: ["../failure-row.css", "../scratch-table.css", "../stacking-rows.css", "./unused-files.component.css"]
})
export class UnusedFilesComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly notice: WritableSignal<string | null> = signal(null);
  protected readonly status: WritableSignal<string | null> = signal(null);
  protected readonly busy: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly limit: WritableSignal<number> = signal(Resources.scratchChatLimit);
  private readonly isCounting: WritableSignal<boolean> = signal(false);
  private readonly files: WritableSignal<ReadonlyMap<UnusedFilesKind, UnusedFiles>> = signal(new Map());
  private readonly checkpoints: WritableSignal<readonly UnusedCheckpoints[]> = signal([]);
  private readonly finished: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly folders: ScratchFolders = new ScratchFolders(this.context);
  private readonly leaving: AbortController = new AbortController();
  private readonly injector: Injector = inject(Injector);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private following: AfterRenderRef | null = null;
  private reads: number = 0;

  protected readonly rows: Signal<readonly UnusedFilesRow[]> = computed(() => [
    ...Object.values(UnusedFilesKind).flatMap(t => this.rowOf(t)),
    ...this.checkpoints().map(t => new UnusedFilesRow(t.id, null, Resources.unusedCheckpointsLabel, t.path ?? Resources.unusedCheckpointsNoFolder, t.size, 0, null,
      t, this.noteOf(t)))
  ]);
  protected readonly shown: Signal<readonly UnusedFilesRow[]> = computed(() => this.rows().slice(0, this.limit()));
  protected readonly total: Signal<string> = computed(() => {
    const ofFiles = this.rows().filter(t => !Object.isNull(t.kind));
    return Resources.formatUnusedTotal(ofFiles.reduce((sum, t) => sum + t.files, 0),
      Resources.formatScratchSize(ofFiles.reduce((sum, t) => sum + t.size, 0), this.isCounting()), this.checkpoints().reduce((sum, t) => sum + t.size, 0));
  });

  public readonly emptied: OutputEmitterRef<void> = output();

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

  protected labelOf({ isRestoreStopped }: UnusedCheckpoints): string {
    return isRestoreStopped ? Resources.unusedFinishLabel : Resources.unusedCheckpointsDeleteLabel;
  }

  protected ask(checkpoints: UnusedCheckpoints): void {
    if (this.busy().has(checkpoints.id))
      return;
    if (checkpoints.isRestoreStopped)
      this.confirm(new StoppedRestore(checkpoints).finishQuestion, () => void this.finishAsync(checkpoints));
    else
      this.confirm(new ConfirmRequest(Resources.unusedCheckpointsDeleteTitle,
        Resources.formatUnusedCheckpointsQuestion(UnusedFilesComponent.folderOf(checkpoints), Resources.formatFileSize(checkpoints.size)),
        Resources.deleteLabel, null, true), () => void this.deleteAsync(checkpoints, false));
  }

  private confirm(request: ConfirmRequest, confirmed: () => void, other: (() => void) | null = null): void {
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", request);
    dialog.componentInstance?.answered.subscribe(isConfirmed => {
      dialog.close();
      if (isConfirmed)
        confirmed();
    });
    if (!Object.isNull(other))
      dialog.componentInstance?.other.subscribe(() => {
        dialog.close();
        other();
      });
  }

  private async finishAsync(checkpoints: UnusedCheckpoints): Promise<void> {
    const failed = await this.runAsync(checkpoints.id, async () => {
      const result = await this.finishedAsync(checkpoints.id);
      if (Object.isString(result))
        return result;
      const done = StoppedRestore.doneOf(result);
      if (!Object.isNull(done)) {
        this.finished.update(t => new Map(t).set(checkpoints.id, done));
        this.announcer.announce(done, AnnouncementPoliteness.Polite);
      }
      if (result.outcome === UnusedCheckpointsFinishOutcome.Kept)
        this.notice.set(Resources.formatUnusedFinishKept(UnusedFilesComponent.folderOf(checkpoints)));
      return result;
    });
    if (!Object.isNull(failed) && !this.leaving.signal.aborted)
      this.tellFailure(checkpoints, failed);
  }

  private async finishedAsync(id: string): Promise<UnusedCheckpointsFinishResult | string> {
    try {
      return await this.folders.finishUnusedCheckpointsAsync(id);
    }
    catch (error) {
      if (error instanceof RuntimeRequestException && error.code === ErrorCode.Conflict)
        throw error;
      return OrganizationStoreService.messageOf(error);
    }
  }

  private tellFailure(checkpoints: UnusedCheckpoints, failed: UnusedCheckpointsFinishResult | string): void {
    const restore = new StoppedRestore(checkpoints);
    const isError = Object.isString(failed);
    const failure = isError ? restore.failureOfError(failed) : restore.failureOf(failed);
    const result = isError ? new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Blocked) : failed;
    if (!Object.isNull(failure))
      this.confirm(failure, () => void this.finishAsync(checkpoints),
        () => this.confirm(restore.deleteQuestionOf(result), () => void this.deleteAsync(checkpoints, true)));
  }

  private async deleteAsync(checkpoints: UnusedCheckpoints, givesUpRestore: boolean): Promise<void> {
    const { id } = checkpoints;
    const folder = UnusedFilesComponent.folderOf(checkpoints);
    await this.runAsync(id, async () => {
      const { outcome, notPutBack, leftFolders } = await this.folders.deleteUnusedCheckpointsAsync(id, givesUpRestore);
      if (outcome === UnusedCheckpointsOutcome.Deleted) {
        this.show(this.checkpoints().filter(t => t.id !== id));
        if (notPutBack.length + leftFolders.length === 0)
          this.announcer.announce(Resources.unusedCheckpointsDeleted, AnnouncementPoliteness.Polite);
        else
          this.status.set(Resources.formatUnusedDeleted(notPutBack, leftFolders));
      }
      else
        this.notice.set(outcome === UnusedCheckpointsOutcome.HeldUp ? UnusedFilesComponent.heldUpOf(folder, givesUpRestore)
          : Resources.formatUnusedCheckpointsKept(folder));
    });
  }

  private static heldUpOf(folder: string | null, givesUpRestore: boolean): string {
    return givesUpRestore ? Resources.formatUnusedGiveUpHeldUp(folder) : Resources.formatUnusedCheckpointsHeldUp(folder);
  }

  private async runAsync<T>(id: string, actAsync: () => Promise<T>): Promise<T | null> {
    let result: T | null = null;
    this.busy.update(t => new Set(t).add(id));
    this.notice.set(null);
    this.status.set(null);
    try {
      result = await actAsync();
    }
    catch (error) {
      this.notice.set(OrganizationStoreService.messageOf(error));
    }
    await this.attemptAsync(() => this.readCheckpointsAsync());
    this.busy.update(t => new Set([...t].filter(u => u !== id)));
    return result;
  }

  private noteOf({ id, isRestoreStopped }: UnusedCheckpoints): string | null {
    const finished = this.finished().get(id);
    return isRestoreStopped ? Resources.unusedRestoreStopped : Object.isUndefined(finished) ? null : finished;
  }

  private static folderOf({ path }: UnusedCheckpoints): string | null {
    return Object.isNull(path) ? null : ConversationActions.folderNameOf(path);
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
    const read = ++this.reads;
    const listed = await this.folders.listUnusedCheckpointsAsync(this.leaving.signal);
    if (read === this.reads)
      this.show(listed);
  }

  private show(checkpoints: readonly UnusedCheckpoints[]): void {
    const at = this.rowButtons().findIndex(t => t === this.host.ownerDocument.activeElement);
    const focused = this.rowButtons()[at];
    this.checkpoints.set(checkpoints);
    if (Object.isUndefined(focused))
      return;
    this.following?.destroy();
    this.following = afterNextRender(() => {
      if (!focused.isConnected)
        this.focusRow(at);
    }, { injector: this.injector });
  }

  private focusRow(at: number): void {
    const buttons = this.rowButtons();
    const next = buttons[at] ?? buttons.at(-1);
    if (Object.isUndefined(next))
      this.emptied.emit();
    else
      next.focus();
  }

  private rowButtons(): readonly HTMLButtonElement[] {
    return [...this.host.querySelectorAll<HTMLButtonElement>(Resources.unusedRowButtonSelector)];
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
