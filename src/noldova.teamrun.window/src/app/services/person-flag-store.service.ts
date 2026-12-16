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
import { TakenOutFlag } from "../models/taken-out-flag";
import { EngineResync } from "./engine-resync";

export class PersonFlagStoreService {
  private static readonly stores: WeakMap<IWindowPartContext, PersonFlagStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly flagsSignal: WritableSignal<readonly PersonFlag[]> = signal([]);
  private readonly releases: readonly (() => void)[];
  private readonly answered: Map<string, readonly PersonFlag[]> = new Map();
  private readonly takenOut: Map<string, readonly TakenOutFlag[]> = new Map();
  private readonly texts: Map<string, string> = new Map();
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
    const kept = this.answeredIn(flag.chatId, text);
    const isNew = !kept.some(t => t.id === flag.id);
    this.answered.set(flag.chatId, isNew ? [...kept, flag] : kept);
    this.texts.set(flag.chatId, text);
    return isNew;
  }

  public answerAgain(chatId: string, ids: readonly string[]): void {
    this.keep(chatId, this.ofChat(chatId).filter(t => ids.includes(t.id)));
  }

  public answeredIn(chatId: string, text: string): readonly PersonFlag[] {
    return PersonFlagStoreService.quotedIn(this.answered.get(chatId) ?? [], text);
  }

  public keepAnswered(chatId: string, text: string): void {
    const answered = this.answered.get(chatId) ?? [];
    const takenOut = this.takenOut.get(chatId) ?? [];
    if (answered.length === 0 && takenOut.length === 0)
      return;
    const last = this.texts.get(chatId) ?? String.empty;
    const kept = PersonFlagStoreService.quotedIn(answered, text);
    const earlier = takenOut.filter(t => !answered.some(u => u.id === t.flag.id));
    this.takenOut.set(chatId, [
      ...answered.filter(t => !kept.includes(t)).map(t => new TakenOutFlag(t, PersonFlagStoreService.countQuotes(t, last))),
      ...last === text ? earlier : earlier.map(t => new TakenOutFlag(t.flag, PersonFlagStoreService.countQuotes(t.flag, last)))
    ]);
    this.texts.set(chatId, text);
    this.keep(chatId, kept);
  }

  public takeUp(chatId: string, text: string): void {
    this.keepAnswered(chatId, text);
    let answered = this.answeredIn(chatId, text);
    const open = this.ofChat(chatId).map(t => t.id);
    for (const { flag } of (this.takenOut.get(chatId) ?? []).filter(t => open.includes(t.flag.id)
      && PersonFlagStoreService.countQuotes(t.flag, text) > t.quotesBefore)) {
      const more = [...answered, flag];
      if (PersonFlagStoreService.quotedIn(more, text).length === more.length)
        answered = more;
    }
    this.keep(chatId, answered);
  }

  public forgetAnswered(chatId: string): void {
    this.answered.delete(chatId);
    this.takenOut.delete(chatId);
    this.texts.delete(chatId);
  }

  public async endAsync(flag: PersonFlag): Promise<void> {
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PersonFlagDone), new PersonFlagIdParams(flag.id).toJson());
    this.version++;
    this.show(this.flags().filter(t => t.id !== flag.id));
  }

  private static quotedIn(flags: readonly PersonFlag[], text: string): readonly PersonFlag[] {
    return flags.filter(t => PersonFlagStoreService.countQuotes(t, text) >= flags.filter(u => u.line === t.line).length);
  }

  private static countQuotes(flag: PersonFlag, text: string): number {
    return text.split(Resources.lineSeparator).filter(t => t === Resources.formatFlagQuote(flag)).length;
  }

  private keep(chatId: string, answered: readonly PersonFlag[]): void {
    if (answered.length === 0)
      this.answered.delete(chatId);
    else
      this.answered.set(chatId, answered);
  }

  private onChanged(payload: PersonFlagsPayload): void {
    this.version++;
    this.show([...this.flags().filter(t => t.chatId !== payload.chatId), ...payload.flags]);
  }

  private show(flags: readonly PersonFlag[]): void {
    this.flagsSignal.set(flags);
    for (const chatId of [...this.texts.keys()].filter(t => !flags.some(u => u.chatId === t)))
      this.forgetAnswered(chatId);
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
          this.show(flags);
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
