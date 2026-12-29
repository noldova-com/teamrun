/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, type JsonValue } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { type Chat, ChatListPartParams, EventName, MethodName, Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ListNotArrayException } from "../exceptions/list-not-array.exception";
import { ChatListReading } from "./chat-list-reading";
import type { ChatStoreService } from "./chat-store.service";
import { EngineResync } from "./engine-resync";

export class OrganizationTabChats {
  private static readonly all: WeakMap<IWindowPartContext, OrganizationTabChats> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly store: ChatStoreService;
  private readonly chatsSignal: WritableSignal<readonly Chat[]> = signal([]);
  private readonly teammatesSignal: WritableSignal<readonly Teammate[]> = signal([]);
  private subscriptions: readonly (() => void)[] = [];
  private version: number = 0;
  private reading: boolean = false;

  private constructor(context: IWindowPartContext, store: ChatStoreService) {
    this.context = context;
    this.store = store;
  }

  public static of(context: IWindowPartContext, store: ChatStoreService): OrganizationTabChats {
    const found = OrganizationTabChats.all.get(context);
    if (!Object.isUndefined(found))
      return found;
    const chats = new OrganizationTabChats(context, store);
    OrganizationTabChats.all.set(context, chats);
    return chats;
  }

  public static release(context: IWindowPartContext): void {
    for (const unsubscribe of OrganizationTabChats.all.get(context)?.subscriptions ?? [])
      unsubscribe();
    OrganizationTabChats.all.delete(context);
  }

  public start(): void {
    this.subscriptions = [
      this.context.onEvent(Resources.formatQualifiedName(EventName.StateInvalidated), () => this.read()),
      EngineResync.on(this.context, () => this.read())
    ];
    this.read();
  }

  public organizationChats(): readonly Chat[] {
    return this.store.loaded() ? this.store.everyOrganizationChat() : this.chatsSignal().filter(t => !Object.isNull(t.organizationChat));
  }

  public chat(id: string): Chat | null {
    return this.store.loaded() ? this.store.conversation(id) : this.chatsSignal().find(t => t.id === id) ?? null;
  }

  public teammate(id: string): Teammate | null {
    return this.store.loaded() ? this.store.teammate(id) : this.teammatesSignal().find(t => t.id === id) ?? null;
  }

  private read(): void {
    this.version++;
    if (!this.reading)
      void this.readAsync();
  }

  private async readAsync(): Promise<void> {
    this.reading = true;
    try {
      for (let read = -1; read !== this.version && !this.store.loaded();) {
        read = this.version;
        await this.readOnceAsync();
      }
    }
    finally {
      this.reading = false;
    }
  }

  private async readOnceAsync(): Promise<void> {
    try {
      const reading = new ChatListReading(null,
        t => this.context.requestAsync(Resources.formatQualifiedName(MethodName.ChatListPart), new ChatListPartParams(null, t).toJson()));
      const [listedTeammates] = await Promise.all([this.listAsync(MethodName.TeammateList, null), reading.readFirstAsync()]);
      await reading.readRestAsync();
      const teammates = listedTeammates.map(t => Teammate.fromJson(t));
      this.teammatesSignal.set(teammates);
      this.chatsSignal.set(reading.chats);
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof ListNotArrayException || error instanceof JsonException
        || error instanceof ArgumentException))
        throw error;
    }
  }

  private async listAsync(method: MethodName, parameters: JsonValue): Promise<readonly JsonValue[]> {
    const listed = await this.context.requestAsync(Resources.formatQualifiedName(method), parameters);
    if (!Array.isArray(listed))
      throw new ListNotArrayException(Resources.formatValueKind(listed));
    return listed;
  }
}
