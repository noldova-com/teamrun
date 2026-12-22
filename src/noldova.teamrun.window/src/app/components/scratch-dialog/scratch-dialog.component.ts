/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type InputSignal, type OutputEmitterRef, type Signal, type WritableSignal, computed, effect, inject, input, output, signal,
  untracked } from "@angular/core";

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import type { ChatScratch } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, CheckboxComponent, DialogComponent, DialogDescriptionDirective, DialogService, DialogSize,
  FieldMessageComponent, FieldMessageKind, FileBadgeComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ConfirmRequest } from "../../models/confirm-request";
import { FolderShowLabel } from "../../models/folder-show-label";
import { ScratchRow } from "../../models/scratch-row";
import type { ChatStoreService } from "../../services/chat-store.service";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ScratchFolders } from "../../services/scratch-folders";
import { TimeFormatService } from "../../services/time-format.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";

@Component({
  selector: "nol-teamrun-scratch-dialog",
  imports: [ButtonComponent, CheckboxComponent, DialogComponent, DialogDescriptionDirective, FieldMessageComponent, FileBadgeComponent, TooltipDirective],
  templateUrl: "./scratch-dialog.component.html",
  styleUrl: "./scratch-dialog.component.css"
})
export class ScratchDialogComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly medium: DialogSize = DialogSize.Medium;
  protected readonly note: FieldMessageKind = FieldMessageKind.Note;
  protected readonly showLabel: string = FolderShowLabel.of(navigator.platform);

  public readonly context: InputSignal<IWindowPartContext> = input.required<IWindowPartContext>();
  public readonly store: InputSignal<ChatStoreService> = input.required<ChatStoreService>();
  public readonly conversationId: InputSignal<string> = input.required<string>();
  public readonly closed: OutputEmitterRef<void> = output<void>();

  protected readonly scratch: WritableSignal<ChatScratch | null> = signal(null);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly isMoving: WritableSignal<boolean> = signal(false);
  protected readonly refused: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly limit: WritableSignal<number> = signal(Resources.scratchRowLimit);
  private readonly isCounting: WritableSignal<boolean> = signal(false);
  private readonly counted: WritableSignal<ReadonlyMap<string, number>> = signal(new Map());
  private readonly picked: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private reading: AbortController = new AbortController();
  private isDestroyed: boolean = false;

  protected readonly runningNote: Signal<string | null> = computed(() => {
    if (!this.store().isWorking(this.conversationId()))
      return null;
    return Resources.formatScratchRunning(this.store().runningReplyOf(this.conversationId())?.teammateName ?? Resources.scratchDefaultTeammate);
  });
  protected readonly isBusy: Signal<boolean> = computed(() => !Object.isNull(this.runningNote()) || this.isMoving());
  protected readonly rows: Signal<readonly ScratchRow[]> = computed(() =>
    (this.scratch()?.items ?? []).map(t => new ScratchRow(t, this.counted().get(t.name) ?? null)).sort((a, b) => ScratchRow.compare(a, b)));
  protected readonly shown: Signal<readonly ScratchRow[]> = computed(() => this.rows().slice(0, this.limit()));
  protected readonly chosen: Signal<readonly ScratchRow[]> = computed(() => this.rows().filter(t => this.picked().has(t.name)));
  protected readonly summary: Signal<string> = computed(() => {
    const total = Resources.formatScratchSize(ScratchRow.sizeOf(this.rows()), this.isCounting());
    return this.chosen().length === 0 ? Resources.formatScratchSummary(this.rows().length, total)
      : Resources.formatScratchChoice(this.chosen().length, this.rows().length, Resources.formatFileSize(ScratchRow.sizeOf(this.chosen())), total);
  });
  protected readonly moveLabel: Signal<string> = computed(() => Resources.formatScratchMove(this.chosen().length));

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.isDestroyed = true;
      this.reading.abort();
    });
    effect(() => {
      this.context();
      if (this.store().isWorking(this.conversationId()) && !Object.isNull(untracked(this.scratch)))
        return;
      untracked(() => {
        this.error.set(null);
        void this.readAsync(new Map());
      });
    });
  }

  protected isPicked(row: ScratchRow): boolean {
    return this.picked().has(row.name);
  }

  protected pick(row: ScratchRow, isPicked: boolean): void {
    this.picked.update(t => {
      const next = new Set(t);
      if (isPicked)
        next.add(row.name);
      else
        next.delete(row.name);
      return next;
    });
  }

  protected pickAll(isPicked: boolean): void {
    this.picked.set(new Set(isPicked ? this.rows().map(t => t.name) : []));
  }

  protected sizeOf(row: ScratchRow): string {
    if (row.isLink)
      return Resources.scratchLinkLabel;
    return Object.isNull(row.size) ? this.isCounting() ? Resources.scratchCountingLabel : Resources.scratchUnknownSize : Resources.formatFileSize(row.size);
  }

  protected changeOf(row: ScratchRow): string {
    return new Date(row.changedAt).toDateString() === new Date().toDateString() ? Resources.formatScratchToday(this.times.time(row.changedAt))
      : this.times.shortDateTime(row.changedAt);
  }

  protected async show(path: string): Promise<void> {
    try {
      await this.context().showInFolderAsync(path);
    }
    catch (error) {
      this.error.set(OrganizationStoreService.messageOf(error));
    }
  }

  protected showMore(): void {
    this.limit.set(Number.MAX_SAFE_INTEGER);
  }

  protected move(rows: readonly ScratchRow[]): void {
    const isAll = rows.length === this.rows().length;
    const size = rows.some(t => Object.isNull(t.size)) ? null : Resources.formatFileSize(ScratchRow.sizeOf(rows));
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-confirm");
    dialog.componentRef?.setInput("request", new ConfirmRequest(isAll ? Resources.scratchMoveAllTitle : Resources.formatScratchMoveTitle(rows.length),
      isAll ? Resources.formatScratchMoveAllText(rows.length, size) : Resources.formatScratchMoveText(rows.map(t => t.label), size),
      Resources.scratchMoveConfirmLabel));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void this.moveAsync(rows.map(t => t.name));
    });
  }

  private async moveAsync(names: readonly string[]): Promise<void> {
    this.isMoving.set(true);
    this.error.set(null);
    this.refused.set(new Set());
    try {
      const result = await new ScratchFolders(this.context()).cleanAsync(this.conversationId(), names);
      this.refused.set(new Set(result.refused));
      this.picked.set(new Set(result.refused));
      if (result.refused.length > 0)
        this.error.set(Resources.formatScratchRefused(result.refused.length, names.length));
      else
        this.announcer.announce(Resources.formatScratchMoved(result.moved.length), AnnouncementPoliteness.Polite);
    }
    catch (error) {
      this.error.set(OrganizationStoreService.messageOf(error));
    }
    if (!this.isDestroyed)
      await this.readAsync(this.counted());
    this.isMoving.set(false);
  }

  private async readAsync(counted: ReadonlyMap<string, number>): Promise<void> {
    this.reading.abort();
    const reading = new AbortController();
    this.reading = reading;
    const folders = new ScratchFolders(this.context());
    try {
      const scratch = await folders.readAsync(this.conversationId(), reading.signal);
      if (reading.signal.aborted)
        return;
      const names = new Set(scratch.items.map(t => t.name));
      this.counted.set(new Map([...counted].filter(t => names.has(t[0]))));
      this.picked.update(t => new Set([...t].filter(u => names.has(u))));
      this.scratch.set(scratch);
      void this.countAsync(folders, reading.signal);
    }
    catch (error) {
      if (!reading.signal.aborted)
        this.error.set(OrganizationStoreService.messageOf(error));
    }
  }

  private async countAsync(folders: ScratchFolders, signal: AbortSignal): Promise<void> {
    this.isCounting.set(true);
    try {
      for (const row of this.rows().filter(t => Object.isNull(t.size))) {
        const size = await folders.measureAsync(this.conversationId(), row.name, signal);
        if (signal.aborted)
          return;
        this.counted.update(t => new Map(t).set(row.name, size));
      }
    }
    catch (error) {
      if (!signal.aborted)
        this.error.set(OrganizationStoreService.messageOf(error));
    }
    if (!signal.aborted)
      this.isCounting.set(false);
  }
}
