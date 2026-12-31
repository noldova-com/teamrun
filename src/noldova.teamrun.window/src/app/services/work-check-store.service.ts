/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, inject, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  ChatIdParams, type CheckCandidate, EventName, Message, MessageIdParams, MethodName, type PrivateFolder, type WorkCheck, WorkCheckAcceptParams,
  WorkCheckChanges, WorkCheckOptions, WorkCheckSendBackParams, WorkChecksPayload, WorkCheckStartParams
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { CheckDraft } from "../models/check-draft";
import { CheckNews } from "../models/check-news";
import { ClockService } from "./clock.service";
import { EngineResync } from "./engine-resync";
import { TimeFormatService } from "./time-format.service";

export class WorkCheckStoreService {
  public static readonly provider: FactoryProvider =
    { provide: WorkCheckStoreService, useFactory: (): WorkCheckStoreService => WorkCheckStoreService.of(inject(WindowPartTokens.context)) };

  private static readonly stores: WeakMap<IWindowPartContext, WorkCheckStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly clock: ClockService;
  private readonly chatsSignal: WritableSignal<ReadonlyMap<string, WorkChecksPayload>> = signal(new Map());
  private readonly newsSignal: WritableSignal<ReadonlyMap<string, CheckNews>> = signal(new Map());
  private readonly followed: WorkCheck[] = [];
  private readonly looks: Map<string, number> = new Map();
  private readonly shownKeys: Map<string, Map<string, string>> = new Map();
  private readonly loads: Map<string, number> = new Map();
  private readonly reads: Map<string, Promise<void>> = new Map();
  private readonly drafts: Map<string, CheckDraft> = new Map();
  private readonly leaving: AbortController = new AbortController();
  private readonly subscriptions: readonly (() => void)[];
  private stopTicks: () => void = () => undefined;
  private generation: number = 0;

  public readonly chats: Signal<ReadonlyMap<string, WorkChecksPayload>> = this.chatsSignal.asReadonly();

  public constructor(context: IWindowPartContext, clock: ClockService = new ClockService()) {
    this.context = context;
    this.clock = clock;
    this.subscriptions = [
      context.onEvent(Resources.formatQualifiedName(EventName.WorkChecksChanged), t => this.put(WorkChecksPayload.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.MessageUpdated), t => this.onMessage(t)),
      context.onEvent(Resources.formatQualifiedName(EventName.ChatDeleted), t => this.forget(ChatIdParams.fromJson(t).chatId)),
      context.onEvent(Resources.formatQualifiedName(EventName.StateInvalidated), () => this.reload()),
      EngineResync.on(context, () => this.reload())
    ];
    window.addEventListener("focus", () => this.reload(), { signal: this.leaving.signal });
  }

  public static of(context: IWindowPartContext): WorkCheckStoreService {
    const found = WorkCheckStoreService.stores.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = new WorkCheckStoreService(context);
    WorkCheckStoreService.stores.set(context, store);
    return store;
  }

  public static release(context: IWindowPartContext): void {
    WorkCheckStoreService.stores.get(context)?.dispose();
    WorkCheckStoreService.stores.delete(context);
  }

  public static leave(context: IWindowPartContext, chatId: string): void {
    WorkCheckStoreService.stores.get(context)?.drop(chatId);
  }

  public watch(chatId: string): void {
    if (!this.loads.has(chatId))
      this.load(chatId);
  }

  public openAsync(chatId: string): Promise<void> {
    this.watch(chatId);
    const read = this.reads.get(chatId);
    if (Object.isUndefined(read) || untracked(this.chatsSignal).has(chatId))
      return Promise.resolve();
    return new Promise(resolve => {
      const stopWait = this.clock.after(Resources.checksReadPatienceMilliseconds, resolve);
      void read.finally(stopWait).then(resolve);
    });
  }

  public draftFor({ chatId, messageId }: WorkCheck): CheckDraft {
    const kept = this.drafts.get(messageId);
    if (!Object.isUndefined(kept))
      return kept;
    const draft = new CheckDraft(chatId);
    this.drafts.set(messageId, draft);
    return draft;
  }

  public isOffered(chatId: string): boolean {
    return this.chatsSignal().get(chatId)?.isOffered === true;
  }

  public checkOf(chatId: string, messageId: string): WorkCheck | null {
    return this.chatsSignal().get(chatId)?.checks.find(t => t.messageId === messageId) ?? null;
  }

  public newsOf({ messageId, at }: WorkCheck): CheckNews | null {
    const news = this.newsSignal().get(messageId);
    return news?.at === at ? news : null;
  }

  public lookOf(work: WorkCheck, checker: string | null, color: number | null): string | null {
    if (work.isRunning || !Object.isNull(this.draftFor(work).asked()))
      return null;
    const news = this.newsOf(work);
    return [work.messageId, work.at, work.state, this.isOffered(work.chatId), news?.said, news?.names, checker, color,
      TimeFormatService.formats()].join(Resources.shapeSeparator);
  }

  public follow(work: WorkCheck): () => void {
    if (this.followed.length === 0)
      this.stopTicks = this.clock.every(Resources.checkedFilesReadIntervalMilliseconds, () => this.tick());
    this.followed.push(work);
    void this.lookAsync(work);
    return () => this.unfollow(work);
  }

  public async readAsync(messageId: string): Promise<WorkCheckOptions> {
    return WorkCheckOptions.fromJson(await this.requestAsync(MethodName.WorkCheckRead, new MessageIdParams(messageId).toJson()));
  }

