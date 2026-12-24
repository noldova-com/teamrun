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
import type { ChatScratch, UnusedFilesKind } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, CheckboxComponent, DialogComponent, DialogDescriptionDirective, DialogService, DialogSize,
  FieldMessageComponent, FieldMessageKind, FileBadgeComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { IScratchContents } from "../../interfaces/i-scratch-contents";
import { FolderShowLabel } from "../../models/folder-show-label";
import { ScratchRow } from "../../models/scratch-row";
import { ChatScratchContents } from "../../services/chat-scratch-contents";
import type { ChatStoreService } from "../../services/chat-store.service";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { TimeFormatService } from "../../services/time-format.service";
import { UnusedFilesContents } from "../../services/unused-files-contents";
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
  public readonly conversationId: InputSignal<string> = input(String.empty);
  public readonly unusedKind: InputSignal<UnusedFilesKind | null> = input<UnusedFilesKind | null>(null);
  public readonly closed: OutputEmitterRef<void> = output<void>();

  protected readonly contents: Signal<IScratchContents> = computed(() => {
    const kind = this.unusedKind();
    return Object.isNull(kind) ? new ChatScratchContents(this.context(), this.conversationId()) : new UnusedFilesContents(this.context(), kind);
  });
  protected readonly scratch: WritableSignal<ChatScratch | null> = signal(null);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly isMoving: WritableSignal<boolean> = signal(false);
  protected readonly refused: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly limit: WritableSignal<number> = signal(Resources.scratchRowLimit);
  private readonly counted: WritableSignal<ReadonlyMap<string, number>> = signal(new Map());
  private readonly uncounted: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly picked: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly leaving: AbortController = new AbortController();
  private readonly isReplying: Signal<boolean> = computed(() => this.store().isWorking(this.conversationId()));
  private reading: AbortController = new AbortController();
  private outdated: Set<string> = new Set();
  private isCountRunning: boolean = false;
  private heldAt: DOMPoint = new DOMPoint();

  protected readonly runningNote: Signal<string | null> = computed(() => {
    if (!this.isReplying())
      return null;
    return Resources.formatScratchRunning(this.store().runningReplyOf(this.conversationId())?.teammateName ?? Resources.scratchDefaultTeammate);
  });
  protected readonly isBusy: Signal<boolean> = computed(() => !Object.isNull(this.runningNote()) || this.isMoving());
  protected readonly rows: Signal<readonly ScratchRow[]> = computed(() =>
    (this.scratch()?.items ?? []).map(t => new ScratchRow(t, this.counted().get(t.name) ?? null)).sort((a, b) => ScratchRow.compare(a, b)));
  protected readonly shown: Signal<readonly ScratchRow[]> = computed(() => this.rows().slice(0, this.limit()));
  protected readonly chosen: Signal<readonly ScratchRow[]> = computed(() => this.rows().filter(t => this.picked().has(t.name)));
  protected readonly summary: Signal<string> = computed(() => {
    const total = Resources.formatScratchSize(ScratchRow.sizeOf(this.rows()), this.rows().some(t => this.isWaiting(t)));
    return this.chosen().length === 0 ? Resources.formatScratchSummary(this.rows().length, total)
      : Resources.formatScratchChoice(this.chosen().length, this.rows().length, Resources.formatFileSize(ScratchRow.sizeOf(this.chosen())), total);
  });
  protected readonly moveLabel: Signal<string> = computed(() => Resources.formatScratchMove(this.chosen().length));

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.leaving.abort();
      this.reading.abort();
    });
    effect(() => {
      this.contents();
      if (this.isReplying() && !Object.isNull(untracked(this.scratch)))
        return;
      untracked(() => {
        this.error.set(null);
        void this.readAsync(true);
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

  protected hold(event: MouseEvent): void {
    this.heldAt = new DOMPoint(event.clientX, event.clientY);
  }

  protected press(item: HTMLElement, event: MouseEvent): void {
    const box = item.querySelector<HTMLInputElement>(Resources.scratchBoxSelector)!;
    if (this.isBusy() || box.closest(Resources.checkboxSelector)!.contains(event.target as Node) || this.endsDragOrSelection(event))
      return;
    box.focus({ preventScroll: true });
    box.click();
  }

  protected pickAll(isPicked: boolean): void {
    this.picked.set(new Set(isPicked ? this.rows().map(t => t.name) : []));
  }

  protected sizeOf(row: ScratchRow): string {
    if (row.isLink)
      return Resources.scratchShortcutLabel;
    if (!Object.isNull(row.size))
      return Resources.formatFileSize(row.size);
    return this.isWaiting(row) ? Resources.scratchCountingLabel : Resources.scratchUnknownSize;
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
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-confirm");
    dialog.componentRef?.setInput("request", this.contents().questionOf(rows, rows.length === this.rows().length));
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
      const result = await this.contents().cleanAsync(names);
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
    if (!this.leaving.signal.aborted)
      await this.readAsync(false);
    this.isMoving.set(false);
  }

  private endsDragOrSelection(event: MouseEvent): boolean {
    const moved = Math.hypot(event.clientX - this.heldAt.x, event.clientY - this.heldAt.y);
    const selects = moved > 0 || event.shiftKey || event.detail > 2;
    return event.detail > 0 && (moved > Resources.clickMoveLimit || selects && getSelection()!.type === Resources.rangeSelectionType);
  }

  private isWaiting(row: ScratchRow): boolean {
    return Object.isNull(row.size) && !this.uncounted().has(row.name);
  }

  private async readAsync(isChanged: boolean): Promise<void> {
    this.reading.abort();
    const reading = new AbortController();
    this.reading = reading;
    try {
      const scratch = await this.contents().readAsync(reading.signal);
      reading.signal.throwIfAborted();
      const names = new Set(scratch.items.map(t => t.name));
      this.counted.update(t => new Map([...t].filter(u => names.has(u[0]))));
      this.uncounted.set(new Set());
      if (isChanged)
        this.outdated = new Set(scratch.items.filter(t => Object.isNull(t.size)).map(t => t.name));
      this.picked.update(t => new Set([...t].filter(u => names.has(u))));
      this.scratch.set(scratch);
      void this.countAsync();
    }
    catch (error) {
      if (!reading.signal.aborted)
        this.error.set(OrganizationStoreService.messageOf(error));
    }
  }

  private async countAsync(): Promise<void> {
    if (this.isCountRunning)
      return;
    this.isCountRunning = true;
    for (let name = this.nextToCount(); !Object.isNull(name); name = this.nextToCount()) {
      const counting = name;
      this.outdated.delete(counting);
      try {
        const size = await this.contents().measureAsync(counting, this.leaving.signal);
        this.counted.update(t => new Map(t).set(counting, size));
      }
      catch (error) {
        if (this.leaving.signal.aborted)
          return;
        this.uncounted.update(t => new Set(t).add(counting));
        this.error.set(OrganizationStoreService.messageOf(error));
      }
    }
    this.isCountRunning = false;
  }

  private nextToCount(): string | null {
    const waiting = this.rows().find(t => this.isWaiting(t));
    const next = waiting ?? (this.isReplying() ? undefined : this.rows().find(t => this.outdated.has(t.name)));
    return next?.name ?? null;
  }
}
