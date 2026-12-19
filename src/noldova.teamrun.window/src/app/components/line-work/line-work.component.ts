/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal } from "@angular/core";
import "@noldova/context.core";
import { type Message, MessageStatus } from "@noldova/teamrun.protocol";
import { IconButtonComponent, ToolCallStatus, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { TeammateStatus } from "../../enums/teammate-status";
import { MessageHeaders } from "../../models/message-headers";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatStoreService } from "../../services/chat-store.service";
import { FormatterService } from "../../services/formatter.service";
import { RunningWorkComponent } from "../running-work/running-work.component";
import { TeammateStatusComponent } from "../teammate-status/teammate-status.component";

@Component({
  selector: "nol-teamrun-line-work",
  imports: [IconButtonComponent, RunningWorkComponent, TeammateStatusComponent, TooltipDirective],
  templateUrl: "./line-work.component.html",
  styleUrl: "./line-work.component.css"
})
export class LineWorkComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly headers: MessageHeaders = new MessageHeaders(this.store, this.formatter, inject(BackgroundTaskStoreService));

  public readonly replies: InputSignal<readonly Message[]> = input.required<readonly Message[]>();

  public readonly waiting: InputSignal<number> = input(0);
  public readonly isWaitingOpen: InputSignal<boolean> = input(false);
  public readonly isListed: InputSignal<boolean> = input(false);
  public readonly waitingToggled: OutputEmitterRef<void> = output();

  protected readonly resources: typeof Resources = Resources;
  protected readonly live: Signal<Message | null> = computed(() =>
    this.formatter.askingIn(this.replies()) ?? this.formatter.newestActiveIn(this.replies()));
  protected readonly working: Signal<TeammateStatus> = computed(() => this.live()?.status === MessageStatus.AwaitingApproval ? TeammateStatus.WaitingForYou : TeammateStatus.Working);
  private readonly stoppable: Signal<readonly Message[]> = computed(() => this.formatter.stoppableOf(this.replies()));
  protected readonly canStop: Signal<boolean> = computed(() => this.stoppable().length > 0);
  protected readonly stopping: Signal<boolean> = computed(() => this.canStop() && this.stoppable().every(t => this.store.isCancelling(t.id)));
  protected readonly stopLabel: Signal<string> = computed(() => Resources.formatStopReplies(this.stoppable().length));
  protected readonly stopNames: Signal<string | null> = computed(() => this.stoppable().length < 2 ? null
    : Resources.formatNames([...new Set(this.stoppable().map(t => this.formatter.authorLabel(t, this.store.kinds(), this.store.providers())))]));
  protected readonly written: Signal<string | null> = computed(() => {
    const live = this.live();
    return Object.isNull(live) || !ChatDetails.liveStep() || !Object.isNull(this.stateOf(live)) ? null
      : this.formatter.writtenLineOf(live, this.store.folderOf(live.chatId));
  });
  protected readonly hasRunningWork: Signal<boolean> = computed(() => this.headers.runningWorkOf(this.replies()).length > 0);
  protected readonly words: Signal<string | null> = computed(() => {
    const live = this.live();
    return Object.isNull(live) || this.isListed() && !this.stopping() ? null
      : this.stopping() ? Resources.stoppingLabel : this.stateOf(live) ?? this.written() ?? this.stepOf(live);
  });

  protected stop(): void {
    for (const reply of this.stoppable())
      void this.store.cancel(reply.id);
  }

  private stateOf(live: Message): string | null {
    const retry = this.store.retryingReplies().get(live.id);
    if (this.store.isCancelling(live.id))
      return Resources.stoppingLabel;
    if (!Object.isUndefined(retry))
      return Resources.formatRetrying(retry.attempt, retry.maximum, retry.reason);
    if (this.store.savingCheckpointReplies().has(live.id))
      return Resources.savingCheckpointLabel;
    if (this.store.compactingReplies().has(live.id))
      return Resources.compactingLabel;
    if (this.formatter.isWaitingForTurn(live))
      return Resources.waitingForTurnLabel;
    return live.status === MessageStatus.AwaitingApproval ? Resources.workStepEndings[ToolCallStatus.AwaitingPermission] : null;
  }

  private stepOf(live: Message): string {
    const step = this.formatter.runningStepTitleOf(live, this.store.folderOf(live.chatId), this.formatter.rosterOf(live, this.store.teammates()));
    return Object.isNull(step) ? Resources.thinkingLabel : Resources.formatOngoing(step);
  }
}
