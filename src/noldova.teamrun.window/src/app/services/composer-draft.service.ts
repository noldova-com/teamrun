/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, InjectionToken, inject } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { DialogService } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { ConfirmDialogComponent } from "../components/confirm-dialog/confirm-dialog.component";
import { DraftNotSavedException } from "../exceptions/draft-not-saved.exception";
import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { IComposerDrafts } from "../interfaces/i-composer-drafts";
import type { IDraftView } from "../interfaces/i-draft-view";
import { ChatDraft } from "../models/chat-draft";
import type { ComposerDraft } from "../models/composer-draft";
import { ConfirmRequest } from "../models/confirm-request";
import { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";

export class ComposerDraftService implements IComposerDrafts {
  public static readonly interval: InjectionToken<number> = new InjectionToken<number>(Resources.draftSaveIntervalToken,
    { providedIn: "root", factory: () => Resources.draftSaveInterval });
  public static readonly provider: FactoryProvider = {
    provide: ComposerDraftService,
    useFactory: (): ComposerDraftService => ComposerDraftService.of(inject(WindowPartTokens.context), inject(ChatStoreService), inject(ClockService),
      inject(DialogService), inject(ComposerDraftService.interval))
  };

  private static readonly services: WeakMap<ChatStoreService, ComposerDraftService> = new WeakMap();

  private readonly store: ChatStoreService;
  private readonly clock: ClockService;
  private readonly dialogs: DialogService;
  private readonly saveInterval: number;
  private readonly drafts: Map<string, ChatDraft> = new Map();
  private refused: readonly ChatDraft[] = [];
  private isAsking: boolean = false;

  private constructor(store: ChatStoreService, clock: ClockService, dialogs: DialogService, saveInterval: number) {
    this.store = store;
    this.clock = clock;
    this.dialogs = dialogs;
    this.saveInterval = saveInterval;
  }

  public static of(context: IWindowPartContext, store: ChatStoreService, clock: ClockService, dialogs: DialogService, saveInterval: number): ComposerDraftService {
    const found = ComposerDraftService.services.get(store);
    if (!Object.isUndefined(found))
      return found;
    const service = new ComposerDraftService(store, clock, dialogs, saveInterval);
    ComposerDraftService.services.set(store, service);
    context.registerSave(() => service.save());
    store.onConversationDeleted(t => service.drafts.get(t)?.forget());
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

  public async save(): Promise<void> {
    const failed = new Set<ChatDraft>();
    const saving = Promise.all([...this.drafts.values()].map(async t => {
      if (!await t.save())
        failed.add(t);
    }));
    await this.waitFor(saving, [...this.drafts.values()].some(t => t.holdsEdit || t.isReading && t.holdsUnsaved));
    const unsaved = [...this.drafts.values()].filter(t => t.holdsUnsaved);
    const edited = [...this.drafts.values()].filter(t => t.holdsEdit);
    const stuck = unsaved.filter(t => this.refused.includes(t));
    this.refused = unsaved;
    if (stuck.length > 0 && !this.isAsking)
      this.askToDiscard(stuck);
    if (unsaved.length > 0 || edited.length > 0)
      throw new DraftNotSavedException(this.titlesOf(unsaved.filter(t => !failed.has(t))), this.titlesOf(unsaved.filter(t => failed.has(t))), this.titlesOf(edited));
  }

  private askToDiscard(drafts: readonly ChatDraft[]): void {
    this.isAsking = true;
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.formatDiscardTitle(drafts.length), Resources.formatDiscardText(this.titlesOf(drafts)),
      Resources.discardDraftLabel, null, true, Resources.keepDraftLabel));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      this.isAsking = false;
      if (confirmed)
        for (const draft of drafts)
          draft.discard();
    });
  }

  private waitFor(saving: Promise<unknown>, isRefused: boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const stopWait = this.clock.after(Resources.draftCloseTimeout, resolve);
      void saving.finally(stopWait).then(() => resolve(), reject);
      if (isRefused)
        resolve();
    });
  }

  private titlesOf(drafts: readonly ChatDraft[]): string[] {
    return drafts.map(t => this.titleOf(t.conversationId));
  }

  private titleOf(conversationId: string): string {
    const title = this.store.conversation(conversationId)?.title ?? String.empty;
    return String.isNullOrWhitespace(title) ? Resources.untitledConversation : title;
  }

  private draftOf(conversationId: string): ChatDraft {
    const found = this.drafts.get(conversationId);
    if (!Object.isUndefined(found))
      return found;
    const draft = new ChatDraft(conversationId, this.store, this.clock, this.saveInterval, () => void this.drafts.delete(conversationId));
    this.drafts.set(conversationId, draft);
    return draft;
  }
}
