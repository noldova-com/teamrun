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
import { ChatIdParams, type ChatReminder, ChatRemindersPayload, EventName, MethodName, ReminderCancelParams } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { EngineResync } from "./engine-resync";

export class ReminderStoreService {
  public static readonly provider: FactoryProvider =
    { provide: ReminderStoreService, useFactory: (): ReminderStoreService => ReminderStoreService.of(inject(WindowPartTokens.context)) };

  private static readonly stores: WeakMap<IWindowPartContext, ReminderStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly remindersSignal: WritableSignal<ReadonlyMap<string, readonly ChatReminder[]>> = signal(new Map());
  private readonly loadErrorsSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly cancelErrorsSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly cancellingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly loads: Map<string, number> = new Map();
  private readonly subscriptions: readonly (() => void)[];
  private generation: number = 0;

  public readonly cancelErrors: Signal<ReadonlyMap<string, string>> = this.cancelErrorsSignal.asReadonly();
  public readonly cancelling: Signal<ReadonlySet<string>> = this.cancellingSignal.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.subscriptions = [
      context.onEvent(Resources.formatQualifiedName(EventName.RemindersChanged), t => this.put(ChatRemindersPayload.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.ChatDeleted), t => this.forget(ChatIdParams.fromJson(t).chatId)),
      context.onEvent(Resources.formatQualifiedName(EventName.StateInvalidated), () => this.reload()),
      EngineResync.on(context, () => this.reload())
    ];
  }

  public static of(context: IWindowPartContext): ReminderStoreService {
    const found = ReminderStoreService.stores.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = new ReminderStoreService(context);
    ReminderStoreService.stores.set(context, store);
    return store;
  }

  public static release(context: IWindowPartContext): void {
    ReminderStoreService.stores.get(context)?.dispose();
    ReminderStoreService.stores.delete(context);
  }

  public watch(conversationId: string): void {
    if (!this.loads.has(conversationId))
      void this.loadAsync(conversationId);
  }

  public retry(conversationId: string): void {
    if (this.loadErrorsSignal().has(conversationId))
      void this.loadAsync(conversationId);
  }

  public remindersOf(conversationId: string): readonly ChatReminder[] {
    return this.remindersSignal().get(conversationId) ?? [];
  }

  public loadErrorOf(conversationId: string): string | null {
    return this.loadErrorsSignal().get(conversationId) ?? null;
  }

  public async cancelAsync(reminder: ChatReminder): Promise<void> {
    this.cancellingSignal.update(t => new Set([...t, reminder.id]));
    this.cancelErrorsSignal.update(t => ReminderStoreService.without(t, reminder.id));
    try {
      this.put(ChatRemindersPayload.fromJson(await this.requestAsync(MethodName.ReminderCancel, new ReminderCancelParams(reminder.chatId, reminder.id).toJson())));
    }
    catch (error) {
      if (this.remindersOf(reminder.chatId).some(t => t.id === reminder.id))
        this.cancelErrorsSignal.update(t => new Map([...t, [reminder.id, ReminderStoreService.reasonOf(error)]]));
    }
    finally {
      this.cancellingSignal.update(t => new Set([...t].filter(u => u !== reminder.id)));
    }
  }

  private async loadAsync(conversationId: string): Promise<void> {
    const ticket = ++this.generation;
    this.loads.set(conversationId, ticket);
    this.loadErrorsSignal.update(t => ReminderStoreService.without(t, conversationId));
    try {
      const payload = ChatRemindersPayload.fromJson(await this.requestAsync(MethodName.ReminderList, new ChatIdParams(conversationId).toJson()));
      if (this.loads.get(conversationId) === ticket)
        this.put(payload);
    }
    catch (error) {
      if (this.loads.get(conversationId) === ticket)
        this.loadErrorsSignal.update(t => new Map([...t, [conversationId, ReminderStoreService.reasonOf(error)]]));
    }
  }

  private put(payload: ChatRemindersPayload): void {
    if (!this.loads.has(payload.chatId))
      return;
    this.loads.set(payload.chatId, ++this.generation);
    this.loadErrorsSignal.update(t => ReminderStoreService.without(t, payload.chatId));
    this.remindersSignal.update(t => new Map([...t, [payload.chatId, payload.reminders]]));
  }

  private forget(conversationId: string): void {
    this.loads.delete(conversationId);
    this.loadErrorsSignal.update(t => ReminderStoreService.without(t, conversationId));
    this.remindersSignal.update(t => ReminderStoreService.without(t, conversationId));
  }

  private reload(): void {
    for (const conversationId of [...this.loads.keys()])
      void this.loadAsync(conversationId);
  }

  private dispose(): void {
    for (const unsubscribe of this.subscriptions)
      unsubscribe();
    this.loads.clear();
  }

  private requestAsync(method: MethodName, parameters: JsonValue): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters);
  }

  private static reasonOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private static without<T>(map: ReadonlyMap<string, T>, key: string): ReadonlyMap<string, T> {
    return new Map([...map].filter(([t]) => t !== key));
  }
}
