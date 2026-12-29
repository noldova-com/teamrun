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
import { TakenOutFlag } from "../models/taken-out-flag";
import { EngineResync } from "./engine-resync";

export class PersonFlagStoreService {
  private static readonly stores: WeakMap<IWindowPartContext, PersonFlagStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly flagsSignal: WritableSignal<readonly PersonFlag[]> = signal([]);
  private readonly releases: readonly (() => void)[];
  private readonly notedTabs: Map<string, () => void> = new Map();
  private readonly answered: Map<string, readonly PersonFlag[]> = new Map();
  private readonly unread: Map<string, readonly PersonFlag[]> = new Map();
  private readonly takenOut: Map<string, readonly TakenOutFlag[]> = new Map();
  private readonly texts: Map<string, string> = new Map();
  private version: number = 0;
  private reading: boolean = false;
  private released: boolean = false;

  public readonly firstRead: Promise<void>;
  public readonly flags: Signal<readonly PersonFlag[]> = this.flagsSignal.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.PersonFlagsChanged), t => this.onChanged(PersonFlagsPayload.fromJson(t))),
      ...[EventName.StateInvalidated, EventName.ChatRewound, EventName.ChatDeleted].map(t =>
        context.onEvent(Resources.formatQualifiedName(t), () => void this.read())),
      EngineResync.on(context, () => void this.read())
    ];
    this.firstRead = this.read();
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

  public elsewhereOf(chatId: string | null, teammateIds: readonly string[]): readonly PersonFlag[] {
    return Object.isNull(chatId) ? [] : this.flags().filter(t => t.chatId !== chatId && !Object.isNull(t.teammateId) && teammateIds.includes(t.teammateId));
  }

  public answer(flag: PersonFlag, text: string): boolean {
    const isNew = !this.answeredIn(flag.chatId, text).some(t => t.id === flag.id);
    if (isNew)
      this.link(flag.chatId, [flag]);
    this.texts.set(flag.chatId, text);
    return isNew;
  }

  public answerAgain(chatId: string, ids: readonly string[]): void {
    this.link(chatId, this.ofChat(chatId).filter(t => ids.includes(t.id)));
  }

  public restoreAnswered(chatId: string, ids: readonly string[], text: string): void {
    this.linkQuoted(chatId, this.ofChat(chatId).filter(t => ids.includes(t.id)), text);
    if (this.linkedIn(chatId).length > 0)
      this.texts.set(chatId, text);
  }

  public answeredIn(chatId: string, text: string): readonly PersonFlag[] {
    return PersonFlagStoreService.quotedIn(this.linkedIn(chatId), text);
  }

  public isReading(chatId: string): boolean {
    return this.unread.has(chatId);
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
    const linked = this.linkedIn(chatId);
    const takenOut = this.takenOut.get(chatId) ?? [];
    if (linked.length === 0 && takenOut.length === 0)
      return;
    const left = this.answeredIn(chatId, after);
    const removed = this.answeredIn(chatId, before).filter(t => !left.includes(t));
    const earlier = takenOut.filter(t => !linked.some(u => u.id === t.flag.id));
    this.takenOut.set(chatId, [
      ...removed.map(t => new TakenOutFlag(t, PersonFlagStoreService.countQuotes(t, before))),
      ...before === after ? earlier : earlier.map(t => new TakenOutFlag(t.flag, PersonFlagStoreService.countQuotes(t.flag, before)))
    ]);
    this.texts.set(chatId, after);
    this.keep(chatId, linked.filter(t => !removed.includes(t)));
  }

  public takeUp(chatId: string, text: string): void {
    this.dropRemoved(chatId, this.texts.get(chatId) ?? text, text);
    const open = this.ofChat(chatId).map(t => t.id);
    this.linkQuoted(chatId, (this.takenOut.get(chatId) ?? []).filter(t => open.includes(t.flag.id)
      && PersonFlagStoreService.countQuotes(t.flag, text) > t.quotesBefore).map(t => t.flag), text);
  }

  public takeAnswered(chatId: string, text: string): readonly PersonFlag[] {
    const taken = this.answeredIn(chatId, text);
    this.keep(chatId, this.linkedIn(chatId).filter(t => !taken.includes(t)));
    return taken;
  }

  public forgetAnswered(chatId: string): void {
    this.answered.delete(chatId);
    this.unread.delete(chatId);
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

  private linkedIn(chatId: string): readonly PersonFlag[] {
    return this.answered.get(chatId) ?? [];
  }

  private linkQuoted(chatId: string, flags: readonly PersonFlag[], text: string): void {
    const quoted = this.answeredIn(chatId, text);
    let answered = quoted;
    for (const flag of flags.filter(t => !quoted.some(u => u.id === t.id))) {
      const more = [...answered, flag];
      if (PersonFlagStoreService.quotedIn(more, text).length === more.length)
        answered = more;
    }
    this.link(chatId, answered.filter(t => !quoted.includes(t)));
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
    const shown = this.flags();
    this.show([...shown.flatMap(t => t.chatId === payload.chatId ? payload.flags.filter(u => u.id === t.id) : [t]),
      ...payload.flags.filter(t => !shown.some(u => u.id === t.id))]);
  }

  private show(flags: readonly PersonFlag[]): void {
    if (this.released)
      return;
    this.flagsSignal.set(flags.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)));
    this.noteTabs(new Set(flags.map(t => t.chatId)));
    for (const chatId of [...this.texts.keys()].filter(t => !flags.some(u => u.chatId === t)))
      this.forgetAnswered(chatId);
  }

  private noteTabs(chatIds: ReadonlySet<string>): void {
    for (const [chatId, clear] of [...this.notedTabs].filter(([t]) => !chatIds.has(t))) {
      clear();
      this.notedTabs.delete(chatId);
    }
    for (const chatId of [...chatIds].filter(t => !this.notedTabs.has(t)))
      this.notedTabs.set(chatId, this.context.markNote(Resources.conversationDocumentName, Resources.teammateStatusLabels[TeammateStatus.ForYou], chatId));
  }

  private read(): Promise<void> {
    this.version++;
    return this.reading ? Promise.resolve() : this.readAsync();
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
