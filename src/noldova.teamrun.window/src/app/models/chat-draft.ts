/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import type { KeptText } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { AttachmentInput, type Draft, DraftDiscardParams, type DraftState, type MessageAttachment } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { DraftStaleException } from "../exceptions/draft-stale.exception";
import { DraftUnreadableException } from "../exceptions/draft-unreadable.exception";
import type { IDraftView } from "../interfaces/i-draft-view";
import type { ChatStoreService } from "../services/chat-store.service";
import type { ClockService } from "../services/clock.service";
import type { ComposerAttachment } from "./composer-attachment";
import { ComposerDraft } from "./composer-draft";
import { DraftTab } from "./draft-tab";
import { KeptMessage } from "./kept-message";
import { UnansweredWrite } from "./unanswered-write";

export class ChatDraft {
  private readonly store: ChatStoreService;
  private readonly clock: ClockService;
  private readonly saveInterval: number;
  private readonly registerUnsaved: (read: ((name: string) => KeptText) | null) => () => void;
  private readonly forgetKept: (keys: readonly string[]) => void;
  private readonly settled: () => void;
  private readonly waitForFlags: () => Promise<void>;
  private readonly tabs: Set<DraftTab> = new Set();
  private readonly edits: Set<Promise<void>> = new Set();
  private readonly key: string = crypto.randomUUID();
  private content: ComposerDraft;
  private stored: ComposerDraft;
  private unanswered: UnansweredWrite | null = null;
  private told: ComposerDraft | null = null;
  private restoring: readonly KeptMessage[] = [];
  private restored: readonly KeptMessage[] = [];
  private origin: ComposerDraft;
  private failure: string | null = null;
  private revision: number = 0;
  private isRead: boolean = false;
  private reads: number = 0;
  private steps: number = 0;
  private writes: number = 0;
  private closings: number = 0;
  private work: Promise<void> = Promise.resolve();
  private queuedWrite: Promise<void> | null = null;
  private cancelSave: (() => void) | null = null;
  private releaseText: (() => void) | null = null;
  private releaseUnkept: (() => void) | null = null;

  public readonly conversationId: string;

  public constructor(conversationId: string, store: ChatStoreService, clock: ClockService, saveInterval: number, registerUnsaved: (read: ((name: string) => KeptText) | null) => () => void,
    forgetKept: (keys: readonly string[]) => void, settled: () => void, waitForFlags: () => Promise<void>) {
    this.conversationId = conversationId;
    this.store = store;
    this.clock = clock;
    this.saveInterval = saveInterval;
    this.registerUnsaved = registerUnsaved;
    this.forgetKept = forgetKept;
    this.settled = settled;
    this.waitForFlags = waitForFlags;
    this.content = this.empty();
    this.stored = this.content;
    this.origin = this.content;
  }

  public get isReading(): boolean {
    return this.reads > 0;
  }

  private get full(): ComposerDraft {
    let full = this.content;
    for (const tab of this.tabs)
      full = tab.own?.below(full) ?? full;
    return full;
  }

  public get holdsUnsaved(): boolean {
    return this.holdsUnsavedText || this.writes > 0;
  }

  private get holdsUnsavedText(): boolean {
    return this.isUnsaved && !this.full.isEmpty || this.edits.size > 0;
  }

  private get views(): readonly IDraftView[] {
    return [...this.tabs].filter(t => !t.isReleased).map(t => t.view);
  }

  public get isTold(): boolean {
    return !Object.isNull(this.told) && this.full.isSame(this.told);
  }

  public get reason(): string {
    return this.failure ?? (this.isReading ? Resources.draftStillLoading : Resources.draftStillSaving);
  }

  private get isUnsaved(): boolean {
    return !Object.isNull(this.unanswered) || !this.full.isSame(this.stored);
  }

  public open(view: IDraftView): DraftTab {
    if (this.steps === 0 && this.tabs.size === 0 && !this.isUnsaved) {
      this.clear();
      this.isRead = false;
    }
    const tab = new DraftTab(this, view, this.content);
    this.tabs.add(tab);
    if (!this.isRead)
      tab.ready = this.read();
    return tab;
  }

