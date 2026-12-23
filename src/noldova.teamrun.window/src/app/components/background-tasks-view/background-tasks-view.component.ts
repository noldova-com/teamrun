/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { afterNextRender, afterRenderEffect, Component, computed, effect, ElementRef, inject, Injector, type Signal, signal, untracked,
  viewChild, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { type BackgroundTask, BackgroundTaskStatus } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, IconButtonComponent, OverlaySide, ScrollEndFollower, ToolCall, ToolCallComponent, ToolCallInput, ToolCallKind,
  ToolCallOutputState, ToolCallStatus, ToolCallViews, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { AskedTasks } from "../../models/asked-tasks";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";

@Component({
  selector: "nol-teamrun-background-tasks-view",
  imports: [ButtonComponent, IconButtonComponent, NgTemplateOutlet, ToolCallComponent, TooltipDirective],
  providers: [ChatStoreService.provider, BackgroundTaskStoreService.provider],
  host: { "(scroll)": "see()" },
  templateUrl: "./background-tasks-view.component.html",
  styleUrl: "./background-tasks-view.component.css"
})
export class BackgroundTasksViewComponent {
  private static count: number = 0;
  private static readonly statuses: Readonly<Record<BackgroundTaskStatus, ToolCallStatus>> = {
    [BackgroundTaskStatus.Running]: ToolCallStatus.Running,
    [BackgroundTaskStatus.Completed]: ToolCallStatus.Succeeded,
    [BackgroundTaskStatus.Failed]: ToolCallStatus.Failed,
    [BackgroundTaskStatus.Stopped]: ToolCallStatus.Cancelled,
    [BackgroundTaskStatus.Ended]: ToolCallStatus.Cancelled
  };

  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly injector: Injector = inject(Injector);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly finishedToggle: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild("finishedToggle", { read: ElementRef });
  private readonly clearButton: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild("clearButton", { read: ElementRef });
  private readonly finishedList: Signal<ElementRef<HTMLElement> | undefined> = viewChild("finishedList", { read: ElementRef });
  private readonly views: WritableSignal<ReadonlyMap<string, ToolCallViews>> = signal(new Map());
  private readonly folds: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  private opensFailed: boolean = ChatDetails.openFailedSteps();
  private readonly isAllShown: WritableSignal<boolean> = signal(false);
  private follower: ScrollEndFollower = new ScrollEndFollower(Resources.listFollowDistance);
  private seenRunning: Set<string> | null = null;
  private readonly clock: ClockService = inject(ClockService);
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown);

  protected readonly resources: typeof Resources = Resources;
  protected readonly marked: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly above: OverlaySide = OverlaySide.above;
  protected readonly id: string = `${Resources.backgroundTasksIdPrefix}${BackgroundTasksViewComponent.count++}`;
  protected readonly isFinishedOpen: WritableSignal<boolean> = signal(true);
  protected readonly conversationId: Signal<string | null> = this.store.shownConversationId;
  private readonly all: Signal<readonly BackgroundTask[]> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? [] : this.tasks.commandsOf(conversationId);
  });
  protected readonly running: Signal<readonly BackgroundTask[]> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? [] : this.tasks.runningOf(conversationId);
  });
  protected readonly finished: Signal<readonly BackgroundTask[]> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? [] : this.tasks.finishedOf(conversationId);
  });
  protected readonly shownFinished: Signal<readonly BackgroundTask[]> =
    computed(() => this.isAllShown() ? this.finished() : this.finished().slice(-Resources.finishedTasksShown));
  protected readonly calls: Signal<ReadonlyMap<string, ToolCall>> = computed(() => {
    const stopping = this.tasks.stopping();
    return new Map(this.all().map(t => [t.id, BackgroundTasksViewComponent.callOf(t, !stopping.has(t.id), this.outputStateOf(t))]));
  });
  protected readonly loadError: Signal<string | null> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? null : this.tasks.loadErrorOf(conversationId);
  });
  protected readonly hasTasks: Signal<boolean> = computed(() => this.all().length > 0);
  protected readonly isEmpty: Signal<boolean> = computed(() => !this.hasTasks() && Object.isNull(this.loadError()));
  protected readonly emptyText: Signal<string> = computed(() => Object.isNull(this.conversationId()) ? Resources.noChatOpenText : Resources.noBackgroundTasksText);

  public constructor() {
    effect(() => {
      const conversationId = this.conversationId();
      this.store.resyncs();
      untracked(() => this.isAllShown.set(false));
      if (!Object.isNull(conversationId))
        untracked(() => this.tasks.watch(conversationId));
    });
    effect(() => {
      this.conversationId();
      this.follower = new ScrollEndFollower(Resources.listFollowDistance);
      this.seenRunning = null;
    });
    effect(() => {
      const opens = ChatDetails.openFailedSteps();
      if (opens && !this.opensFailed)
        untracked(() => this.readOpenedOutputs());
      this.opensFailed = opens;
    });
    afterRenderEffect(() => {
      const isOpen = this.isFinishedOpen();
      if (this.running().length + (isOpen ? this.shownFinished().length : 0) > 0 && this.host.isConnected)
        this.follower.follow(this.host);
    });
    afterRenderEffect(() => this.showStarted(this.conversationId(), this.running()));
    effect(onCleanup => {
      if (this.marked().size > 0)
        onCleanup(this.clock.after(Resources.taskMarkMilliseconds, () => this.marked.set(new Set())));
    });
    afterRenderEffect(() => {
      const asked = this.tasks.asked();
      if (!Object.isNull(asked) && asked.conversationId === this.conversationId() && this.isShown())
        this.showAsked(asked);
    });
  }

  protected see(): void {
    this.follower.see(this.host);
  }

  protected commandOf(task: BackgroundTask): string {
    return BackgroundTasksViewComponent.commandTextOf(task);
  }

  protected viewsOf(task: BackgroundTask, call: ToolCall): ToolCallViews {
    const views = this.views().get(task.id) ?? ToolCallViews.empty;
    const folded = this.folds().get(task.id);
    return !Object.isUndefined(folded) ? views.withExpanded(call, !folded)
      : task.status === BackgroundTaskStatus.Failed ? views.withExpanded(call, ChatDetails.openFailedSteps()) : views;
  }

  protected remember(task: BackgroundTask, call: ToolCall, views: ToolCallViews): void {
    if (this.viewsOf(task, call).isExpanded(call) !== views.isExpanded(call))
      this.folds.update(t => new Map([...t, [task.id, !views.isExpanded(call)]]));
    this.views.update(t => new Map([...t, [task.id, views]]));
  }

  protected finishedCountOf(conversationId: string): number {
    return this.finished().length + this.tasks.unlistedOf(conversationId);
  }

  protected toggleFinished(): void {
    this.isFinishedOpen.update(t => !t);
  }

  protected async showMore(conversationId: string): Promise<void> {
    const shown = this.shownFinished().length;
    this.isAllShown.set(true);
    if (shown === this.finished().length)
      await this.tasks.loadMore(conversationId);
    afterNextRender(() => {
      const rows = [...this.finishedList()?.nativeElement.querySelectorAll<HTMLElement>(`[${Resources.taskIdAttribute}]`) ?? []];
      rows.at(-shown - 1)?.querySelector<HTMLElement>(Resources.taskToggleSelector)?.focus();
    }, { injector: this.injector });
  }

  protected async stop(task: BackgroundTask): Promise<void> {
    const owner = this.host.ownerDocument;
    const hadFocus = this.rowOf(task.id)?.contains(owner.activeElement) === true;
    const keepFocus = (): void => {
      if (hadFocus)
        afterNextRender(() => {
          if (Object.isNull(owner.activeElement) || owner.activeElement === owner.body)
            (this.rowOf(task.id)?.querySelector<HTMLElement>(Resources.taskToggleSelector) ?? this.finishedToggle()?.nativeElement)?.focus();
        }, { injector: this.injector });
    };
    const stopped = this.tasks.stop(task);
    keepFocus();
    await stopped;
    keepFocus();
  }

  protected async clear(conversationId: string): Promise<void> {
    const button = this.clearButton()?.nativeElement;
    const hadFocus = !Object.isUndefined(button) && button.ownerDocument.activeElement === button;
    await this.tasks.clearFinished(conversationId);
    if (hadFocus)
      afterNextRender(() => {
        const owner = button.ownerDocument;
        if (button.disabled && [button, owner.body].includes(owner.activeElement as HTMLElement))
          this.finishedToggle()!.nativeElement.focus();
      }, { injector: this.injector });
  }

  protected retry(conversationId: string): void {
    this.tasks.retry(conversationId);
  }

  private showStarted(conversationId: string | null, running: readonly BackgroundTask[]): void {
    const moved = Object.isNull(conversationId) ? null : this.tasks.takeMoved(conversationId);
    const seen = this.seenRunning;
    if (Object.isNull(seen)) {
      this.seenRunning = new Set(running.map(t => t.id));
      return;
    }
    const started = running.filter(t => !seen.has(t.id));
    for (const task of started)
      seen.add(task.id);
    const selectors = started.filter(t => t.id === moved).map(t => `[${Resources.taskIdAttribute}="${t.id}"]`);
    for (const row of selectors.flatMap(t => [...this.host.querySelectorAll<HTMLElement>(t)]))
      row.scrollIntoView({ block: Resources.taskScrollBlock });
  }

  private showAsked(asked: AskedTasks): void {
    if (this.finished().some(t => t.id === asked.newestId) && !(this.isFinishedOpen() && this.shownFinished().some(t => t.id === asked.newestId))) {
      this.isFinishedOpen.set(true);
      this.isAllShown.set(true);
      return;
    }
    this.tasks.settleAsked();
    this.restartMarks(asked.taskIds);
    this.marked.set(new Set(asked.taskIds));
    const row = this.rowOf(asked.newestId);
    if (Object.isNull(row))
      return;
    this.follower.follow(this.host);
    row.scrollIntoView({ block: Resources.taskScrollBlock });
    this.see();
    row.querySelector<HTMLElement>(Resources.taskToggleSelector)?.focus({ preventScroll: true });
  }

  private restartMarks(taskIds: readonly string[]): void {
    for (const animation of taskIds.flatMap(t => this.rowOf(t)?.getAnimations() ?? []))
      animation.currentTime = 0;
  }

  private readOpenedOutputs(): void {
    const loading = this.tasks.outputLoading();
    const failed = this.tasks.outputFailed();
    for (const task of this.shownFinished().filter(t => this.isFinishedOpen() && t.status === BackgroundTaskStatus.Failed && Object.isNull(t.output)
      && Object.isUndefined(this.folds().get(t.id)) && !loading.has(t.id) && !failed.has(t.id)))
      void this.tasks.readOutput(task);
  }

  private outputStateOf(task: BackgroundTask): ToolCallOutputState {
    if (task.output === String.empty)
      return ToolCallOutputState.None;
    if (this.tasks.outputLoading().has(task.id))
      return ToolCallOutputState.Loading;
    return this.tasks.outputFailed().has(task.id) ? ToolCallOutputState.Failed : ToolCallOutputState.Idle;
  }

  private rowOf(taskId: string): HTMLElement | null {
    return this.host.querySelector<HTMLElement>(`[${Resources.taskIdAttribute}="${taskId}"]`);
  }

  private static commandTextOf(task: BackgroundTask): string {
    return task.commandCut ? `${task.command}${Resources.ellipsis}` : task.command;
  }

  private static callOf(task: BackgroundTask, canStop: boolean, outputState: ToolCallOutputState): ToolCall {
    const exitCode = task.exitCode;
    const error = Object.isNull(exitCode) || exitCode === 0 ? task.endReason : Resources.formatExitCode(exitCode);
    const command = BackgroundTasksViewComponent.commandTextOf(task);
    return new ToolCall(task.id, task.description ?? command, ToolCallKind.RunCommand, BackgroundTasksViewComponent.statuses[task.status], {
      ...(Object.isNull(task.description) ? {} : { input: ToolCallInput.fromCode(command, Resources.taskCommandLanguage) }),
      startedAt: new Date(task.startedAt),
      ...(Object.isNull(task.endedAt) || task.endedAt === task.startedAt ? {} : { endedAt: new Date(task.endedAt) }),
      ...(Object.isNull(task.output) || task.output.length === 0 ? { outputState } : { output: task.output }),
      ...(Object.isNull(error) ? {} : { error }),
      canCancel: task.isRunning && canStop
    });
  }
}
