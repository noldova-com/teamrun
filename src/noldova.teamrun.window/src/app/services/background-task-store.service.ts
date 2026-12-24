/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, inject, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  BackgroundTask,
  BackgroundTaskClearParams,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  BackgroundTaskOutputPayload,
  BackgroundTaskPage,
  BackgroundTasksClearedPayload,
  ChatIdParams,
  EventName,
  MethodName
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { AskedTasks } from "../models/asked-tasks";
import { ChatDetails } from "./chat-details";
import { EngineResync } from "./engine-resync";

export class BackgroundTaskStoreService {
  public static readonly provider: FactoryProvider =
    { provide: BackgroundTaskStoreService, useFactory: (): BackgroundTaskStoreService => BackgroundTaskStoreService.of(inject(WindowPartTokens.context)) };

  private static readonly stores: WeakMap<IWindowPartContext, BackgroundTaskStoreService> = new WeakMap();
  private static readonly empty: BackgroundTaskPage = new BackgroundTaskPage([], false, 0);

  private readonly context: IWindowPartContext;
  private readonly tasksSignal: WritableSignal<ReadonlyMap<string, readonly BackgroundTask[]>> = signal(new Map());
  private readonly loadErrorsSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly stopErrorsSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly stoppingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly clearErrorsSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly clearingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly outputLoadingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly outputFailedSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly unlistedSignal: WritableSignal<ReadonlyMap<string, number>> = signal(new Map());
  private readonly loadingMoreSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly askedSignal: WritableSignal<AskedTasks | null> = signal(null);
  private readonly refusedClears: Map<string, string> = new Map();
  private readonly nexts: Map<string, string> = new Map();
  private readonly pagesFailed: Set<string> = new Set();
  private readonly outputChanged: Set<string> = new Set();
  private readonly loads: Map<string, number> = new Map();
  private readonly bases: Map<string, ReadonlySet<string>> = new Map();
  private readonly changes: Map<string, ((tasks: readonly BackgroundTask[]) => readonly BackgroundTask[])[]> = new Map();
  private readonly moves: Map<string, number> = new Map();
  private readonly movedTasks: Map<string, string> = new Map();
  private readonly subscriptions: readonly (() => void)[];
  private generation: number = 0;

