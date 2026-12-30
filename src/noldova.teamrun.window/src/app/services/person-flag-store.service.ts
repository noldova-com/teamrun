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
import { AnsweredFlag, EventName, MethodName, type PersonFlag, PersonFlagIdParams, PersonFlagList, PersonFlagsPayload } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TeammateStatus } from "../enums/teammate-status";
import { AnsweredHistory } from "../models/answered-history";
import { AnsweredText } from "../models/answered-text";
import { EngineResync } from "./engine-resync";

export class PersonFlagStoreService {
  private static readonly stores: WeakMap<IWindowPartContext, PersonFlagStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly flagsSignal: WritableSignal<readonly PersonFlag[]> = signal([]);
  private readonly askedSignal: WritableSignal<PersonFlag | null> = signal(null);
  private readonly releases: readonly (() => void)[];
  private readonly notedTabs: Map<string, () => void> = new Map();
  private readonly answered: Map<string, readonly AnsweredFlag[]> = new Map();
  private readonly histories: Map<string, AnsweredHistory> = new Map();
  private readonly beforeEdits: Map<string, AnsweredHistory> = new Map();
  private version: number = 0;
  private reading: boolean = false;
  private isListed: boolean = false;
  private released: boolean = false;

  public readonly flags: Signal<readonly PersonFlag[]> = this.flagsSignal.asReadonly();
  public readonly asked: Signal<PersonFlag | null> = this.askedSignal.asReadonly();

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

  public elsewhereOf(chatId: string | null, teammateIds: readonly string[]): readonly PersonFlag[] {
    return Object.isNull(chatId) ? [] : this.flags().filter(t => t.chatId !== chatId && !Object.isNull(t.teammateId) && teammateIds.includes(t.teammateId));
  }

  public ask(flag: PersonFlag | null): void {
    this.askedSignal.set(flag);
  }

  public answer(flag: PersonFlag, text: string): boolean {
    const answered = this.answeredIn(flag.chatId, text);
    const isNew = !answered.some(t => t.id === flag.id);
    this.histories.set(flag.chatId, this.historyAt(flag.chatId, text, answered));
    if (isNew)
      this.link(flag.chatId, [new AnsweredFlag(flag.id, flag.line)]);
    return isNew;
  }

  public answerAgain(chatId: string, flags: readonly AnsweredFlag[]): void {
    this.link(chatId, flags.filter(t => this.mayBeOpen(chatId, t)));
    this.noteAnswered(chatId);
  }

  public answerWaiting(chatId: string, ids: readonly string[]): void {
    this.link(chatId, this.ofChat(chatId).filter(t => ids.includes(t.id)).map(t => new AnsweredFlag(t.id, t.line)));
    this.noteAnswered(chatId);
  }

  public restoreAnswered(chatId: string, flags: readonly AnsweredFlag[], text: string): void {
    let answered: readonly AnsweredFlag[] = [];
    for (const flag of flags.filter(t => this.mayBeOpen(chatId, t))) {
      const more = [...answered, flag];
      if (PersonFlagStoreService.quotedIn(more, text).length === more.length)
        answered = more;
    }
    this.keep(chatId, answered);
    if (this.histories.get(chatId)?.current.text === text) {
      this.noteAnswered(chatId);
      return;
    }
    this.histories.delete(chatId);
    this.beforeEdits.delete(chatId);
    if (this.linkedIn(chatId).length > 0)
      this.histories.set(chatId, new AnsweredHistory(new AnsweredText(text, this.linkedIn(chatId))));
  }

  public takeArrived(chatId: string, flags: readonly AnsweredFlag[], before: string, text: string): void {
    if (this.histories.get(chatId)?.current.text !== text)
      this.dropRemoved(chatId, before, text);
    this.restoreAnswered(chatId, flags, text);
  }

  public answeredIn(chatId: string, text: string): readonly AnsweredFlag[] {
    return PersonFlagStoreService.quotedIn(this.linkedIn(chatId), text);
  }

  public dropRemoved(chatId: string, before: string, after: string): void {
    const linked = this.linkedIn(chatId);
    if (before === after || (linked.length === 0 && !this.histories.has(chatId)))
      return;
    const answered = this.answeredIn(chatId, before);
    const left = this.answeredIn(chatId, after);
    const history = this.historyAt(chatId, before, answered);
    this.beforeEdits.set(chatId, history);
    this.keep(chatId, linked.filter(t => !answered.includes(t) || left.includes(t)));
    this.histories.set(chatId, history.edited(after, left));
  }