  public edit(tab: DraftTab, draft: ComposerDraft): void {
    if (Object.isNull(tab.own)) {
      this.content = tab.shown === this.content ? draft : this.content.merged(tab.shown, draft);
      this.show(tab);
    }
    else
      tab.own = draft;
    tab.shown = draft;
    this.changed();
  }

  public take(tab: DraftTab): ComposerDraft {
    const own = tab.own;
    tab.own = null;
    if (!Object.isNull(own))
      this.add(own, tab);
    tab.shown = this.content;
    return this.content;
  }

  public startSending(tab: DraftTab): void {
    if (Object.isNull(tab.own)) {
      tab.own = tab.shown;
      this.content = this.content.merged(tab.shown, this.empty());
    }
    tab.isSending = true;
    this.show(tab);
  }

  public endSending(tab: DraftTab, isSent: boolean): void {
    tab.isSending = false;
    if (isSent) {
      tab.own?.dispose();
      tab.own = null;
      this.changed();
    }
    if (tab.isReleased)
      this.remove(tab);
  }

  public release(tab: DraftTab): void {
    tab.isReleased = true;
    if (!tab.isSending)
      this.remove(tab);
    if ([...this.tabs].every(t => t.isReleased))
      this.full.dispose();
    void this.save();
  }

  public append(draft: ComposerDraft): void {
    this.add(draft, null);
    this.changed();
    void this.flush();
  }

  public async restoreAsync(kept: readonly KeptMessage[]): Promise<void> {
    await this.enqueue(() => {
      this.restoring = [...kept];
      this.isRead = false;
      return this.findAsync();
    });
    await this.flush();
  }

  public forget(): void {
    this.clear();
    this.restored = [...this.restored, ...this.restoring];
    this.restoring = [];
    for (const tab of this.tabs)
      tab.own = null;
    this.cancel();
    this.settle();
  }

  public startClosing(): void {
    this.closings++;
  }

  public watchEdit(edited: ComposerDraft, saving: Promise<boolean>, isLeft: () => boolean): void {
    const watched = saving.then(saved => {
      this.edits.delete(watched);
      if (!saved && isLeft())
        this.append(edited);
      this.settle();
    });
    this.edits.add(watched);
    this.reportUnsaved();
  }

  public async close(): Promise<boolean> {
    for (const view of this.views)
      view.leaveEdit();
    await Promise.all(this.edits);
    if (this.writes > 0)
      await this.work;
    for (const view of this.views)
      view.leaveEdit();
    return this.save();
  }

  public endClosing(): void {
    this.closings--;
  }

  public tell(): void {
    this.told = this.full;
    this.store.dismissDraftNotSaved(this.conversationId);
  }

  public async flush(): Promise<boolean> {
    this.cancel();
    this.queuedWrite ??= this.enqueue(() => {
      this.queuedWrite = null;
      return this.writeAsync();
    });
    await this.queuedWrite;
    return !this.isUnsaved;
  }

  public async save(): Promise<boolean> {
    let tried: ComposerDraft | null = null;
    let revision = this.revision;
    while (this.isUnsaved && (Object.isNull(tried) || !this.full.isSame(tried) || Object.isNull(this.unanswered) && this.revision !== revision)) {
      tried = this.full;
      revision = this.revision;
      try {
        await this.flush();
      }
      catch (error) {
        this.failure = String(error);
        throw error;
      }
    }
    return !this.isUnsaved;
  }

  private read(): Promise<void> {
    this.reads++;
    return this.enqueue(async () => {
      try {
        if (!this.isRead)
          await this.readAsync();
      }
      finally {
        this.reads--;
        if (this.isUnsaved)
          this.schedule();
        this.show(null);
      }
    });
  }