  public async startAsync(messageId: string, checker: CheckCandidate, runsCommands: boolean, commandsKey: string): Promise<void> {
    await this.requestAsync(MethodName.WorkCheckStart, new WorkCheckStartParams(messageId, checker, runsCommands, commandsKey).toJson());
  }

  public async stopAsync(messageId: string): Promise<void> {
    await this.requestAsync(MethodName.WorkCheckStop, new MessageIdParams(messageId).toJson());
  }

  public async acceptAsync(work: WorkCheck, seen: CheckNews | null): Promise<CheckNews | null> {
    const params = new WorkCheckAcceptParams(work.messageId, work.at, seen?.key);
    const changes = await this.requestAsync(MethodName.WorkCheckAccept, params.toJson());
    if (Object.isNull(changes) || !this.loads.has(work.chatId))
      return null;
    const news = CheckNews.of(WorkCheckChanges.fromJson(changes));
    this.looks.delete(work.messageId);
    this.shownKeysOf(work.chatId).set(Resources.formatShownFiles(work.messageId, news.at, news.said), news.key);
    this.tell(work.messageId, news);
    return news;
  }

  public async sendBackAsync({ messageId, at }: WorkCheck, text: string): Promise<void> {
    await this.requestAsync(MethodName.WorkCheckSendBack, new WorkCheckSendBackParams(messageId, at, text).toJson());
    this.drafts.get(messageId)?.drop();
  }

  public async keepFolderAsync(folder: PrivateFolder): Promise<void> {
    await this.requestAsync(MethodName.PrivateFolderKeep, folder.toJson());
  }

  public async freeFolderAsync(folder: PrivateFolder): Promise<void> {
    await this.requestAsync(MethodName.PrivateFolderFree, folder.toJson());
  }

  private onMessage(updated: JsonValue): void {
    if (this.followed.length === 0 || Object.isNull(Message.fromJson(updated).endedAt))
      return;
    for (const work of this.followed)
      void this.lookAsync(work);
  }

  private tick(): void {
    if (document.hidden)
      return;
    for (const work of this.followed)
      if (!this.looks.has(work.messageId))
        void this.lookAsync(work);
  }

  private unfollow(work: WorkCheck): void {
    this.followed.splice(this.followed.indexOf(work), 1);
    if (this.followed.length === 0)
      this.stopTicks();
  }

  private async lookAsync({ chatId, messageId, at }: WorkCheck): Promise<void> {
    const look = ++this.generation;
    this.looks.set(messageId, look);
    const news = await this.requestAsync(MethodName.WorkCheckChanges, new MessageIdParams(messageId).toJson())
      .then(t => CheckNews.of(WorkCheckChanges.fromJson(t))).catch(() => CheckNews.unread(at));
    if (this.looks.get(messageId) !== look)
      return;
    this.looks.delete(messageId);
    this.tell(messageId, news.isNaming ? this.asFirstShown(chatId, messageId, news) : news);
  }

  private asFirstShown(chatId: string, messageId: string, news: CheckNews): CheckNews {
    const [keys, shown] = [this.shownKeysOf(chatId), Resources.formatShownFiles(messageId, news.at, news.said)];
    const first = keys.get(shown) ?? news.key;
    keys.set(shown, first);
    return news.key === first ? news : news.asUnseen();
  }

  private shownKeysOf(chatId: string): Map<string, string> {
    const keys = this.shownKeys.get(chatId) ?? new Map<string, string>();
    this.shownKeys.set(chatId, keys);
    return keys;
  }

  private tell(messageId: string, news: CheckNews): void {
    this.newsSignal.update(t => new Map([...t, [messageId, news]]));
  }

  private load(chatId: string): void {
    const read = this.loadAsync(chatId);
    this.reads.set(chatId, read);
    void read.then(() => {
      if (this.reads.get(chatId) === read)
        this.reads.delete(chatId);
    });
  }

  private async loadAsync(chatId: string): Promise<void> {
    const ticket = ++this.generation;
    this.loads.set(chatId, ticket);
    try {
      const payload = WorkChecksPayload.fromJson(await this.requestAsync(MethodName.WorkCheckList, new ChatIdParams(chatId).toJson()));
      if (this.loads.get(chatId) === ticket)
        this.put(payload);
    }
    catch {
      return;
    }
  }

  private put(payload: WorkChecksPayload): void {
    if (!this.loads.has(payload.chatId))
      return;
    this.loads.set(payload.chatId, ++this.generation);
    this.chatsSignal.update(t => new Map([...t, [payload.chatId, payload]]));
  }

  private forget(chatId: string): void {
    this.drop(chatId);
    this.shownKeys.delete(chatId);
    for (const [messageId, draft] of [...this.drafts])
      if (draft.chatId === chatId)
        this.drafts.delete(messageId);
  }

  private drop(chatId: string): void {
    this.loads.delete(chatId);
    this.reads.delete(chatId);
    const left = (untracked(this.chatsSignal).get(chatId)?.checks ?? []).map(t => t.messageId);
    for (const messageId of left)
      this.looks.delete(messageId);
    this.newsSignal.update(t => new Map([...t].filter(([id]) => !left.includes(id))));
    this.chatsSignal.update(t => new Map([...t].filter(([id]) => id !== chatId)));
  }

  private reload(): void {
    for (const chatId of [...this.loads.keys()])
      this.load(chatId);
  }

  private dispose(): void {
    this.leaving.abort();
    for (const unsubscribe of this.subscriptions)
      unsubscribe();
    this.loads.clear();
    this.stopTicks();
  }

  private requestAsync(method: MethodName, parameters: JsonValue): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters);
  }
}
