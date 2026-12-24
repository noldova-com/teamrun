/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, output, type InputSignal, type OutputEmitterRef, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { ChatReminder } from "@noldova/teamrun.protocol";
import { IconButtonComponent, OverlaySide, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ReminderRepeat } from "../../models/reminder-repeat";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-reminder-row",
  imports: [IconButtonComponent, TooltipDirective],
  templateUrl: "./reminder-row.component.html",
  styleUrl: "./reminder-row.component.css"
})
export class ReminderRowComponent {
  private static count: number = 0;
  private readonly times: TimeFormatService = inject(TimeFormatService);

  public readonly reminder: InputSignal<ChatReminder> = input.required<ChatReminder>();
  public readonly name: InputSignal<string> = input.required<string>();
  public readonly now: InputSignal<number> = input.required<number>();
  public readonly isCancelling: InputSignal<boolean> = input.required<boolean>();
  public readonly error: InputSignal<string | null> = input.required<string | null>();
  public readonly toggled: OutputEmitterRef<void> = output();
  public readonly cancelled: OutputEmitterRef<void> = output();

  protected readonly resources: typeof Resources = Resources;
  protected readonly above: OverlaySide = OverlaySide.above;
  protected readonly id: string = `${Resources.reminderRowIdPrefix}${ReminderRowComponent.count++}`;
  protected readonly isOpen: WritableSignal<boolean> = signal(false);
  protected readonly due: Signal<string> = computed(() =>
    Resources.formatReminderDue(this.name(), this.times.upcoming(this.reminder().dueAt, this.now()), this.reminder().repeats));
  protected readonly repeat: Signal<string | null> = computed(() => this.reminder().repeats ? ReminderRepeat.textOf(this.reminder().schedule) : null);

  protected toggle(): void {
    this.toggled.emit();
    this.isOpen.update(t => !t);
  }

  protected cancel(): void {
    if (!this.isCancelling())
      this.cancelled.emit();
  }
}
