/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, effect, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal, signal,
  type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type CheckCandidate, type Teammate, TeammateName, type WorkCheck, type WorkCheckOptions, WorkCheckState } from "@noldova/teamrun.protocol";
import { AvatarSize, ButtonComponent, ButtonVariant, MenuComponent, MenuGroupComponent, MenuItemComponent, MenuNoteComponent,
  MenuTriggerDirective } from "@noldova/ui.components.angular";

import { ChatStoreService } from "../../services/chat-store.service";
import { TimeFormatService } from "../../services/time-format.service";
import { WorkCheckStoreService } from "../../services/work-check-store.service";
import { CheckedCardComponent } from "../checked-card/checked-card.component";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";

@Component({
  selector: "nol-teamrun-work-check",
  imports: [
    ButtonComponent, CheckedCardComponent, MenuComponent, MenuGroupComponent, MenuItemComponent, MenuNoteComponent, MenuTriggerDirective,
    TeammateAvatarComponent
  ],
  providers: [WorkCheckStoreService.provider],
  templateUrl: "./work-check.component.html",
  styleUrl: "./work-check.component.css",
  host: { "class": "nol-teamrun-work-check", "[class.empty]": "check() === null && !isOffered()" }
})
export class WorkCheckComponent {
  private readonly checks: WorkCheckStoreService = inject(WorkCheckStoreService);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly times: TimeFormatService = inject(TimeFormatService);

  public readonly chatId: InputSignal<string> = input.required<string>();
  public readonly messageId: InputSignal<string> = input.required<string>();
  public readonly writer: InputSignal<string> = input.required<string>();
  public readonly shown: OutputEmitterRef<void> = output<void>();

  protected readonly byline: AvatarSize = AvatarSize.Byline;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly options: WritableSignal<WorkCheckOptions | null> = signal(null);
  private readonly isBusy: WritableSignal<boolean> = signal(false);
  protected readonly builds: WritableSignal<boolean> = signal(false);
  protected readonly problem: WritableSignal<string | null> = signal(null);
  protected readonly isOffered: Signal<boolean> = computed(() => this.checks.isOffered(this.chatId()));
  protected readonly check: Signal<WorkCheck | null> = computed(() => this.checks.checkOf(this.chatId(), this.messageId()));
  protected readonly isAccepted: Signal<boolean> = computed(() => this.check()?.state === WorkCheckState.Accepted);
  protected readonly checker: Signal<Teammate | null> = computed(() => this.teammateOf(this.check()?.checkerId ?? null));
  protected readonly time: Signal<string> = computed(() => this.times.time(this.check()?.at ?? 0));
  protected readonly initials: Signal<string> = computed(() => TeammateName.initials(this.check()?.checker ?? String.empty));
  protected readonly color: Signal<number | null> = computed(() => this.store.teammateColor(this.check()?.checkerId ?? null));
  protected readonly canRepeat: Signal<boolean> = computed(() => {
    const check = this.check();
    return !Object.isNull(check) && this.isOffered() && !check.isRunning && (check.state !== WorkCheckState.Done || check.changedSince.length > 0);
  });

  public constructor() {
    effect(() => this.checks.watch(this.chatId()));
  }

  protected teammateOf(id: string | null): Teammate | null {
    return this.store.teammates().find(t => t.id === id) ?? null;
  }

  protected async readAsync(): Promise<void> {
    this.options.set(null);
    this.problem.set(null);
    try {
      const options = await this.checks.readAsync(this.messageId());
      this.builds.set(options.isTrusted);
      this.options.set(options);
    }
    catch (error) {
      this.note(error);
    }
  }

  protected start(candidate: CheckCandidate): void {
    const options = this.options();
    if (!Object.isNull(options))
      void this.runAsync(() => this.checks.startAsync(this.messageId(), candidate.teammateId, this.builds(), options.commandsKey));
  }

  protected stop(): void {
    void this.runAsync(() => this.checks.stopAsync(this.messageId()));
  }

  protected accept(): void {
    void this.runAsync(() => this.checks.acceptAsync(this.messageId()));
  }

  protected sendBack(text: string): void {
    void this.runAsync(() => this.checks.sendBackAsync(this.messageId(), text));
  }

  private async runAsync(ask: () => Promise<void>): Promise<void> {
    if (this.isBusy())
      return;
    this.isBusy.set(true);
    this.problem.set(null);
    try {
      await ask();
    }
    catch (error) {
      this.note(error);
    }
    finally {
      this.isBusy.set(false);
    }
  }

  private note(error: unknown): void {
    this.problem.set(error instanceof Error ? error.message : String(error));
  }
}