  public takeUp(chatId: string, text: string, isRedo: boolean): void {
    const shown = this.histories.get(chatId)?.current.text ?? text;
    if (shown !== text)
      this.dropRemoved(chatId, shown, text);
    const before = this.beforeEdits.get(chatId);
    const found = isRedo ? before?.redone(text) : before?.undone(text);
    this.beforeEdits.delete(chatId);
    if (Object.isNullOrUndefined(found))
      return;
    const answered = found.current.flags.filter(t => this.mayBeOpen(chatId, t));
    const quoted = this.answeredIn(chatId, text);
    this.histories.set(chatId, found);
    this.keep(chatId, [...this.linkedIn(chatId).filter(t => !quoted.includes(t) && !answered.some(u => u.id === t.id)), ...answered]);
  }

  public takeAnswered(chatId: string, text: string): readonly AnsweredFlag[] {
    const taken = this.answeredIn(chatId, text);
    this.keep(chatId, this.linkedIn(chatId).filter(t => !taken.includes(t)));
    this.noteAnswered(chatId);
    return taken;
  }

  public forgetAnswered(chatId: string): void {
    this.answered.delete(chatId);
    this.histories.delete(chatId);
    this.beforeEdits.delete(chatId);
  }

  public async endAsync(flag: PersonFlag): Promise<void> {
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PersonFlagDone), new PersonFlagIdParams(flag.id).toJson());
    this.version++;
    this.show(this.flags().filter(t => t.id !== flag.id), null);
  }

  private static quotedIn(flags: readonly AnsweredFlag[], text: string): readonly AnsweredFlag[] {
    return flags.filter(t => PersonFlagStoreService.countQuotes(t, text) >= flags.filter(u => u.line === t.line).length);
  }

  private static countQuotes(flag: AnsweredFlag, text: string): number {
    return text.split(Resources.lineSeparator).filter(t => t === Resources.formatFlagQuote(flag)).length;
  }

  private historyAt(chatId: string, text: string, answered: readonly AnsweredFlag[]): AnsweredHistory {
    const history = this.histories.get(chatId);
    if (Object.isUndefined(history))
      return new AnsweredHistory(new AnsweredText(text, answered));
    return history.current.text === text ? history : history.edited(text, answered);
  }

  private noteAnswered(chatId: string): void {
    const history = this.histories.get(chatId);
    if (!Object.isUndefined(history))
      this.histories.set(chatId, history.answering(this.answeredIn(chatId, history.current.text)));
  }

  private linkedIn(chatId: string): readonly AnsweredFlag[] {
    return this.answered.get(chatId) ?? [];
  }

  private mayBeOpen(chatId: string, flag: AnsweredFlag): boolean {
    return !this.isListed || this.ofChat(chatId).some(t => t.id === flag.id);
  }

  private link(chatId: string, flags: readonly AnsweredFlag[]): void {
    this.keep(chatId, [...this.linkedIn(chatId).filter(t => !flags.some(u => u.id === t.id)), ...flags]);
  }

  private keep(chatId: string, answered: readonly AnsweredFlag[]): void {
    if (answered.length === 0)
      this.answered.delete(chatId);
    else
      this.answered.set(chatId, answered);
  }

  private onChanged(payload: PersonFlagsPayload): void {
    this.version++;
    const shown = this.flags();
    this.show([...shown.flatMap(t => t.chatId === payload.chatId ? payload.flags.filter(u => u.id === t.id) : [t]),
      ...payload.flags.filter(t => !shown.some(u => u.id === t.id))], payload.chatId);
  }

  private show(flags: readonly PersonFlag[], told: string | null): void {
    if (this.released)
      return;
    this.flagsSignal.set(flags.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)));
    this.noteTabs(new Set(flags.map(t => t.chatId)));
    const asked = this.asked();
    if (!Object.isNull(asked) && (this.isListed || asked.chatId === told) && !flags.some(t => t.id === asked.id))
      this.ask(null);
    for (const chatId of [...this.histories.keys()].filter(t => (this.isListed || t === told) && !flags.some(u => u.chatId === t)))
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

  private read(): void {
    this.version++;
    this.isListed = false;
    if (!this.reading)
      void this.readAsync();
  }

  private async readAsync(): Promise<void> {
    this.reading = true;
    try {
      for (let read = -1; read !== this.version;) {
        read = this.version;
        const flags = await this.listAsync();
        if (read !== this.version || Object.isNull(flags))
          continue;
        this.isListed = true;
        this.show(flags, null);
        for (const [chatId, answered] of [...this.answered])
          this.keep(chatId, answered.filter(t => this.mayBeOpen(chatId, t)));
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
