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
import { IconButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { CopiedPart } from "../../models/copied-part";
import { LiveState } from "../../models/live-state";
import { MessageHeaders } from "../../models/message-headers";
import type { WaitingEntry } from "../../models/waiting-entry";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatStoreService } from "../../services/chat-store.service";
import { FormatterService } from "../../services/formatter.service";
import { GroupActivityService } from "../../services/group-activity.service";
import { RunningWorkComponent } from "../running-work/running-work.component";
import { TextClickDirective } from "../text-click.directive";
import { WaitingCountComponent } from "../waiting-count/waiting-count.component";

@Component({
  selector: "nol-teamrun-line-work",
  imports: [IconButtonComponent, RunningWorkComponent, TextClickDirective, TooltipDirective, WaitingCountComponent],
  templateUrl: "./line-work.component.html",
  styleUrls: ["../running-dot.css", "./line-work.component.css"]
})
export class LineWorkComponent implements ICopiedLine {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly headers: MessageHeaders = new MessageHeaders(this.store, this.formatter, inject(BackgroundTaskStoreService));
  private readonly state: LiveState = new LiveState(this.store, this.formatter);
  private readonly groupActivity: GroupActivityService | null = inject(GroupActivityService, { optional: true });

  public readonly replies: InputSignal<readonly Message[]> = input.required<readonly Message[]>();
  public readonly counted: InputSignal<readonly Message[]> = input.required<readonly Message[]>();

  public readonly waiting: InputSignal<readonly WaitingEntry[]> = input<readonly WaitingEntry[]>([]);
  public readonly isWaitingOpen: InputSignal<boolean> = input(false);
  public readonly isListed: InputSignal<boolean> = input(false);
  public readonly line: InputSignal<HTMLElement | null> = input<HTMLElement | null>(null);
  public readonly waitingToggled: OutputEmitterRef<void> = output();

  protected readonly resources: typeof Resources = Resources;
  protected readonly live: Signal<Message | null> = computed(() => this.state.liveIn(this.replies()));
  protected readonly isAsking: Signal<boolean> = computed(() => this.live()?.status === MessageStatus.AwaitingApproval);
  protected readonly isOnStep: Signal<boolean> = computed(() => !this.isAsking() && this.replies().some(t => this.groupActivity?.hasStepDot(t.id) === true));
  private readonly stoppable: Signal<readonly Message[]> = computed(() => this.formatter.stoppableOf(this.replies()));
  protected readonly canStop: Signal<boolean> = computed(() => this.stoppable().length > 0);
  protected readonly stopping: Signal<boolean> = computed(() => this.canStop() && this.stoppable().every(t => this.store.isCancelling(t.id)));
  protected readonly stopLabel: Signal<string> = computed(() => Resources.formatStopReplies(this.stoppable().length));
  protected readonly stopNames: Signal<string | null> = computed(() => this.stoppable().length < 2 ? null
    : Resources.formatNames([...new Set(this.stoppable().map(t => this.formatter.authorLabel(t, this.store.kinds(), this.store.providers())))]));
  protected readonly written: Signal<string | null> = computed(() => {
    const live = this.live();
    return Object.isNull(live) || !ChatDetails.liveStep() ? null : this.state.writtenOf(live);
  });
  protected readonly hasRunningWork: Signal<boolean> = computed(() => this.headers.runningWorkOf(this.counted()).length > 0);
  protected readonly words: Signal<string | null> = computed(() => {
    const live = this.live();
    return Object.isNull(live) || this.isListed() && !this.stopping() ? null
      : this.stopping() ? Resources.stoppingLabel : this.state.of(live) ?? this.written() ?? this.stepOf(live);
  });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => {
    const words = this.words();
    return Object.isNull(words) ? [] : [CopiedPart.words(words)];
  });

  protected stop(): void {
    for (const reply of this.stoppable())
      void this.store.cancel(reply.id);
  }

  private stepOf(live: Message): string {
    const step = this.formatter.runningStepTitleOf(live, this.store.folderOf(live.chatId), this.formatter.rosterOf(live, this.store.teammates()));
    return Object.isNull(step) ? Resources.thinkingLabel : Resources.formatOngoing(step);
  }
}
