/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type InputSignal, type OnInit, type OutputEmitterRef, PendingTasks, type Signal, type WritableSignal, computed, effect, inject, input, output,
  signal } from "@angular/core";

import "@noldova/context.core";
import type { ChatRewindScope, Message } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, ButtonComponent, ButtonVariant, CheckboxComponent, DialogComponent, DialogDescriptionDirective, FieldMessageComponent,
  FieldMessageKind } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";

@Component({
  selector: "nol-teamrun-rewind-dialog",
  imports: [ButtonComponent, CheckboxComponent, DialogComponent, DialogDescriptionDirective, FieldMessageComponent],
  templateUrl: "./rewind-dialog.component.html",
  styleUrls: ["../settings-dialog.css", "./rewind-dialog.component.css"]
})
export class RewindDialogComponent implements OnInit {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly note: FieldMessageKind = FieldMessageKind.Note;
  protected readonly warning: FieldMessageKind = FieldMessageKind.Warning;

  public readonly store: InputSignal<ChatStoreService> = input.required<ChatStoreService>();
  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly closed: OutputEmitterRef<void> = output<void>();

  protected readonly restoreFiles: WritableSignal<boolean> = signal(true);
  protected readonly rewinding: WritableSignal<boolean> = signal(false);
  protected readonly error: WritableSignal<string | null> = signal(null);
  private readonly scope: WritableSignal<ChatRewindScope | null> = signal(null);
  protected readonly noRestoreReason: Signal<string | null> = computed(() => this.scope()?.noRestoreReason ?? null);
  protected readonly restores: Signal<boolean> = computed(() => this.restoreFiles() && Object.isNull(this.noRestoreReason()));
  private readonly startReason: Signal<string | null> = computed(() => this.scope()?.startReason ?? null);
  protected readonly restoreLabel: Signal<string> = computed(() =>
    Object.isNull(this.startReason()) ? Resources.restoreFilesLabel : Resources.restoreFilesThereLabel);
  protected readonly removes: Signal<string> = computed(() => {
    const replies = this.scope()?.replies ?? 0;
    const start = this.startReason();
    const removed = Object.isNull(start) ? Resources.formatRewindRemoved(replies) : `${start} ${Resources.formatRewindRemovedFromThere(replies)}`;
    const keepsSession = this.scope()?.keepsSession ?? null;
    return Object.isNull(keepsSession) || !Object.isNull(this.lostSessionNote()) ? removed
      : `${removed} ${keepsSession ? Resources.rewindKeepsSessionText : Resources.rewindFreshSessionText}`;
  });
  protected readonly wholeFolderNote: Signal<string | null> = computed(() => this.restores() ? this.scope()?.wholeFolderReason ?? null : null);
  private readonly lostSessionNote: Signal<string | null> = computed(() => {
    const scope = this.scope();
    return Object.isNullOrUndefined(scope?.lostSessionReason) ? null : [scope.lostSessionTitle, scope.lostSessionReason].join(Resources.hintSeparator);
  });
  private readonly filesNote: Signal<string | null> = computed(() => this.noRestoreReason() ?? this.wholeFolderNote());
  private readonly workLabel: Signal<string> = computed(() => this.restores() ? Resources.restoringFilesLabel : Resources.rewindingLabel);
  private readonly elapsed: WritableSignal<number | null> = signal(null);
  protected readonly progress: Signal<string | null> = computed(() => {
    const elapsed = this.elapsed();
    if (Object.isNull(elapsed))
      return null;
    return elapsed < Resources.rewindProgressSecondsDelay ? this.workLabel() : `${this.workLabel()} ${Resources.formatDuration(elapsed)}`;
  });

  private readonly clock: ClockService = inject(ClockService);
  private readonly announcer: Announcer = inject(Announcer);
  private readonly tasks: PendingTasks = inject(PendingTasks);
  private stopClock: () => void = () => undefined;

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.endProgress());
    let said: string | null = null;
    effect(() => {
      const lost = this.lostSessionNote();
      const notes = [lost === said ? null : lost, this.filesNote()].filter(t => !Object.isNull(t));
      said = lost;
      if (notes.length > 0)
        this.announcer.announce(notes.join(Resources.hintSeparator), AnnouncementPoliteness.Polite);
    });
  }

  public ngOnInit(): void {
    const done = this.tasks.add();
    void this.store().readRewindScope(this.message()).then(t => this.scope.set(t)).finally(done);
  }

  protected dismiss(): void {
    if (!this.rewinding())
      this.closed.emit();
  }

  protected async rewind(event: globalThis.Event): Promise<void> {
    event.preventDefault();
    if (this.rewinding())
      return;

    this.rewinding.set(true);
    this.error.set(null);
    this.startProgress();
    const store = this.store();
    const result = await store.rewind(this.message(), this.restores(), t => this.error.set(t));
    this.endProgress();
    this.rewinding.set(false);
    if (Object.isNull(result))
      return;
    this.closed.emit();
    store.offerRewoundDraft(result.draft ?? this.message());
  }

  private startProgress(): void {
    const started = this.clock.now();
    const show = (): void => this.elapsed.set(Math.floor((this.clock.now() - started) / Resources.secondMilliseconds) * Resources.secondMilliseconds);
    this.stopClock = this.clock.after(Resources.rewindProgressDelay, () => {
      show();
      this.announcer.announce(this.workLabel(), AnnouncementPoliteness.Polite);
      this.stopClock = this.clock.every(Resources.clockIntervalMilliseconds, show);
    });
  }

  private endProgress(): void {
    this.stopClock();
    this.elapsed.set(null);
  }
}
