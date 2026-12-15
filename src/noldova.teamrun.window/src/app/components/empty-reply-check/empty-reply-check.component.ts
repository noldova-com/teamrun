/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";
import type { Message } from "@noldova/teamrun.protocol";
import { IconButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { SourceRows } from "../../models/source-rows";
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

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly rows: InputSignal<SourceRows> = input.required<SourceRows>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly isOpen: Signal<boolean> = computed(() => this.rows().areRepliesOpen(this.message()));
  private readonly replies: Signal<readonly Message[]> = computed(() => this.rows().emptyRepliesTo(this.message()));
  protected readonly label: Signal<string> = computed(() => this.replies()
    .map(t => Resources.formatEmptyReplyLabel(this.authorOf(t), this.times.time(t.createdAt))).join(Resources.teammateDocumentSeparator));
  protected readonly details: Signal<string> = computed(() => this.replies()
    .map(t => Resources.formatEmptyReply(this.authorOf(t), this.times.time(t.createdAt),
      Resources.formatDuration(FormatterService.workedOf(t, this.clock.now()))))
    .join(Resources.teammateDocumentSeparator));

  protected toggle(): void {
    this.rows().toggleReplies(this.message());
  }

  private authorOf(reply: Message): string {
    return this.formatter.authorLabel(reply, this.store.kinds(), this.store.providers());
  }
}
