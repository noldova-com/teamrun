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
import { ChatAction } from "../enums/chat-action";
import { DraftStaleException } from "../exceptions/draft-stale.exception";
import { DraftUnreadableException } from "../exceptions/draft-unreadable.exception";
import type { IDraftView } from "../interfaces/i-draft-view";
import type { ChatStoreService } from "../services/chat-store.service";
import type { ClockService } from "../services/clock.service";
import { ComposerDraft } from "./composer-draft";
import { DraftTab } from "./draft-tab";

export class ChatDraft {
  private readonly store: ChatStoreService;
  private readonly clock: ClockService;
  private readonly saveInterval: number;
  private readonly settled: () => void;
  private readonly tabs: Set<DraftTab> = new Set();
  private content: ComposerDraft;
  private stored: ComposerDraft;
  private unanswered: ComposerDraft | null = null;
  private revision: number | null = null;
  private isRead: boolean = false;
  private reads: number = 0;
  private steps: number = 0;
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

  public get holdsEdit(): boolean {
    return [...this.tabs].some(t => !t.isReleased && t.view.holdsEdit());
  }

  public get holdsUnsaved(): boolean {
    return this.isUnsaved && !this.full.isEmpty;
  }

  private get isUnsaved(): boolean {
    return !this.full.isSame(this.stored);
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

  public discard(): void {
    for (const tab of this.tabs)
      tab.own = null;
    this.content = this.stored;
    this.cancel();
    this.show(null);
    this.settle();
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
      await this.flush();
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

  private async readAsync(): Promise<boolean> {
    let draft: Draft | null;
    try {
      draft = await this.store.readDraft(this.conversationId);
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        throw new DraftUnreadableException(this.conversationId, error);
      throw error;
    }
    const unanswered = this.unanswered;
    this.unanswered = null;
    this.isRead = true;
    this.revision = draft?.revision ?? null;
    for (const tab of this.tabs)
      tab.missing = draft?.missing ?? [];
    if (!Object.isNull(unanswered) && draft?.text === unanswered.text) {
      this.keep(unanswered, draft);
      return false;
    }
    const found = Object.isNull(draft) ? this.empty() : ComposerDraft.from(draft);
    const merged = found.merged(this.stored, this.content);
    for (const attachment of this.content.attachments)
      if (!merged.attachments.includes(attachment))
        attachment.dispose();
    const isChanged = !merged.isSame(this.content);
    this.stored = found;
    this.content = merged;
    return isChanged;
  }

  private async writeAsync(): Promise<void> {
    if (!this.isUnsaved)
      return;
    if (!this.isRead)
      await this.findAsync();
    if (!this.isRead || !this.isUnsaved)
      return;
    this.cancel();
    const draft = this.full;
    const isSaved = draft.isEmpty ? await this.discardAsync() : await this.storeAsync(draft);
    const isRefused = !this.isRead;
    if (isRefused && await this.findAsync())
      this.store.reportNotice(ChatAction.SaveDraft, this.conversationId, Resources.draftMerged, this.conversationId, Resources.draftMergedTitle);
    if ((isSaved || isRefused) && this.isRead && this.isUnsaved)
      this.schedule();
  }

  private async findAsync(): Promise<boolean> {
    let isChanged: boolean;
    try {
      isChanged = await this.readAsync();
    }
    catch (error) {
      if (!(error instanceof DraftUnreadableException))
        throw error;
      if (this.store.isDeleted(this.conversationId))
        this.forget();
      return false;
    }
    this.show(null);
    return isChanged;
  }

  private async discardAsync(): Promise<boolean> {
    if (!Object.isNull(this.revision) && !await this.store.discardDraft(this.conversationId, this.revision))
      return false;
    this.revision = null;
    this.stored = this.empty();
    return true;
  }

  private async storeAsync(draft: ComposerDraft): Promise<boolean> {
    const prepared: MessageAttachment[] = [];
    const grant = (file: File): Promise<string> => this.store.grantFile(file);
    let saved: Draft | null;
    try {
      saved = await this.store.saveDraft(this.conversationId, () => draft.toParams(async attachment => {
        if (attachment.isSaved)
          return attachment.toInput(grant);
        const file = await this.store.prepareAttachment(await attachment.toInput(grant));
        prepared.push(file);
        return new AttachmentInput(file.name, file.mediaType, null, file.path);
      }, this.revision ?? 0));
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
      this.unanswered = draft;
      return false;
    }
    this.unanswered = null;
    this.revision = saved.revision;
    this.keep(draft, saved);
    return true;
  }

  private keep(draft: ComposerDraft, saved: Draft): void {
    this.stored = draft;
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
    if (this.steps === 0 && this.tabs.size === 0 && !this.isUnsaved)
      this.settled();
  }

  private clear(): void {
    this.content = this.empty();
    this.stored = this.content;
    this.unanswered = null;
    this.revision = null;
  }

  private empty(): ComposerDraft {
    return new ComposerDraft(this.conversationId, String.empty, []);
  }
}