  private async readAsync(): Promise<void> {
    let state: DraftState;
    try {
      state = await this.store.readDraft(this.conversationId, this.unanswered?.id ?? null);
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        throw new DraftUnreadableException(this.conversationId, error);
      throw error;
    }
    const found = Object.isNull(state.draft) ? this.empty() : ComposerDraft.from(state.draft);
    if ([found, ...this.restoring].some(t => t.answeredFlagIds.length > 0))
      await this.waitForFlags();
    if (!Object.isNull(this.unanswered) && this.unanswered.id === state.lastWrite?.id)
      this.keepLanded(this.unanswered.draft, state.lastWrite.attachments, found);
    this.unanswered = null;
    this.isRead = true;
    this.revision = state.revision;
    for (const tab of this.tabs)
      tab.missing = state.draft?.missing ?? [];
    const before = this.restored.length > 0 ? this.origin : this.stored;
    this.restored = [...this.restored, ...this.restoring];
    this.restoring = [];
    this.origin = this.restored.reduce((draft, kept) => kept.on(draft, state), found);
    const merged = this.origin.merged(before, this.content);
    for (const attachment of this.content.attachments)
      if (!merged.attachments.includes(attachment))
        attachment.dispose();
    const isTold = this.isTold;
    this.stored = found;
    this.content = merged;
    if (isTold)
      this.told = this.full;
  }

  private async writeAsync(): Promise<void> {
    if (!this.isUnsaved)
      return;
    this.failure = null;
    if (!Object.isNull(this.unanswered))
      this.isRead = false;
    if (!this.isRead)
      await this.findAsync();
    if (!this.isRead || !this.isUnsaved)
      return;
    this.cancel();
    const draft = this.full;
    let isSaved: boolean;
    this.writes++;
    try {
      isSaved = draft.isEmpty ? await this.discardAsync() : await this.storeAsync(draft);
    }
    finally {
      this.writes--;
    }
    const isRefused = !this.isRead;
    if (isRefused)
      await this.findAsync();
    if ((isSaved || isRefused) && this.isRead && this.isUnsaved)
      this.schedule();
  }

  private async findAsync(): Promise<void> {
    try {
      await this.readAsync();
    }
    catch (error) {
      if (!(error instanceof DraftUnreadableException))
        throw error;
      this.failure = error.reason;
      if (this.store.isDeleted(this.conversationId))
        this.forget();
      return;
    }
    this.show(null);
  }

  private async discardAsync(): Promise<boolean> {
    const write = this.store.createDraftWriteId();
    this.unanswered = new UnansweredWrite(write.id, this.empty());
    let state: DraftState | null;
    try {
      state = await this.store.discardDraft(new DraftDiscardParams(this.conversationId, this.revision, write));
    }
    catch (error) {
      return this.refuse(error);
    }
    if (this.store.isDeleted(this.conversationId)) {
      this.forget();
      return false;
    }
    if (Object.isNull(state))
      return false;
    this.revision = state.revision;
    this.keep(this.empty(), []);
    return true;
  }

  private async storeAsync(draft: ComposerDraft): Promise<boolean> {
    const prepared: MessageAttachment[] = [];
    const grant = (file: File): Promise<string> => this.store.grantFile(file);
    const write = this.store.createDraftWriteId();
    let saved: Draft | null;
    try {
      saved = await this.store.saveDraft(async () => {
        const params = await draft.toParams(async attachment => {
          if (attachment.isSaved)
            return attachment.toInput(grant);
          const file = await this.store.prepareAttachment(await attachment.toInput(grant));
          prepared.push(file);
          return new AttachmentInput(file.name, file.mediaType, null, file.path);
        }, this.revision, write);
        this.unanswered = new UnansweredWrite(write.id, draft);
        return params;
      }, t => this.fail(t));
    }
    catch (error) {
      return this.refuse(error);
    }
    finally {
      for (const file of prepared)
        await this.store.discardAttachment(file);
    }
    if (this.store.isDeleted(this.conversationId)) {
      this.forget();
      return false;
    }
    if (Object.isNull(saved))
      return false;
    this.revision = saved.revision;
    this.keep(draft, saved.attachments);
    return true;
  }

  private refuse(error: unknown): boolean {
    if (!(error instanceof DraftStaleException))
      throw error;
    this.unanswered = null;
    this.isRead = false;
    return false;
  }

