/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, type Signal, signal, untracked,
  viewChild, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { type BackgroundTask, BackgroundTaskStatus, type ChatReminder } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, DialogService, IconButtonComponent, OverlaySide, ToolCall, ToolCallComponent, ToolCallInput, ToolCallKind,
  ToolCallOutputState, ToolCallStatus, ToolCallViews, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { TaskGroup } from "../../enums/task-group";
import type { AskedTasks } from "../../models/asked-tasks";
import { ConfirmRequest } from "../../models/confirm-request";
import { FocusedTask } from "../../models/focused-task";
import { ListPlace } from "../../models/list-place";
import { BackgroundTaskStoreService } from "../../services/background-task-store.service";
import { ChatDetails } from "../../services/chat-details";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { FormatterService } from "../../services/formatter.service";
import { ReminderStoreService } from "../../services/reminder-store.service";
import { TaskGroupFoldsService } from "../../services/task-group-folds.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";
import { ReminderRowComponent } from "../reminder-row/reminder-row.component";
import { TaskGroupHeaderComponent } from "../task-group-header/task-group-header.component";

@Component({
  selector: "nol-teamrun-background-tasks-view",
  imports: [ButtonComponent, IconButtonComponent, NgTemplateOutlet, ReminderRowComponent, TaskGroupHeaderComponent, ToolCallComponent, TooltipDirective],
  providers: [ChatStoreService.provider, BackgroundTaskStoreService.provider, ReminderStoreService.provider],
  host: { "(scroll)": "place.see()", "(pointerover)": "place.point($event.target)", "(pointerenter)": "isPointed.set(true)", "(pointerleave)": "leave()" },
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
  private readonly deleteButton: Signal<ElementRef<HTMLButtonElement> | undefined> = viewChild("deleteButton", { read: ElementRef });
  private readonly content: Signal<ElementRef<HTMLElement>> = viewChild.required("content", { read: ElementRef });
  private readonly views: WritableSignal<ReadonlyMap<string, ToolCallViews>> = signal(new Map());
  private readonly rowFolds: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  private opensFailed: boolean = ChatDetails.openFailedSteps();
  private readonly shownCount: WritableSignal<number> = signal(Resources.finishedTasksShown);
  private readonly held: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly heldReminders: WritableSignal<readonly ChatReminder[]> = signal([]);
  private listed: readonly ChatReminder[] = [];
  private ran: ReadonlySet<string> = new Set();
  private focused: FocusedTask | null = null;
  private drawn: ReadonlySet<string> = new Set();
  private visit: number = 0;
  private seenRunning: Set<string> | null = null;
  private readonly stopped: Set<string> = new Set();
  private readonly clock: ClockService = inject(ClockService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly isShown: Signal<boolean> = inject(WindowPartTokens.shown);

  protected readonly resources: typeof Resources = Resources;
  protected readonly marked: WritableSignal<ReadonlySet<string>> = signal(new Set());
  protected readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  protected readonly reminderStore: ReminderStoreService = inject(ReminderStoreService);
  protected readonly now: WritableSignal<number> = signal(this.clock.now());
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly above: OverlaySide = OverlaySide.above;
  protected readonly place: ListPlace = new ListPlace(this.host, Resources.taskPartSelector, Resources.taskRoomProperty);
  protected readonly isPointed: WritableSignal<boolean> = signal(false);
  protected readonly id: string = `${Resources.backgroundTasksIdPrefix}${BackgroundTasksViewComponent.count++}`;
  protected readonly folds: TaskGroupFoldsService = inject(TaskGroupFoldsService);
  protected readonly runningGroup: TaskGroup = TaskGroup.Running;
  protected readonly remindersGroup: TaskGroup = TaskGroup.Reminders;
  protected readonly isFinishedOpen: WritableSignal<boolean> = signal(false);
  protected readonly conversationId: Signal<string | null> = this.store.shownConversationId;
  private readonly all: Signal<readonly BackgroundTask[]> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? [] : this.tasks.commandsOf(conversationId);
  });
  protected readonly running: Signal<readonly BackgroundTask[]> = computed(() => {
    const held = this.held();
    return this.all().filter(t => t.isRunning || held.has(t.id)).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  });
  protected readonly shownRunning: Signal<readonly BackgroundTask[]> = computed(() => this.folds.isOpen(TaskGroup.Running) ? this.running() : []);
  protected readonly runningCount: Signal<number> = computed(() => this.all().filter(t => t.isRunning).length);
  protected readonly finishedCount: Signal<number> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? 0 : this.tasks.finishedOf(conversationId).length + this.tasks.unlistedOf(conversationId);
  });
  protected readonly reminders: Signal<readonly ChatReminder[]> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? [] : this.reminderStore.remindersOf(conversationId)
      .filter(t => Object.isNull(t.teammateId) || !Object.isNull(this.store.teammate(t.teammateId)));
  });
  protected readonly shownReminders: Signal<readonly ChatReminder[]> = computed(() => this.heldReminders().length > 0 ? this.heldReminders() : this.reminders());
  protected readonly waiting: Signal<ReadonlySet<string>> = computed(() => new Set(this.reminders().map(t => t.id)));
  protected readonly showsFinished: Signal<boolean> = computed(() => ChatDetails.showFinishedTasks() && this.finishedCount() > 0);
  protected readonly finished: Signal<readonly BackgroundTask[]> = computed(() => {
    const conversationId = this.conversationId();
    const held = this.held();
    return Object.isNull(conversationId) ? [] : this.tasks.finishedOf(conversationId).filter(t => !held.has(t.id)).reverse();
  });
  protected readonly hasFailed: Signal<boolean> = computed(() => this.finished().some(t => t.status === BackgroundTaskStatus.Failed));
  protected readonly shownFinished: Signal<readonly BackgroundTask[]> = computed(() => this.finished().slice(0, this.shownCount()));
  protected readonly hasMore: Signal<boolean> = computed(() => {
    const conversationId = this.conversationId();
    return !Object.isNull(conversationId) && this.shownFinished().length < this.finished().length + this.tasks.unlistedOf(conversationId);
  });
  protected readonly calls: Signal<ReadonlyMap<string, ToolCall>> = computed(() => {
    const stopping = this.tasks.stopping();
    return new Map(this.all().map(t => [t.id, BackgroundTasksViewComponent.callOf(t, !stopping.has(t.id), this.outputStateOf(t))]));
  });
  protected readonly loadError: Signal<string | null> = computed(() => {
    const conversationId = this.conversationId();
    return Object.isNull(conversationId) ? null : this.tasks.loadErrorOf(conversationId) ?? this.reminderStore.loadErrorOf(conversationId);
  });
  protected readonly isEmpty: Signal<boolean> = computed(() => this.running().length === 0 && this.shownReminders().length === 0
    && !this.showsFinished() && Object.isNull(this.loadError()));
  protected readonly emptyText: Signal<string> = computed(() => Object.isNull(this.conversationId()) ? Resources.noChatOpenText
    : this.finishedCount() > 0 ? Resources.noRunningTasksText : Resources.noBackgroundTasksText);

  public constructor() {
    const destroyed = inject(DestroyRef);
    effect(() => {
      const conversationId = this.conversationId();
      this.store.resyncs();
      untracked(() => this.shownCount.set(Resources.finishedTasksShown));
      if (!Object.isNull(conversationId))
        untracked(() => {
          this.tasks.watch(conversationId);
          this.reminderStore.watch(conversationId);
        });
    });
    effect(onCleanup => {
      if (this.reminders().length === 0)
        return;
      untracked(() => this.now.set(this.clock.now()));
      onCleanup(this.clock.every(Resources.reminderRefreshMilliseconds, () => this.now.set(this.clock.now())));
    });
    effect(() => {
      this.conversationId();
      this.visit += 1;
      this.seenRunning = null;
      this.focused = null;
      this.ran = new Set();
      this.held.set(new Set());
      this.heldReminders.set([]);
      this.listed = [];
      this.place.reset();
    });
    effect(() => {
      const opens = ChatDetails.openFailedSteps();
      if (opens && !this.opensFailed)
        untracked(() => this.readOpenedOutputs());
      this.opensFailed = opens;
    });
    effect(() => {
      const tasks = this.all();
      untracked(() => this.holdEnded(tasks));
    });
    effect(() => {
      const reminders = this.reminders();
      const isOpen = this.folds.isOpen(TaskGroup.Reminders);
      untracked(() => this.holdReminders(reminders, isOpen));
    });
    effect(() => {
      if (!this.folds.isOpen(TaskGroup.Running))
        this.held.set(new Set());
    });
    effect(() => {
      const finished = this.finished();
      const running = this.shownRunning();
      const count = this.shownCount();
      untracked(() => this.keepRead(running, finished, count));
    });
    effect(() => {
      this.readsRows();
      this.focused = this.focusedTask();
    });
    afterRenderEffect(() => {
      this.readsRows();
      this.place.hold();
      this.restoreFocus();
    });
    afterNextRender(() => {
      const observer = new ResizeObserver(() => this.place.hold());
      observer.observe(this.content().nativeElement);
      destroyed.onDestroy(() => observer.disconnect());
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

  protected leave(): void {
    this.isPointed.set(false);
    this.held.set(new Set());
    this.heldReminders.set([]);
    this.place.leave();
  }

  protected viewsOf(task: BackgroundTask, call: ToolCall): ToolCallViews {
    const views = this.views().get(task.id) ?? ToolCallViews.empty;
    const folded = this.rowFolds().get(task.id);
    return !Object.isUndefined(folded) ? views.withExpanded(call, !folded)
      : task.status === BackgroundTaskStatus.Failed ? views.withExpanded(call, ChatDetails.openFailedSteps()) : views;
  }

  protected remember(task: BackgroundTask, call: ToolCall, views: ToolCallViews): void {
    this.place.keep(this.rowOf(task.id));
    this.rowFolds.update(t => new Map([...t, [task.id, !views.isExpanded(call)]]));
    this.views.update(t => new Map([...t, [task.id, views]]));
  }

  protected reminderNameOf(reminder: ChatReminder): string {
    return this.store.teammate(reminder.teammateId)?.name ?? this.formatter.providerName(reminder.kind, this.store.kinds());
  }

  protected keepReminder(reminder: ChatReminder): void {
    this.place.keep(this.rowOf(reminder.id));
  }

  protected toggleGroup(group: TaskGroup, heading: HTMLElement): void {
    this.place.keep(heading);
    this.folds.toggle(group);
  }

  protected toggleFinished(heading: HTMLElement): void {
    this.place.keep(heading);
    this.isFinishedOpen.update(t => !t);
  }

  protected async showMore(conversationId: string): Promise<void> {
    const shown = this.shownFinished();
    const last = shown.map(t => t.id).at(-1);
    const visit = this.visit;
    const focused = this.host.ownerDocument.activeElement;
    const readsAgain = this.tasks.isReadFailed(conversationId);
    const isShort = (): boolean => this.finished().length - this.finished().findIndex(t => t.id === last) <= Resources.finishedTasksShown;
    if (this.tasks.isPageFailed(conversationId) || isShort())
      await this.tasks.loadMore(conversationId);
    if (readsAgain && visit === this.visit && Object.isNull(this.loadError()) && isShort())
      await this.tasks.loadMore(conversationId);
    const finished = this.finished();
    const at = finished.findIndex(t => t.id === last) + 1;
    const first = finished[at];
    if (visit !== this.visit || at === 0 || Object.isUndefined(first))
      return;
    const movesFocus = this.isFocusLost() || this.host.ownerDocument.activeElement === focused;
    this.shownCount.set(at + Resources.finishedTasksShown);
    if (movesFocus)
      afterNextRender(() => this.toggleOf(first.id)?.focus(), { injector: this.injector });
  }

  protected async stop(task: BackgroundTask): Promise<void> {
    this.stopped.add(task.id);
    await this.tasks.stop(task);
    if (this.tasks.stopErrors().has(task.id))
      this.stopped.delete(task.id);
  }

  protected confirmDelete(conversationId: string): void {
    const count = this.finishedCount();
    const endedAt = this.tasks.finishedOf(conversationId).at(-1)!.endedAt!;
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel", this.deleteButton()!.nativeElement);
    dialog.componentRef?.setInput("request",
      new ConfirmRequest(Resources.formatDeleteFinishedTitle(count), Resources.formatDeleteFinishedText(count), Resources.deleteLabel, null, true));
    dialog.componentInstance?.answered.subscribe(answer => {
      dialog.close();
      if (answer)
        void this.deleteFinished(conversationId, endedAt);
    });
  }

  protected retry(conversationId: string): void {
    this.reminderStore.retry(conversationId);
    if (Object.isNull(this.tasks.loadErrorOf(conversationId)))
      return;
    if (this.tasks.isPageFailed(conversationId))
      void this.showMore(conversationId);
    else
      this.tasks.retry(conversationId);
  }

  private async deleteFinished(conversationId: string, endedAt: string): Promise<void> {
    await this.tasks.clearFinished(conversationId, endedAt);
    afterNextRender(() => {
      if (this.isFocusLost())
        (this.deleteButton()?.nativeElement ?? this.host.querySelector<HTMLElement>(Resources.taskFocusSelector))?.focus();
    }, { injector: this.injector });
  }

  private readsRows(): void {
    this.running();
    this.shownRunning();
    this.shownReminders();
    this.folds.isOpen(TaskGroup.Reminders);
    this.shownFinished();
    this.calls();
    this.showsFinished();
    this.isFinishedOpen();
    this.hasMore();
    this.loadError();
    this.isEmpty();
  }

  private keepRead(running: readonly BackgroundTask[], finished: readonly BackgroundTask[], count: number): void {
    const focusedId = this.focusedTask()?.taskId;
    const kept = this.isFinishedOpen() ? finished.findLastIndex(t => this.drawn.has(t.id) && (t.id === focusedId || this.isOpen(t))) + 1 : 0;
    if (kept > count)
      this.shownCount.set(kept);
    this.drawn = new Set([...running, ...finished.slice(0, Math.max(kept, count))].map(t => t.id));
  }

  private isOpen(task: BackgroundTask): boolean {
    const call = this.calls().get(task.id)!;
    return this.viewsOf(task, call).isExpanded(call);
  }

  private holdEnded(tasks: readonly BackgroundTask[]): void {
    const ended = this.isPointed() && this.folds.isOpen(TaskGroup.Running) ? tasks.filter(t => !t.isRunning && this.ran.has(t.id) && !this.stopped.has(t.id)).map(t => t.id) : [];
    if (ended.length > 0)
      this.held.update(t => new Set([...t, ...ended]));
    this.ran = new Set(tasks.filter(t => t.isRunning).map(t => t.id));
  }

  private holdReminders(reminders: readonly ChatReminder[], isOpen: boolean): void {
    const shown = this.heldReminders().length > 0 ? this.heldReminders() : this.listed;
    this.heldReminders.set(this.isPointed() && isOpen && shown.length > 0
      ? [...shown.map(t => reminders.find(u => u.id === t.id) ?? t), ...reminders.filter(t => !shown.some(u => u.id === t.id))] : []);
    this.listed = reminders;
  }

  private focusedTask(): FocusedTask | null {
    const active = this.host.ownerDocument.activeElement;
    const rows = [...this.host.querySelectorAll<HTMLElement>(`[${Resources.taskIdAttribute}]`)];
    const at = rows.findIndex(t => t.contains(active));
    const ids = rows.map(t => String(t.getAttribute(Resources.taskIdAttribute)));
    if (at < 0)
      return this.host !== active && this.host.contains(active) ? new FocusedTask(String.empty, []) : null;
    return new FocusedTask(ids[at]!, [...ids.slice(at + 1), ...ids.slice(0, at).reverse()]);
  }

  private restoreFocus(): void {
    const focused = this.focused;
    this.focused = null;
    if (Object.isNull(focused) || !this.isFocusLost())
      return;
    const isFolded = this.showsFinished() && (focused.taskId === String.empty || this.finished().some(t => t.id === focused.taskId));
    const target = this.toggleOf(focused.taskId) ?? (isFolded ? this.host.querySelector<HTMLElement>(Resources.finishedToggleSelector) : null)
      ?? focused.others.map(t => this.toggleOf(t)).find(t => !Object.isNull(t)) ?? this.host.querySelector<HTMLElement>(Resources.taskFocusSelector);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: Resources.taskScrollBlock });
    this.place.see();
  }

  private isFocusLost(): boolean {
    const owner = this.host.ownerDocument;
    return Object.isNull(owner.activeElement) || owner.activeElement === owner.body;
  }

  private toggleOf(taskId: string): HTMLElement | null {
    return this.rowOf(taskId)?.querySelector<HTMLElement>(Resources.taskToggleSelector) ?? null;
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
    if (started.some(t => t.id === moved))
      this.place.see();
  }

  private showAsked(asked: AskedTasks): void {
    if (this.running().some(t => t.id === asked.newestId) && !this.folds.isOpen(TaskGroup.Running)) {
      this.folds.toggle(TaskGroup.Running);
      return;
    }
    const at = this.showsFinished() ? this.finished().findIndex(t => t.id === asked.newestId) : -1;
    if (at >= 0 && !(this.isFinishedOpen() && at < this.shownCount())) {
      this.isFinishedOpen.set(true);
      this.shownCount.update(t => Math.max(t, Math.ceil((at + 1) / Resources.finishedTasksShown) * Resources.finishedTasksShown));
      return;
    }
    this.tasks.settleAsked();
    this.restartMarks(asked.taskIds);
    this.marked.set(new Set(asked.taskIds));
    const row = this.rowOf(asked.newestId);
    if (Object.isNull(row))
      return;
    row.scrollIntoView({ block: Resources.taskScrollBlock });
    this.place.see();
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
      && Object.isUndefined(this.rowFolds().get(t.id)) && !loading.has(t.id) && !failed.has(t.id)))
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
    return new ToolCall(task.id, task.description ?? Resources.formatTaskTitle(command), ToolCallKind.RunCommand, BackgroundTasksViewComponent.statuses[task.status], {
      input: ToolCallInput.fromCode(command, Resources.taskCommandLanguage),
      startedAt: new Date(task.startedAt),
      ...(Object.isNull(task.endedAt) || task.endedAt === task.startedAt ? {} : { endedAt: new Date(task.endedAt) }),
      ...(Object.isNull(task.output) || task.output.length === 0 ? { outputState } : { output: task.output }),
      ...(Object.isNull(error) ? {} : { error }),
      canCancel: task.isRunning && canStop
    });
  }
}
