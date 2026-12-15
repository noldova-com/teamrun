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
import { EngineResync } from "./engine-resync";

export class PersonFlagStoreService {
  private static readonly stores: WeakMap<IWindowPartContext, PersonFlagStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly flagsSignal: WritableSignal<readonly PersonFlag[]> = signal([]);
  private readonly releases: readonly (() => void)[];
  private readonly answered: Map<string, readonly PersonFlag[]> = new Map();
  private readonly unread: Map<string, readonly PersonFlag[]> = new Map();
  private version: number = 0;
  private reading: boolean = false;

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
    for (const release of store.releases)
      release();
  }

  public ofTeammate(teammateId: string): readonly PersonFlag[] {
    return this.flags().filter(t => t.teammateId === teammateId);
  }

  public ofChat(chatId: string | null): readonly PersonFlag[] {
    return this.flags().filter(t => t.chatId === chatId);
  }

  public answer(flag: PersonFlag, text: string): boolean {
    const isNew = !this.answeredIn(flag.chatId, text).some(t => t.id === flag.id);
    if (isNew)
      this.link(flag.chatId, [flag]);
    return isNew;
  }

  public answerAgain(chatId: string, ids: readonly string[]): void {
    this.link(chatId, this.ofChat(chatId).filter(t => ids.includes(t.id)));
  }

  public answeredIn(chatId: string, text: string): readonly PersonFlag[] {
    const answered = this.linkedIn(chatId);
    const lines = text.split(Resources.lineSeparator);
    return answered.filter(t => lines.filter(u => u === Resources.formatFlagQuote(t)).length >= answered.filter(u => u.line === t.line).length);
  }

  public startReading(chatId: string): void {
    if (this.unread.has(chatId))
      return;
    this.unread.set(chatId, this.linkedIn(chatId));
    this.answered.delete(chatId);
  }

  public endReading(chatId: string, text: string): void {
    const shown = this.linkedIn(chatId);
    const unread = this.unread.get(chatId) ?? [];
    this.unread.delete(chatId);
    this.keep(chatId, [...unread.filter(t => !shown.some(u => u.id === t.id)), ...shown]);
    this.keep(chatId, this.answeredIn(chatId, text));
  }

  public dropRemoved(chatId: string, before: string, after: string): void {
    const shown = this.answeredIn(chatId, before);
    const left = this.answeredIn(chatId, after);
    this.keep(chatId, this.linkedIn(chatId).filter(t => left.includes(t) || !shown.includes(t)));
  }

  public takeAnswered(chatId: string, text: string): readonly PersonFlag[] {
    const taken = this.answeredIn(chatId, text);
    this.keep(chatId, this.linkedIn(chatId).filter(t => !taken.includes(t)));
    return taken;
  }

  public async endAsync(flag: PersonFlag): Promise<void> {
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PersonFlagDone), new PersonFlagIdParams(flag.id).toJson());
    this.version++;
    this.flagsSignal.update(t => t.filter(u => u.id !== flag.id));
  }

  private linkedIn(chatId: string): readonly PersonFlag[] {
    return this.answered.get(chatId) ?? [];
  }

  private link(chatId: string, flags: readonly PersonFlag[]): void {
    this.keep(chatId, [...this.linkedIn(chatId).filter(t => !flags.some(u => u.id === t.id)), ...flags]);
  }

  private keep(chatId: string, answered: readonly PersonFlag[]): void {
    if (answered.length === 0)
      this.answered.delete(chatId);
    else
      this.answered.set(chatId, answered);
  }

  private onChanged(payload: PersonFlagsPayload): void {
    this.version++;
    this.flagsSignal.update(t => [...t.filter(u => u.chatId !== payload.chatId), ...payload.flags]);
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
          this.flagsSignal.set(flags);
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
