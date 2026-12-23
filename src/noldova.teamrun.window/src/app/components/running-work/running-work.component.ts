/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { Message } from "@noldova/teamrun.protocol";
import { ChipComponent, ChipKind, OverlaySide, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { MessageHeaders } from "../../models/message-headers";
import type { ReplySection } from "../../models/reply-section";
import type { RunningWork } from "../../models/running-work";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatStoreService } from "../../services/chat-store.service";
import { FormatterService } from "../../services/formatter.service";

@Component({
  selector: "nol-teamrun-running-work",
  imports: [ChipComponent, TooltipDirective],
  templateUrl: "./running-work.component.html",
  styleUrl: "./running-work.component.css",
  host: { "[class.several]": "works().length > 1" }
})
export class RunningWorkComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  private readonly headers: MessageHeaders = new MessageHeaders(inject(ChatStoreService), inject(FormatterService), this.tasks);

  public readonly joinedStart: InputSignal<ReplySection | undefined> = input<ReplySection>();
  public readonly section: InputSignal<ReplySection | undefined> = input<ReplySection>();
  public readonly replies: InputSignal<readonly Message[]> = input.required<readonly Message[]>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly kind: ChipKind = ChipKind.Status;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly works: Signal<readonly RunningWork[]> = computed(() => this.headers.runningWorkOf(this.replies(), this.section(), this.joinedStart()));

  protected open(work: RunningWork): void {
    const replies = this.replies();
    const [first] = replies;
    if (work.viewName === Resources.backgroundTasksViewName && !Object.isUndefined(first))
      this.tasks.askFor(first.chatId, replies.map(t => t.id), t => this.section()?.includesTask(t) !== false && this.joinedStart()?.includesTask(t) !== false);
    this.context.showView(work.viewName);
  }
}
