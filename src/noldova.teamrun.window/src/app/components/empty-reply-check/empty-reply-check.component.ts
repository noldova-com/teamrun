/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal } from "@angular/core";
import type { Message } from "@noldova/teamrun.protocol";
import { IconButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { FormatterService } from "../../services/formatter.service";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-empty-reply-check",
  imports: [IconButtonComponent, TooltipDirective],
  templateUrl: "./empty-reply-check.component.html",
  styleUrl: "./empty-reply-check.component.css"
})
export class EmptyReplyCheckComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly formatter: FormatterService = inject(FormatterService);

  public readonly replies: InputSignal<readonly Message[]> = input.required<readonly Message[]>();
  public readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly toggled: OutputEmitterRef<void> = output();

  protected readonly resources: typeof Resources = Resources;
  protected readonly label: Signal<string> = computed(() => Resources.formatEmptyReplies(this.replies().length));
  protected readonly details: Signal<string> = computed(() => this.replies()
    .map(t => Resources.formatEmptyReply(this.authorOf(t), this.times.time(t.createdAt),
      Resources.formatDuration(FormatterService.workedOf(t, this.clock.now()))))
    .join(Resources.teammateDocumentSeparator));

  private authorOf(reply: Message): string {
    return this.formatter.authorLabel(reply, this.store.kinds(), this.store.providers());
  }
}
