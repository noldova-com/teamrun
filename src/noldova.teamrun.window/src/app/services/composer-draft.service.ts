/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { InjectionToken, Injectable, inject } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { AttachmentInput, type Draft, type MessageAttachment } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { DraftNotSavedException } from "../exceptions/draft-not-saved.exception";
import { DraftUnreadableException } from "../exceptions/draft-unreadable.exception";
import { DraftStaleException } from "../exceptions/draft-stale.exception";
import type { IComposerDrafts } from "../interfaces/i-composer-drafts";
import { ComposerDraft } from "../models/composer-draft";
import { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";

@Injectable()
export class ComposerDraftService implements IComposerDrafts {
  public static readonly interval: InjectionToken<number> = new InjectionToken<number>(Resources.draftSaveIntervalToken,
    { providedIn: "root", factory: () => Resources.draftSaveInterval });

  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly saveInterval: number = inject(ComposerDraftService.interval);
  private readonly revisions: Map<string, number> = new Map();
  private readonly unread: Set<string> = new Set();
  private readonly unreadable: Set<string> = new Set();
  private readonly arrivals: Map<string, number> = new Map();
  private readonly staleWatchers: Set<(conversationId: string) => void> = new Set();
  private readonly pending: Map<string, ComposerDraft> = new Map();
  private readonly handedOver: Map<string, ComposerDraft> = new Map();
  private cancelSave: (() => void) | null = null;
  private writing: Promise<boolean> = Promise.resolve(true);

  public async restore(conversationId: string): Promise<Draft | null> {
    this.unread.add(conversationId);
    let draft: Draft | null;
    try {
      await this.flush();
      draft = await this.store.readDraft(conversationId).catch((error: unknown) => {
        if (!ComposerDraftService.isReadFailure(error))
          throw error;
        this.unreadable.add(conversationId);
        throw new DraftUnreadableException(conversationId, error);
      });
    }
    finally {
      this.unread.delete(conversationId);
    }
    this.unreadable.delete(conversationId);
    this.arrive(conversationId);
    if (Object.isNull(draft))
      this.revisions.delete(conversationId);
    else
      this.revisions.set(conversationId, draft.revision);
    return draft;
  }

  public onStale(watcher: (conversationId: string) => void): () => void {
    this.staleWatchers.add(watcher);
    return () => void this.staleWatchers.delete(watcher);
  }

  public schedule(draft: ComposerDraft): void {
    if (this.unread.has(draft.conversationId))
      return;
    this.pending.set(draft.conversationId, draft);
    this.cancelSave ??= this.clock.after(this.saveInterval, () => void this.flush());
  }

  public join(typed: ComposerDraft): void {
    this.handOver(typed, this.handedOver.get(typed.conversationId));
    void this.flush();
  }

  public flush(): Promise<boolean> {
    this.cancelSave?.();
    this.cancelSave = null;
    const drafts = [...this.pending.values()];
    this.pending.clear();
    this.writing = this.writing.then(() => this.writeAll(drafts));
    return this.writing;
  }

  public async save(): Promise<void> {
    if (!await this.flush())
      throw new DraftNotSavedException();
  }

  public drop(conversationId: string): void {
    this.handedOver.delete(conversationId);
    this.pending.delete(conversationId);
  }

  public arrivalsOf(conversationId: string): number {
    return this.arrivals.get(conversationId) ?? 0;
  }

  public async discard(conversationId: string, arrivals: number = this.arrivalsOf(conversationId)): Promise<void> {
    this.pending.delete(conversationId);
    await this.writing;
    const revision = this.revisions.get(conversationId);
    if (!Object.isUndefined(revision) && arrivals === this.arrivalsOf(conversationId) && await this.store.discardDraft(conversationId, revision))
      this.revisions.delete(conversationId);
  }

  private async writeAll(drafts: readonly ComposerDraft[]): Promise<boolean> {
    let isSaved = true;
    for (const conversationId of [...this.handedOver.keys()])
      isSaved = await this.writeHandedOver(conversationId) && isSaved;
    for (const draft of drafts)
      isSaved = await this.write(draft) && isSaved;
    return isSaved;
  }

  private async writeHandedOver(conversationId: string): Promise<boolean> {
    const kept = await this.readAgain(conversationId);
    if (Object.isUndefined(kept)) {
      if (this.store.isDeleted(conversationId))
        this.handedOver.delete(conversationId);
      return !this.handedOver.has(conversationId);
    }
    const typed = this.handedOver.get(conversationId);
    this.handedOver.delete(conversationId);
    if (Object.isUndefined(typed) || await this.saveJoined(typed, kept))
      return true;
    this.handOver(this.handedOver.get(conversationId) ?? typed, typed);
    return false;
  }

  private async write(draft: ComposerDraft): Promise<boolean> {
    const conversationId = draft.conversationId;
    if (this.unreadable.has(conversationId)) {
      const kept = await this.readAgain(conversationId);
      if (Object.isUndefined(kept) && this.store.isDeleted(conversationId)) {
        this.unreadable.delete(conversationId);
        return true;
      }
      if (Object.isUndefined(kept) || !Object.isNull(kept) && !await this.saveJoined(draft, kept)) {
        this.keep(draft);
        return false;
      }
      this.unreadable.delete(conversationId);
      if (!Object.isNull(kept))
        return true;
    }
    try {
      if (await this.saveDraft(draft))
        return true;
    }
    catch (error) {
      if (!(error instanceof DraftStaleException))
        throw error;
      this.yieldTo(conversationId);
      return true;
    }
    this.keep(draft);
    return false;
  }

  private async readAgain(conversationId: string): Promise<Draft | null | undefined> {
    let kept: Draft | null;
    try {
      kept = await this.store.readDraft(conversationId);
    }
    catch (error) {
      if (!ComposerDraftService.isReadFailure(error))
        throw error;
      return undefined;
    }
    if (Object.isNull(kept))
      this.revisions.delete(conversationId);
    else
      this.revisions.set(conversationId, kept.revision);
    return kept;
  }

  private async saveJoined(typed: ComposerDraft, kept: Draft | null): Promise<boolean> {
    try {
      if (!await this.saveDraft(Object.isNull(kept) ? typed : typed.after(ComposerDraft.of(kept))))
        return false;
    }
    catch (error) {
      if (!(error instanceof DraftStaleException))
        throw error;
      return false;
    }
    this.yieldTo(typed.conversationId);
    return true;
  }

  private async saveDraft(draft: ComposerDraft): Promise<boolean> {
    const prepared: MessageAttachment[] = [];
    const grant = (file: File): Promise<string> => this.store.grantFile(file);
    let saved: Draft | null;
    try {
      saved = await this.store.saveDraft(draft.conversationId, () => draft.toParams(async attachment => {
        if (attachment.isSaved)
          return attachment.toInput(grant);
        const file = await this.store.prepareAttachment(await attachment.toInput(grant));
        prepared.push(file);
        return new AttachmentInput(file.name, file.mediaType, null, file.path);
      }, this.revisions.get(draft.conversationId) ?? 0));
    }
    finally {
      for (const file of prepared)
        await this.store.discardAttachment(file);
    }
    if (Object.isNull(saved))
      return this.store.isDeleted(draft.conversationId);
    this.revisions.set(draft.conversationId, saved.revision);
    draft.attachments.forEach((t, index) => {
      const attachment = saved.attachments.at(index);
      if (!Object.isUndefined(attachment))
        t.markSaved(attachment);
    });
    return true;
  }

  private handOver(typed: ComposerDraft, earlier: ComposerDraft | undefined): void {
    this.handedOver.set(typed.conversationId, Object.isUndefined(earlier) || typed === earlier ? typed : typed.after(earlier));
  }

  private keep(draft: ComposerDraft): void {
    if (!this.pending.has(draft.conversationId))
      this.pending.set(draft.conversationId, draft);
  }

  private yieldTo(conversationId: string): void {
    this.revisions.delete(conversationId);
    this.arrive(conversationId);
    this.pending.delete(conversationId);
    for (const watcher of this.staleWatchers)
      watcher(conversationId);
  }

  private arrive(conversationId: string): void {
    this.arrivals.set(conversationId, this.arrivalsOf(conversationId) + 1);
  }

  private static isReadFailure(error: unknown): error is RuntimeRequestException | JsonException {
    return error instanceof RuntimeRequestException || error instanceof JsonException;
  }
}
