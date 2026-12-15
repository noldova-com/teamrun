/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { EventName, MethodName, type PersonFlag, PersonFlagIdParams, PersonFlagList, PersonFlagsPayload } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TeammateStatus } from "../enums/teammate-status";
import { EngineResync } from "./engine-resync";

export class PersonFlagStoreService {
  private static readonly stores: WeakMap<IWindowPartContext, PersonFlagStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly flagsSignal: WritableSignal<readonly PersonFlag[]> = signal([]);
  private readonly releases: readonly (() => void)[];
  private readonly notedTabs: Map<string, () => void> = new Map();
  private readonly answered: Map<string, readonly PersonFlag[]> = new Map();
  private version: number = 0;
  private reading: boolean = false;
  private released: boolean = false;

  public readonly flags: Signal<readonly PersonFlag[]> = this.flagsSignal.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.PersonFlagsChanged), t => this.onChanged(PersonFlagsPayload.fromJson(t))),
      ...[EventName.StateInvalidated, EventName.ChatRewound, EventName.ChatDeleted].map(t => context.onEvent(Resources.formatQualifiedName(t), () => this.read())),
      EngineResync.on(context, () => this.read())
    ];
    this.read();
  }

  public static of(context: IWindowPartContext): PersonFlagStoreService {
    const found = PersonFlagStoreService.stores.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = new PersonFlagStoreService(context);
    PersonFlagStoreService.stores.set(context, store);
    return store;
  }

  public static release(context: IWindowPartContext): void {
    const store = PersonFlagStoreService.stores.get(context);
    PersonFlagStoreService.stores.delete(context);
    if (Object.isUndefined(store))
      return;
    store.released = true;
    for (const release of [...store.releases, ...store.notedTabs.values()])
      release();
    store.notedTabs.clear();
  }

  public ofTeammate(teammateId: string): readonly PersonFlag[] {
    return this.flags().filter(t => t.teammateId === teammateId);
  }

  public ofChat(chatId: string | null): readonly PersonFlag[] {
    return this.flags().filter(t => t.chatId === chatId);
  }

  public answer(flag: PersonFlag, text: string): boolean {
    const kept = this.answeredIn(flag.chatId, text);
    const isNew = !kept.some(t => t.id === flag.id);
    this.answered.set(flag.chatId, isNew ? [...kept, flag] : kept);
    return isNew;
  }

  public answerAgain(chatId: string, ids: readonly string[]): void {
    this.keep(chatId, this.ofChat(chatId).filter(t => ids.includes(t.id)));
  }

  public answeredIn(chatId: string, text: string): readonly PersonFlag[] {
    const answered = this.answered.get(chatId);
    if (Object.isUndefined(answered))
      return [];
    const lines = text.split(Resources.lineSeparator);
    return answered.filter(t => lines.filter(u => u === Resources.formatFlagQuote(t)).length >= answered.filter(u => u.line === t.line).length);
  }

  public keepAnswered(chatId: string, text: string): void {
    if (this.answered.has(chatId))
      this.keep(chatId, this.answeredIn(chatId, text));
  }

  public forgetAnswered(chatId: string): void {
    this.answered.delete(chatId);
  }

  public async endAsync(flag: PersonFlag): Promise<void> {
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PersonFlagDone), new PersonFlagIdParams(flag.id).toJson());
    this.version++;
    this.take(this.flags().filter(t => t.id !== flag.id));
  }

  private keep(chatId: string, answered: readonly PersonFlag[]): void {
    if (answered.length === 0)
      this.answered.delete(chatId);
    else
      this.answered.set(chatId, answered);
  }

  private onChanged(payload: PersonFlagsPayload): void {
    this.version++;
    this.take([...this.flags().filter(t => t.chatId !== payload.chatId), ...payload.flags]);
  }

  private take(flags: readonly PersonFlag[]): void {
    if (this.released)
      return;
    this.flagsSignal.set(flags);
    const chats = new Set(flags.map(t => t.chatId));
    for (const [chatId, clear] of [...this.notedTabs])
      if (!chats.has(chatId)) {
        clear();
        this.notedTabs.delete(chatId);
      }
    for (const chatId of chats)
      if (!this.notedTabs.has(chatId))
        this.notedTabs.set(chatId, this.context.markNote(Resources.conversationDocumentName, Resources.teammateStatusLabels[TeammateStatus.ForYou], chatId));
  }

  private read(): void {
    this.version++;
    if (!this.reading)
      void this.readAsync();
  }

  private async readAsync(): Promise<void> {
    this.reading = true;
    try {
      for (let read = -1; read !== this.version;) {
        read = this.version;
        const flags = await this.listAsync();
        if (read === this.version && !Object.isNull(flags))
          this.take(flags);
      }
    }
    finally {
      this.reading = false;
    }
  }

  private async listAsync(): Promise<readonly PersonFlag[] | null> {
    try {
      return PersonFlagList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PersonFlagList), null)).flags;
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        return null;
      throw error;
    }
  }
}
