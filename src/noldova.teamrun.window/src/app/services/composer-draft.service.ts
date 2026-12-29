/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, InjectionToken, inject } from "@angular/core";

import "@noldova/context.core";
import type { KeptText } from "@noldova/desktop.protocol";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";

import { Resources } from "../../resources";
import { DraftNotSavedException } from "../exceptions/draft-not-saved.exception";
import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { IComposerDrafts } from "../interfaces/i-composer-drafts";
import type { IDraftView } from "../interfaces/i-draft-view";
import { ChatDraft } from "../models/chat-draft";
import type { ComposerDraft } from "../models/composer-draft";
import { KeptMessage } from "../models/kept-message";
import { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";
import { PersonFlagStoreService } from "./person-flag-store.service";

export class ComposerDraftService implements IComposerDrafts {
  public static readonly interval: InjectionToken<number> = new InjectionToken<number>(Resources.draftSaveIntervalToken,
    { providedIn: "root", factory: () => Resources.draftSaveInterval });
  public static readonly provider: FactoryProvider = {
    provide: ComposerDraftService,
    useFactory: (): ComposerDraftService => ComposerDraftService.of(inject(WindowPartTokens.context), inject(ChatStoreService), inject(ClockService),
      inject(ComposerDraftService.interval))
  };

  private static readonly services: WeakMap<ChatStoreService, ComposerDraftService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly store: ChatStoreService;
  private readonly clock: ClockService;
  private readonly saveInterval: number;
  private readonly drafts: Map<string, ChatDraft> = new Map();
  private readonly handedOver: Set<string> = new Set();

  private constructor(context: IWindowPartContext, store: ChatStoreService, clock: ClockService, saveInterval: number) {
    this.context = context;
    this.store = store;
    this.clock = clock;
    this.saveInterval = saveInterval;
  }

  public static of(context: IWindowPartContext, store: ChatStoreService, clock: ClockService, saveInterval: number): ComposerDraftService {
    const found = ComposerDraftService.services.get(store);
    if (!Object.isUndefined(found))
      return found;
    const service = new ComposerDraftService(context, store, clock, saveInterval);
    ComposerDraftService.services.set(store, service);
    context.registerSave(() => service.save());
    store.onConversationDeleted(t => service.drafts.get(t)?.forget());
    void service.restoreAsync();
    return service;
  }

  public get count(): number {
    return this.drafts.size;
  }

  public open(conversationId: string, view: IDraftView): IComposerDraft {
    return this.draftOf(conversationId).open(view);
  }

  public append(draft: ComposerDraft): void {
    this.draftOf(draft.conversationId).append(draft);
  }

  public watchEdit(edited: ComposerDraft, saving: Promise<boolean>, isLeft: () => boolean): void {
    this.draftOf(edited.conversationId).watchEdit(edited, saving, isLeft);
  }

  public async save(): Promise<void> {
    this.handedOver.clear();
    const told = new Set([...this.drafts.values()].filter(t => t.isTold));
    for (const draft of this.drafts.values())
      draft.startClosing();
    const drafts = [...this.drafts.values()];
    let failure: unknown;
    try {
      await this.waitFor(Promise.all(drafts.map(t => t.close())), drafts.some(t => !told.has(t) && t.isReading && t.holdsUnsaved));
    }
    catch (error) {
      failure = error;
    }
    finally {
      for (const draft of drafts)
        draft.endClosing();
    }
    const unsaved = this.tell(told);
    if (unsaved.length > 0)
      throw new DraftNotSavedException(unsaved.map(t => this.titleOf(t.conversationId)), [...new Set(unsaved.map(t => t.reason))], failure);
    if (!Object.isUndefined(failure))
      this.context.log(Resources.formatClosedUnsaved(String(failure)));
  }

  private async restoreAsync(): Promise<void> {
    await this.tryKeptAsync(async () => {
      const kept = KeptMessage.withoutHeld((await this.context.readKeptTextsAsync()).flatMap(t => this.read(t)));
      await Promise.all([...new Set(kept.map(t => t.conversationId))].map(id => this.tryKeptAsync(() => this.restoreDraftAsync(id, kept.filter(t => t.conversationId === id)))));
    });
  }

  private read(kept: KeptText): readonly KeptMessage[] {
    try {
      return [KeptMessage.from(kept)];
    }
    catch (error) {
      this.context.log(Resources.formatKeptTextNotUsed(String(error)));
      return [];
    }
  }

  private async restoreDraftAsync(conversationId: string, kept: readonly KeptMessage[]): Promise<void> {
    if (await this.store.confirmConversation(conversationId))
      await this.draftOf(conversationId).restoreAsync(kept);
    else
      await this.forgetAsync(kept.flatMap(t => t.keys));
  }

  private async forgetAsync(keys: readonly string[]): Promise<void> {
    await Promise.all(keys.map(t => this.context.forgetKeptTextAsync(t)));
  }

  private async tryKeptAsync(step: () => Promise<void>): Promise<void> {
    try {
      await step();
    }
    catch (error) {
      this.context.log(Resources.formatKeptTextNotUsed(String(error)));
    }
  }

  private registerUnsaved(conversationId: string, read: ((name: string) => KeptText) | null): () => void {
    return Object.isNull(read) ? this.context.registerUnsavedText() : this.context.registerUnsavedText(() => {
      this.handedOver.add(conversationId);
      return read(Resources.formatKeptMessageName(this.titleOf(conversationId)));
    });
  }

  private isHandedOver(): boolean {
    const unsaved = [...this.drafts.values()].filter(t => t.holdsUnsaved);
    return unsaved.length > 0 && unsaved.every(t => this.handedOver.has(t.conversationId));
  }

  private tell(told: ReadonlySet<ChatDraft>): readonly ChatDraft[] {
    const unsaved = [...this.drafts.values()].filter(t => t.holdsUnsaved);
    if (unsaved.every(t => told.has(t) && t.isTold))
      return [];
    for (const draft of unsaved)
      draft.tell();
    return unsaved;
  }

  private waitFor(saving: Promise<unknown>, isRefused: boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const stopWait = this.clock.after(Resources.draftCloseTimeout, () => {
        if (!this.isHandedOver())
          resolve();
      });
      void saving.finally(stopWait).then(() => resolve(), reject);
      if (isRefused)
        resolve();
    });
  }

  private titleOf(conversationId: string): string {
    const title = this.store.conversation(conversationId)?.title ?? String.empty;
    return String.isNullOrWhitespace(title) ? Resources.untitledConversation : title;
  }

  private draftOf(conversationId: string): ChatDraft {
    const found = this.drafts.get(conversationId);
    if (!Object.isUndefined(found))
      return found;
    const draft = new ChatDraft(conversationId, this.store, this.clock, this.saveInterval, t => this.registerUnsaved(conversationId, t),
      t => void this.tryKeptAsync(() => this.forgetAsync(t)), () => void this.drafts.delete(conversationId),
      () => PersonFlagStoreService.of(this.context).firstRead);
    this.drafts.set(conversationId, draft);
    return draft;
  }
}
