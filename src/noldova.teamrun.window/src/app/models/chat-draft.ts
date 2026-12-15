/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { AttachmentInput, type Draft, type MessageAttachment } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { DraftStaleException } from "../exceptions/draft-stale.exception";
import { DraftUnreadableException } from "../exceptions/draft-unreadable.exception";
import type { IDraftView } from "../interfaces/i-draft-view";
import type { ChatStoreService } from "../services/chat-store.service";
import type { ClockService } from "../services/clock.service";
import { ComposerDraft } from "./composer-draft";
import { DraftTab } from "./draft-tab";
import { PickedAttachment } from "./picked-attachment";

export class ChatDraft {
  private readonly store: ChatStoreService;
  private readonly clock: ClockService;
  private readonly saveInterval: number;
  private readonly settled: () => void;
  private readonly tabs: Set<DraftTab> = new Set();
  private readonly edits: Set<Promise<void>> = new Set();
  private content: ComposerDraft;
  private stored: ComposerDraft;
  private unanswered: ComposerDraft[] = [];
  private told: ComposerDraft | null = null;
  private failure: string | null = null;
  private revision: number | null = null;
  private isRead: boolean = false;
  private reads: number = 0;
  private steps: number = 0;
  private writes: number = 0;
  private closings: number = 0;
  private work: Promise<void> = Promise.resolve();
  private queuedWrite: Promise<void> | null = null;
  private cancelSave: (() => void) | null = null;

  public readonly conversationId: string;

  public constructor(conversationId: string, store: ChatStoreService, clock: ClockService, saveInterval: number, settled: () => void) {
    this.conversationId = conversationId;
    this.store = store;
    this.clock = clock;
    this.saveInterval = saveInterval;
    this.settled = settled;
    this.content = this.empty();
    this.stored = this.content;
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
    return this.isUnsaved && !this.full.isEmpty || this.edits.size > 0 || this.writes > 0;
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
    return this.unanswered.length > 0 || !this.full.isSame(this.stored);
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

  public forget(): void {
    this.clear();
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
    while (this.isUnsaved && (Object.isNull(tried) || !this.full.isSame(tried) || this.revision !== revision)) {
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
    let draft: Draft | null;
    try {
      draft = await this.store.readDraft(this.conversationId);
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        throw new DraftUnreadableException(this.conversationId, error);
      throw error;
    }
    if (!Object.isNull(draft))
      await this.recognizeAsync(draft);
    const unanswered = this.unanswered;
    this.unanswered = [];
    this.isRead = true;
    this.revision = draft?.revision ?? null;
    for (const tab of this.tabs)
      tab.missing = draft?.missing ?? [];
    const found = Object.isNull(draft) ? this.empty() : ComposerDraft.from(draft);
    const lost = unanswered.findLast(t => t.isSavedAs(found));
    if (!Object.isUndefined(lost)) {
      this.stored = lost;
      this.told = null;
      return;
    }
    const files = [...this.stored.attachments, ...unanswered.flatMap(t => t.attachments).filter(t => found.attachments.some(u => u.savedPath === t.savedPath))];
    const text = unanswered.some(t => t.text === found.text) ? found.text : this.stored.text;
    let merged = found.merged(new ComposerDraft(this.conversationId, text, files), this.content);
    if (unanswered.length > 0 && !merged.holdsLinesOf(this.content))
      merged = found.merged(new ComposerDraft(this.conversationId, String.empty, files), this.content);
    for (const attachment of this.content.attachments)
      if (!merged.attachments.includes(attachment))
        attachment.dispose();
    const isTold = this.isTold;
    this.stored = found;
    this.content = merged;
    if (isTold)
      this.told = this.full;
  }

  private async recognizeAsync(draft: Draft): Promise<void> {
    const known = new Set([this.stored, ...this.unanswered].flatMap(t => t.attachments.map(u => u.savedPath)));
    for (const file of draft.attachments.filter(t => !known.has(t.path)))
      for (const attachment of this.unanswered.flatMap(t => t.attachments))
        if (attachment instanceof PickedAttachment && !attachment.isSaved && await this.isSameFileAsync(attachment, file)) {
          attachment.markSaved(file);
          break;
        }
  }

  private isSameFileAsync(attachment: PickedAttachment, file: MessageAttachment): Promise<boolean> {
    if (attachment.name !== file.name || attachment.size !== file.size)
      return Promise.resolve(false);
    return this.store.readAttachment(this.conversationId, file.path).then(t => attachment.holdsAsync(t)).catch(() => false);
  }

  private async writeAsync(): Promise<void> {
    if (!this.isUnsaved)
      return;
    this.failure = null;
    if (this.full.isEmpty && this.unanswered.some(t => !t.isEmpty))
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
    if (!Object.isNull(this.revision) && !await this.store.discardDraft(this.conversationId, this.revision)) {
      this.remember(this.empty());
      return false;
    }
    this.unanswered = [];
    this.revision = null;
    this.stored = this.empty();
    return true;
  }

  private async storeAsync(draft: ComposerDraft): Promise<boolean> {
    const prepared: MessageAttachment[] = [];
    const grant = (file: File): Promise<string> => this.store.grantFile(file);
    let saved: Draft | null;
    try {
      saved = await this.store.saveDraft(() => draft.toParams(async attachment => {
        if (attachment.isSaved)
          return attachment.toInput(grant);
        const file = await this.store.prepareAttachment(await attachment.toInput(grant));
        prepared.push(file);
        return new AttachmentInput(file.name, file.mediaType, null, file.path);
      }, this.revision ?? 0), t => this.fail(t));
    }
    catch (error) {
      if (!(error instanceof DraftStaleException))
        throw error;
      this.isRead = false;
      return false;
    }
    finally {
      for (const file of prepared)
        await this.store.discardAttachment(file);
    }
    if (this.store.isDeleted(this.conversationId)) {
      this.forget();
      return false;
    }
    if (Object.isNull(saved)) {
      this.remember(draft);
      return false;
    }
    this.unanswered = [];
    this.revision = saved.revision;
    this.keep(draft, saved);
    return true;
  }

  private remember(draft: ComposerDraft): void {
    if (!this.unanswered.some(t => t.isSame(draft)))
      this.unanswered.push(draft);
  }

  private fail(reason: string): void {
    this.failure = reason;
    if (this.closings === 0 && !this.isTold)
      this.store.reportDraftNotSaved(this.conversationId, reason);
  }

  private keep(draft: ComposerDraft, saved: Draft): void {
    this.stored = draft;
    this.told = null;
    for (const [index, attachment] of draft.attachments.entries()) {
      const file = saved.attachments.at(index);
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

  private settle(): void {
    if (this.steps === 0 && this.tabs.size === 0 && this.edits.size === 0 && !this.isUnsaved)
      this.settled();
  }

  private clear(): void {
    this.content = this.empty();
    this.stored = this.content;
    this.unanswered = [];
    this.told = null;
    this.failure = null;
    this.revision = null;
  }

  private empty(): ComposerDraft {
    return new ComposerDraft(this.conversationId, String.empty, []);
  }
}