  private fail(reason: string): void {
    this.failure = reason;
    if (this.closings === 0 && !this.isTold)
      this.store.reportDraftNotSaved(this.conversationId, reason);
  }

  private keepLanded(draft: ComposerDraft, files: readonly MessageAttachment[], found: ComposerDraft): void {
    const attachments: ComposerAttachment[] = [];
    const kept: MessageAttachment[] = [];
    for (const [index, file] of files.entries())
      for (const attachment of draft.attachments.slice(index, index + 1))
        if (attachment.isSaved || found.attachments.some(t => t.savedPath === file.path)) {
          attachments.push(attachment);
          kept.push(file);
        }
    this.keep(new ComposerDraft(this.conversationId, draft.text, attachments, draft.answeredFlagIds), kept);
  }

  private keep(draft: ComposerDraft, files: readonly MessageAttachment[]): void {
    this.unanswered = null;
    this.forgetRestored();
    this.stored = draft;
    this.told = null;
    for (const [index, attachment] of draft.attachments.entries()) {
      const file = files.at(index);
      if (!Object.isUndefined(file))
        attachment.markSaved(file);
    }
  }

  private add(draft: ComposerDraft, source: DraftTab | null): void {
    this.content = draft.below(this.content);
    this.show(source);
  }

  private remove(tab: DraftTab): void {
    this.take(tab);
    this.tabs.delete(tab);
    this.settle();
  }

  private show(source: DraftTab | null): void {
    for (const tab of this.tabs)
      if (tab !== source && !tab.isReleased)
        tab.view.show();
  }

  private changed(): void {
    this.reportUnsaved();
    if (this.isReading || !this.isUnsaved)
      return;
    if (this.full.isEmpty)
      void this.flush();
    else
      this.schedule();
  }

  private schedule(): void {
    this.cancelSave ??= this.clock.after(this.saveInterval, () => void this.flush());
  }

  private cancel(): void {
    this.cancelSave?.();
    this.cancelSave = null;
  }

  private enqueue(step: () => Promise<void>): Promise<void> {
    this.steps++;
    const done = this.work.then(step).finally(() => {
      this.steps--;
      this.settle();
    });
    this.work = done.catch(() => undefined);
    return done;
  }

  private reportUnsaved(): void {
    const holdsText = this.isUnsaved && !String.isNullOrWhitespace(this.full.text);
    const holdsUnkept = this.holdsUnsavedText && (!holdsText || this.edits.size > 0);
    if (holdsText)
      this.releaseText ??= this.registerUnsaved(t => this.toKept(t));
    if (holdsUnkept)
      this.releaseUnkept ??= this.registerUnsaved(null);
    if (!holdsText) {
      this.releaseText?.();
      this.releaseText = null;
    }
    if (!holdsUnkept) {
      this.releaseUnkept?.();
      this.releaseUnkept = null;
    }
    if (!this.isUnsaved)
      this.forgetRestored();
  }

  private forgetRestored(): void {
    const keys = this.restored.flatMap(t => t.keys);
    this.restored = [];
    if (keys.length > 0)
      this.forgetKept(keys);
  }

  private toKept(name: string): KeptText {
    const draft = this.full;
    return new KeptMessage(this.key, this.conversationId, draft.text, this.revision, this.unanswered?.id ?? null, this.restored.flatMap(t => t.keys),
      draft.answeredFlagIds)
      .toKept(name, draft.attachments.some(t => !t.isSaved));
  }

  private settle(): void {
    this.reportUnsaved();
    if (this.steps === 0 && this.tabs.size === 0 && this.edits.size === 0 && this.restoring.length === 0 && !this.isUnsaved)
      this.settled();
  }

  private clear(): void {
    this.content = this.empty();
    this.stored = this.content;
    this.unanswered = null;
    this.told = null;
    this.failure = null;
    this.revision = 0;
  }

  private empty(): ComposerDraft {
    return new ComposerDraft(this.conversationId, String.empty, []);
  }
}
