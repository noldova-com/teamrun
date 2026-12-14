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
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { AttachmentInput, type Draft, type MessageAttachment, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { DraftNotSavedException } from "../exceptions/draft-not-saved.exception";
import { DraftUnreadableException } from "../exceptions/draft-unreadable.exception";
import { DraftStaleException } from "../exceptions/draft-stale.exception";
import type { IComposerDrafts } from "../interfaces/i-composer-drafts";
import type { ILeftoverDrafts } from "../interfaces/i-leftover-drafts";
import type { ComposerAttachment } from "../models/composer-attachment";
import { ComposerDraft } from "../models/composer-draft";
import { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";
import { DraftRecovery } from "./draft-recovery";

@Injectable()
export class ComposerDraftService implements IComposerDrafts, ILeftoverDrafts {
  public static readonly interval: InjectionToken<number> = new InjectionToken<number>(Resources.draftSaveIntervalToken,
    { providedIn: "root", factory: () => Resources.draftSaveInterval });

  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly recovery: DraftRecovery = DraftRecovery.of(inject(WindowPartTokens.context));
  private readonly saveInterval: number = inject(ComposerDraftService.interval);
  private readonly revisions: Map<string, number> = new Map();
  private readonly unread: Set<string> = new Set();
  private readonly unreadable: Set<string> = new Set();
  private readonly arrivals: Map<string, number> = new Map();
  private readonly unseen: Map<string, ComposerDraft> = new Map();
  private readonly latest: Map<string, ComposerDraft> = new Map();
  private readonly foundWatchers: Set<(draft: Draft) => void> = new Set();
  private readonly pending: Map<string, ComposerDraft> = new Map();
  private readonly handedOver: Map<string, ComposerDraft> = new Map();
  private cancelSave: (() => void) | null = null;
  private isClosed: boolean = false;
  private writing: Promise<boolean> = Promise.resolve(true);

  public get isHolding(): boolean {
    return this.pending.size > 0 || this.handedOver.size > 0;
  }

  public async restore(conversationId: string): Promise<Draft | null> {
    this.unread.add(conversationId);
    let draft: Draft | null;
    try {
      await this.recovery.flushAsync();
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
    const typed = this.unseen.delete(conversationId) ? this.pending.get(conversationId) : undefined;
    if (!Object.isUndefined(typed)) {
      this.forget(conversationId);
      this.join(typed);
    }
    return draft;
  }

  public onStale(watcher: (conversationId: string) => void): () => void {
    return this.recovery.onChanged(watcher);
  }

  public onFound(watcher: (draft: Draft) => void): () => void {
    this.foundWatchers.add(watcher);
    return () => void this.foundWatchers.delete(watcher);
  }

  public see(conversationId: string): boolean {
    const isUnseen = this.unseen.delete(conversationId);
    if (isUnseen)
      this.forget(conversationId);
    return isUnseen;
  }

  public schedule(draft: ComposerDraft): void {
    if (!this.unread.has(draft.conversationId))
      this.queue(draft);
  }

  public join(typed: ComposerDraft): void {
    if (!this.resume(typed)) {
      this.handOver(typed, this.handedOver.get(typed.conversationId));
      this.hold();
    }
    void this.flush();
  }

  public resume(typed: ComposerDraft): boolean {
    const isUnseen = this.unseen.has(typed.conversationId);
    if (isUnseen)
      this.queue(typed);
    return isUnseen;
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

  public close(): void {
    this.isClosed = true;
    this.hold();
  }

  public drop(conversationId: string): void {
    this.handedOver.delete(conversationId);
    this.unseen.delete(conversationId);
    this.forget(conversationId);
  }

  public arrivalsOf(conversationId: string): number {
    return this.arrivals.get(conversationId) ?? 0;
  }

  public async discard(conversationId: string, arrivals: number = this.arrivalsOf(conversationId)): Promise<void> {
    this.forget(conversationId);
    if (this.unseen.has(conversationId)) {
      this.queue(new ComposerDraft(conversationId, String.empty, []));
      return;
    }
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
    if (Object.isUndefined(typed))
      return true;
    const earlier = Object.isNull(kept) ? new ComposerDraft(conversationId, String.empty, []) : ComposerDraft.of(kept);
    if (String.isNullOrWhitespace(typed.text) && earlier.attachments.length >= ProtocolResources.maximumAttachments)
      return true;
    this.handedOver.delete(conversationId);
    const joined = typed.after(earlier);
    if (!await this.saveJoined(joined.fitting, kept?.revision ?? 0)) {
      this.handOver(this.handedOver.get(conversationId) ?? typed, typed);
      return false;
    }
    this.keepLeftOut(conversationId, joined.leftOut);
    return true;
  }

  private async write(draft: ComposerDraft): Promise<boolean> {
    const conversationId = draft.conversationId;
    if (this.unreadable.has(conversationId) && !await this.find(conversationId)) {
      if (this.store.isDeleted(conversationId)) {
        this.unreadable.delete(conversationId);
        return true;
      }
      this.keep(draft);
      return false;
    }
    const unseen = this.unseen.get(conversationId);
    const whole = Object.isUndefined(unseen) ? draft : draft.after(unseen);
    try {
      if (await this.saveDraft(whole.fitting)) {
        if (this.unseen.has(conversationId))
          this.keepLeftOut(conversationId, whole.leftOut);
        return true;
      }
    }
    catch (error) {
      if (!(error instanceof DraftStaleException))
        throw error;
      if (Object.isUndefined(unseen)) {
        this.yieldTo(conversationId);
        return true;
      }
      this.unseen.delete(conversationId);
      this.unreadable.add(conversationId);
    }
    this.keep(draft);
    return false;
  }

  private async find(conversationId: string): Promise<boolean> {
    const kept = await this.readAgain(conversationId);
    if (Object.isUndefined(kept))
      return false;
    this.unreadable.delete(conversationId);
    if (Object.isNull(kept)) {
      this.revisions.delete(conversationId);
      return true;
    }
    this.revisions.set(conversationId, kept.revision);
    this.unseen.set(conversationId, ComposerDraft.of(kept));
    this.arrive(conversationId);
    for (const watcher of this.foundWatchers)
      watcher(kept);
    return true;
  }

  private async readAgain(conversationId: string): Promise<Draft | null | undefined> {
    try {
      return await this.store.readDraft(conversationId);
    }
    catch (error) {
      if (!ComposerDraftService.isReadFailure(error))
        throw error;
      return undefined;
    }
  }

  private async saveJoined(joined: ComposerDraft, revision: number): Promise<boolean> {
    try {
      if (!await this.saveDraft(joined, revision))
        return false;
    }
    catch (error) {
      if (!(error instanceof DraftStaleException))
        throw error;
      return false;
    }
    this.yieldTo(joined.conversationId);
    return true;
  }

  private async saveDraft(draft: ComposerDraft, revision: number = this.revisions.get(draft.conversationId) ?? 0): Promise<boolean> {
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
      }, revision));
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

  private keepLeftOut(conversationId: string, files: readonly ComposerAttachment[]): void {
    const held = this.handedOver.get(conversationId);
    const added = files.filter(t => held?.attachments.includes(t) !== true);
    if (added.length === 0)
      return;
    this.handOver(new ComposerDraft(conversationId, String.empty, added), held);
    this.store.tellFilesLeftOut(conversationId, added.map(t => t.name));
  }

  private queue(draft: ComposerDraft): void {
    this.pending.set(draft.conversationId, draft);
    this.latest.set(draft.conversationId, draft);
    this.cancelSave ??= this.clock.after(this.saveInterval, () => void this.flush());
    this.hold();
  }

  private hold(): void {
    if (this.isClosed)
      this.recovery.keep(this);
  }

  private keep(draft: ComposerDraft): void {
    if (this.latest.get(draft.conversationId) === draft)
      this.pending.set(draft.conversationId, draft);
  }

  private forget(conversationId: string): void {
    this.pending.delete(conversationId);
    this.latest.delete(conversationId);
  }

  private yieldTo(conversationId: string): void {
    this.revisions.delete(conversationId);
    this.arrive(conversationId);
    this.forget(conversationId);
    this.recovery.announce(conversationId);
  }

  private arrive(conversationId: string): void {
    this.arrivals.set(conversationId, this.arrivalsOf(conversationId) + 1);
  }

  private static isReadFailure(error: unknown): error is RuntimeRequestException | JsonException {
    return error instanceof RuntimeRequestException || error instanceof JsonException;
  }
}