  public readonly stopErrors: Signal<ReadonlyMap<string, string>> = this.stopErrorsSignal.asReadonly();
  public readonly stopping: Signal<ReadonlySet<string>> = this.stoppingSignal.asReadonly();
  public readonly clearErrors: Signal<ReadonlyMap<string, string>> = this.clearErrorsSignal.asReadonly();
  public readonly clearing: Signal<ReadonlySet<string>> = this.clearingSignal.asReadonly();
  public readonly outputLoading: Signal<ReadonlySet<string>> = this.outputLoadingSignal.asReadonly();
  public readonly outputFailed: Signal<ReadonlySet<string>> = this.outputFailedSignal.asReadonly();
  public readonly loadingMore: Signal<ReadonlySet<string>> = this.loadingMoreSignal.asReadonly();
  public readonly asked: Signal<AskedTasks | null> = this.askedSignal.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.subscriptions = [
      context.onEvent(Resources.formatQualifiedName(EventName.BackgroundTaskUpdated), t => this.arrive(BackgroundTask.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.BackgroundTaskOutput), t => this.append(BackgroundTaskOutputPayload.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.BackgroundTasksCleared), t => this.remove(BackgroundTasksClearedPayload.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.ChatDeleted), t => this.forget(ChatIdParams.fromJson(t).chatId)),
      context.onEvent(Resources.formatQualifiedName(EventName.StateInvalidated), () => this.reload()),
      EngineResync.on(context, () => this.reload())
    ];
  }

  public static of(context: IWindowPartContext): BackgroundTaskStoreService {
    const found = BackgroundTaskStoreService.stores.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = new BackgroundTaskStoreService(context);
    BackgroundTaskStoreService.stores.set(context, store);
    return store;
  }

  public static release(context: IWindowPartContext): void {
    BackgroundTaskStoreService.stores.get(context)?.dispose();
    BackgroundTaskStoreService.stores.delete(context);
  }

  public watch(conversationId: string): void {
    if (!this.loads.has(conversationId))
      void this.load(conversationId);
  }

  public retry(conversationId: string): void {
    void (this.pagesFailed.has(conversationId) ? this.loadMore(conversationId) : this.load(conversationId));
  }

  public isPageFailed(conversationId: string): boolean {
    return this.pagesFailed.has(conversationId);
  }

  public isReadFailed(conversationId: string): boolean {
    return this.bases.has(conversationId) && this.loadErrorsSignal().has(conversationId);
  }

  public tasksOf(conversationId: string): readonly BackgroundTask[] {
    return this.tasksSignal().get(conversationId) ?? [];
  }

  public loadErrorOf(conversationId: string): string | null {
    return this.loadErrorsSignal().get(conversationId) ?? null;
  }

  public unlistedOf(conversationId: string): number {
    return this.unlistedSignal().get(conversationId) ?? 0;
  }

  public commandsOf(conversationId: string): readonly BackgroundTask[] {
    return this.tasksOf(conversationId).filter(t => Object.isNull(t.subAgentId));
  }

  public replyTasksOf(conversationId: string): readonly BackgroundTask[] {
    return this.commandsOf(conversationId).filter(t => !t.isLeft);
  }

  public runningOf(conversationId: string): readonly BackgroundTask[] {
    return this.replyTasksOf(conversationId).filter(t => t.isRunning).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }

  public finishedOf(conversationId: string): readonly BackgroundTask[] {
    return this.commandsOf(conversationId).filter(t => !Object.isNull(t.endedAt)).sort((a, b) => String(a.endedAt).localeCompare(String(b.endedAt)));
  }

  public subAgentTaskOf(conversationId: string, messageId: string, subAgentId: string | null): BackgroundTask | null {
    return this.tasksOf(conversationId).find(t => !Object.isNull(t.subAgentId) && t.subAgentId === subAgentId && t.isRunning && t.messageId === messageId) ?? null;
  }

  public runningCountOf(conversationId: string, messageId: string): number {
    return this.replyTasksOf(conversationId).filter(t => t.messageId === messageId && t.isRunning).length;
  }

  public askFor(conversationId: string, messageIds: readonly string[], includes: (task: BackgroundTask) => boolean = () => true): void {
    const matches = (task: BackgroundTask): boolean => messageIds.includes(task.messageId) && includes(task);
    const running = this.runningOf(conversationId).filter(matches);
    const shown = running.length > 0 || !ChatDetails.showFinishedTasks() ? running : this.finishedOf(conversationId).filter(t => !t.isLeft && matches(t)).slice(-1);
    const newest = shown.at(-1);
    this.askedSignal.set(Object.isUndefined(newest) ? null : new AskedTasks(conversationId, shown.map(t => t.id), newest.id));
  }

  public settleAsked(): void {
    this.askedSignal.set(null);
  }

  public expectMove(messageId: string): void {
    this.moves.set(messageId, (this.moves.get(messageId) ?? 0) + 1);
  }

  public forgetMove(messageId: string): boolean {
    const count = this.moves.get(messageId);
    if (Object.isUndefined(count))
      return false;
    if (count > 1)
      this.moves.set(messageId, count - 1);
    else
      this.moves.delete(messageId);
    return true;
  }

  public takeMoved(conversationId: string): string | null {
    const taskId = this.movedTasks.get(conversationId) ?? null;
    this.movedTasks.delete(conversationId);
    return taskId;
  }

  public async stop(task: BackgroundTask): Promise<void> {
    this.stoppingSignal.update(t => new Set([...t, task.id]));
    this.stopErrorsSignal.update(t => BackgroundTaskStoreService.without(t, task.id));
    try {
      this.replace(BackgroundTask.fromJson(await this.request(MethodName.BackgroundTaskStop, new BackgroundTaskIdParams(task.id).toJson())));
    }
    catch (error) {
      if (this.lists(task))
        this.stopErrorsSignal.update(t => new Map([...t, [task.id, error instanceof Error ? error.message : String(error)]]));
    }
    finally {
      this.stoppingSignal.update(t => new Set([...t].filter(u => u !== task.id)));
    }
  }

  public async readOutput(task: BackgroundTask): Promise<void> {
    this.outputLoadingSignal.update(t => new Set([...t, task.id]));
    this.outputFailedSignal.update(t => new Set([...t].filter(u => u !== task.id)));
    try {
      let read: BackgroundTask;
      do
        read = BackgroundTask.fromJson(await this.request(MethodName.BackgroundTaskRead, new BackgroundTaskIdParams(task.id).toJson()));
      while (this.outputChanged.delete(task.id));
      this.fill(read);
    }
    catch {
      if (this.lists(task))
        this.outputFailedSignal.update(t => new Set([...t, task.id]));
    }
    finally {
      this.outputChanged.delete(task.id);
      this.outputLoadingSignal.update(t => new Set([...t].filter(u => u !== task.id)));
    }
  }

  public async clearFinished(conversationId: string, endedAt: string): Promise<void> {
    this.clearingSignal.update(t => new Set([...t, conversationId]));
    this.dropRefusedClear(conversationId);
    try {
      this.remove(BackgroundTasksClearedPayload.fromJson(await this.request(MethodName.BackgroundTaskClearFinished,
        new BackgroundTaskClearParams(conversationId, endedAt).toJson())));
    }
    catch (error) {
      if (!this.areGone(conversationId, endedAt)) {
        this.refusedClears.set(conversationId, endedAt);
        this.clearErrorsSignal.update(t => new Map([...t, [conversationId, error instanceof Error ? error.message : String(error)]]));
      }
    }
    finally {
      this.clearingSignal.update(t => new Set([...t].filter(u => u !== conversationId)));
    }
  }

  public async loadMore(conversationId: string): Promise<void> {
    if (this.isReadFailed(conversationId))
      return this.load(conversationId);
    const after = this.nexts.get(conversationId);
    const ticket = this.loads.get(conversationId);
    const isWanted = (): boolean => this.loads.get(conversationId) === ticket && this.nexts.get(conversationId) === after;
    if (Object.isUndefined(after) || this.loadingMoreSignal().has(conversationId))
      return;
    this.loadingMoreSignal.update(t => new Set([...t, conversationId]));
    this.pagesFailed.delete(conversationId);
    this.loadErrorsSignal.update(t => BackgroundTaskStoreService.without(t, conversationId));
    try {
      const page = await this.readPage(conversationId, after);
      if (!isWanted())
        return;
      this.change(conversationId, t => BackgroundTaskStoreService.joined(t, page.tasks));
      this.paged(conversationId, page);
    }
    catch (error) {
      if (isWanted()) {
        this.pagesFailed.add(conversationId);
        this.loadErrorsSignal.update(t => new Map([...t, [conversationId, error instanceof Error ? error.message : String(error)]]));
      }
    }
    finally {
      this.loadingMoreSignal.update(t => new Set([...t].filter(u => u !== conversationId)));
    }
  }

  private async load(conversationId: string): Promise<void> {
    const ticket = ++this.generation;
    this.loads.set(conversationId, ticket);
    if (!this.bases.has(conversationId))
      this.bases.set(conversationId, new Set(this.endedOf(conversationId).map(t => t.id)));
    this.changes.delete(conversationId);
    this.dropFailure(conversationId);
    try {
      let page = await this.readPage(conversationId, null);
      if (this.loads.get(conversationId) !== ticket)
        return;
      const base = this.bases.get(conversationId)!;
      const before = this.tasksOf(conversationId);
      const read = [...page.tasks];
      this.changes.set(conversationId, []);
      while (page.hasLater && base.size > 0 && !page.tasks.some(t => base.has(t.id))) {
        page = await this.readPage(conversationId, page.tasks.at(-1)!.id);
        if (this.loads.get(conversationId) !== ticket)
          return;
        read.push(...page.tasks);
      }
      this.renew(conversationId, before, read, page);
    }
    catch (error) {
      if (this.loads.get(conversationId) !== ticket)
        return;
      this.changes.delete(conversationId);
      this.pagesFailed.delete(conversationId);
      this.loadErrorsSignal.update(t => new Map([...t, [conversationId, error instanceof Error ? error.message : String(error)]]));
    }
  }

  private renew(conversationId: string, before: readonly BackgroundTask[], read: readonly BackgroundTask[], page: BackgroundTaskPage): void {
    const held = new Map(before.filter(t => !Object.isNull(t.output)).map(t => [t.id, t]));
    const listed = read.map(t => {
      const kept = held.get(t.id);
      return !Object.isUndefined(kept) && !kept.isRunning ? kept : t;
    });
    const whole = BackgroundTaskStoreService.joined(listed, BackgroundTaskStoreService.endedIn(before));
    const tasks = this.changes.get(conversationId)!.reduce((t, change) => change(t), whole);
    const gone = new Set(BackgroundTaskStoreService.endedIn(tasks).slice(page.count));
    this.changes.delete(conversationId);
    this.bases.delete(conversationId);
    this.dropFailure(conversationId);
    this.tasksSignal.update(t => new Map([...t, [conversationId, tasks.filter(u => !gone.has(u))]]));
    this.paged(conversationId, page);
    for (const task of this.tasksOf(conversationId).filter(t => Object.isNull(t.output) && held.has(t.id)))
      void this.readOutput(task);
  }

  private async readPage(conversationId: string, after: string | null): Promise<BackgroundTaskPage> {
    const value = await this.request(MethodName.BackgroundTaskList,
      new BackgroundTaskListParams(conversationId, after, Resources.backgroundTaskPageSize).toJson());
    return Object.isNull(value) ? BackgroundTaskStoreService.empty : BackgroundTaskPage.fromJson(value);
  }

  private dropFailure(conversationId: string): void {
    this.pagesFailed.delete(conversationId);
    this.loadErrorsSignal.update(t => BackgroundTaskStoreService.without(t, conversationId));
  }

  private change(conversationId: string, change: (tasks: readonly BackgroundTask[]) => readonly BackgroundTask[]): void {
    this.changes.get(conversationId)?.push(change);
    this.tasksSignal.update(t => new Map([...t, [conversationId, change(this.tasksOf(conversationId))]]));
  }

  private paged(conversationId: string, page: BackgroundTaskPage): void {
    const listed = this.endedOf(conversationId);
    if (page.hasLater && page.count > listed.length)
      this.nexts.set(conversationId, listed.at(-1)!.id);
    else
      this.nexts.delete(conversationId);
    this.unlistedSignal.update(t => new Map([...t, [conversationId, page.count - listed.length]]));
    const refused = this.refusedClears.get(conversationId);
    if (!Object.isUndefined(refused) && this.areGone(conversationId, refused))
      this.dropRefusedClear(conversationId);
  }

  private areGone(conversationId: string, endedAt: string): boolean {
    return this.tasksSignal().has(conversationId) && this.unlistedOf(conversationId) === 0
      && !this.endedOf(conversationId).some(t => String(t.endedAt) <= endedAt);
  }

  private dropRefusedClear(conversationId: string): void {
    this.refusedClears.delete(conversationId);
    this.clearErrorsSignal.update(t => BackgroundTaskStoreService.without(t, conversationId));
  }

  private endedOf(conversationId: string): readonly BackgroundTask[] {
    return BackgroundTaskStoreService.endedIn(this.tasksOf(conversationId));
  }

  private reload(): void {
    for (const conversationId of [...this.loads.keys()])
      void this.load(conversationId);
  }

  private lists(task: BackgroundTask): boolean {
    return this.tasksSignal().get(task.chatId)?.some(t => t.id === task.id) === true;
  }

  private replace(task: BackgroundTask): void {
    if (this.lists(task))
      this.put(task);
  }

  private arrive(task: BackgroundTask): void {
    if (task.isRunning && Object.isNull(task.subAgentId) && !this.lists(task) && this.forgetMove(task.messageId))
      this.movedTasks.set(task.chatId, task.id);
    this.put(task);
  }

  private put(task: BackgroundTask): void {
    if (this.tasksSignal().has(task.chatId))
      this.change(task.chatId, t => [task, ...t.filter(u => u.id !== task.id)]);
  }

  private fill(task: BackgroundTask): void {
    if (this.lists(task))
      this.change(task.chatId, t => t.map(u => u.id === task.id && Object.isNull(u.output) ? task : u));
  }

  private append(payload: BackgroundTaskOutputPayload): void {
    if (!this.tasksSignal().has(payload.chatId))
      return;
    if (this.outputLoadingSignal().has(payload.taskId) && this.tasksOf(payload.chatId).some(t => t.id === payload.taskId && Object.isNull(t.output)))
      this.outputChanged.add(payload.taskId);
    this.change(payload.chatId, t => t.map(u => u.id === payload.taskId && !Object.isNull(u.output) ? u.withOutput(payload.text) : u));
  }

  private remove(payload: BackgroundTasksClearedPayload): void {
    const refused = this.refusedClears.get(payload.chatId);
    if (!Object.isUndefined(refused) && refused <= payload.clearedAt)
      this.dropRefusedClear(payload.chatId);
    const tasks = this.tasksSignal().get(payload.chatId);
    const isPartial = this.bases.has(payload.chatId);
    if (Object.isUndefined(tasks)) {
      if (isPartial)
        void this.load(payload.chatId);
      return;
    }
    if (this.unlistedOf(payload.chatId) > 0 && !this.endedOf(payload.chatId).some(t => String(t.endedAt) <= payload.clearedAt)) {
      void this.load(payload.chatId);
      return;
    }
    const gone = new Set(tasks.filter(t => Object.isNull(t.subAgentId) && !Object.isNull(t.endedAt) && t.endedAt <= payload.clearedAt).map(t => t.id));
    this.nexts.delete(payload.chatId);
    this.dropFailure(payload.chatId);
    this.tasksSignal.update(t => new Map([...t, [payload.chatId, tasks.filter(u => !gone.has(u.id))]]));
    this.unlistedSignal.update(t => BackgroundTaskStoreService.without(t, payload.chatId));
    this.stopErrorsSignal.update(t => new Map([...t].filter(([id]) => !gone.has(id))));
    this.outputFailedSignal.update(t => new Set([...t].filter(u => !gone.has(u))));
    if (isPartial)
      void this.load(payload.chatId);
  }

  private forget(conversationId: string): void {
    this.loads.delete(conversationId);
    this.nexts.delete(conversationId);
    this.bases.delete(conversationId);
    this.changes.delete(conversationId);
    this.dropFailure(conversationId);
    this.tasksSignal.update(t => BackgroundTaskStoreService.without(t, conversationId));
    this.unlistedSignal.update(t => BackgroundTaskStoreService.without(t, conversationId));
    this.dropRefusedClear(conversationId);
  }

  private dispose(): void {
    for (const unsubscribe of this.subscriptions)
      unsubscribe();
    this.loads.clear();
  }

  private request(method: MethodName, parameters: JsonValue): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters);
  }

  private static endedIn(tasks: readonly BackgroundTask[]): readonly BackgroundTask[] {
    return tasks.filter(t => Object.isNull(t.subAgentId) && !t.isRunning);
  }

  private static joined(tasks: readonly BackgroundTask[], more: readonly BackgroundTask[]): readonly BackgroundTask[] {
    const listed = new Set(tasks.map(t => t.id));
    return [...tasks, ...more.filter(t => !listed.has(t.id))];
  }

  private static without<T>(map: ReadonlyMap<string, T>, key: string): ReadonlyMap<string, T> {
    const copy = new Map(map);
    copy.delete(key);
    return copy;
  }
}
