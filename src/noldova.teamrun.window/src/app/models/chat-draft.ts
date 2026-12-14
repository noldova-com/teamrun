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

import { DraftStaleException } from "../exceptions/draft-stale.exception";
import { DraftUnreadableException } from "../exceptions/draft-unreadable.exception";
import type { IDraftView } from "../interfaces/i-draft-view";
import type { ChatStoreService } from "../services/chat-store.service";
import type { ClockService } from "../services/clock.service";
import { ComposerDraft } from "./composer-draft";
import { DraftTab } from "./draft-tab";

export class ChatDraft {
  private readonly conversationId: string;
  private readonly store: ChatStoreService;
  private readonly clock: ClockService;
  private readonly saveInterval: number;
  private readonly settled: () => void;
  private readonly tabs: Set<DraftTab> = new Set();
  private content: ComposerDraft;
  private revision: number | null = null;
  private isRead: boolean = false;
  private isUnsaved: boolean = false;
  private changes: number = 0;
  private reads: number = 0;
  private steps: number = 0;
  private work: Promise<void> = Promise.resolve();
  private queuedWrite: Promise<void> | null = null;
  private cancelSave: (() => void) | null = null;

  public constructor(conversationId: string, store: ChatStoreService, clock: ClockService, saveInterval: number, settled: () => void) {
    this.conversationId = conversationId;
    this.store = store;
    this.clock = clock;
    this.saveInterval = saveInterval;
    this.settled = settled;
    this.content = this.empty();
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

  public open(view: IDraftView): DraftTab {
    if (!this.isUnsaved && this.tabs.size === 0) {
      this.content = this.empty();
      this.revision = null;
      this.isRead = false;
    }
    const tab = new DraftTab(this, view, this.empty());
    this.tabs.add(tab);
    if (!this.isRead || this.isUnsaved)
      tab.ready = this.read();
    return tab;
  }

  public edit(tab: DraftTab, draft: ComposerDraft): void {
    if (Object.isNull(tab.own)) {
      this.content = draft;
      this.show(tab);
    }
    else
      tab.own = draft;
    this.changed();
  }

  public take(tab: DraftTab): ComposerDraft {
    const own = tab.own;
    tab.own = null;
    if (!Object.isNull(own) && !own.isEmpty) {
      this.content = own.below(this.content);
      this.show(tab);
    }
    return this.content;
  }

  public startSending(tab: DraftTab): void {
    this.hold(tab);
    tab.isSending = true;
    this.show(tab);
  }

  public endSending(tab: DraftTab, isSent: boolean): void {
    tab.isSending = false;
    if (isSent) {
      tab.own = this.empty();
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
    void this.save().catch(() => undefined);
  }

  public append(draft: ComposerDraft): void {
    this.content = draft.below(this.content);
    this.show(null);
    this.changed();
    void this.flush();
  }

  public forget(): void {
    this.content = this.empty();
    for (const tab of this.tabs)
      if (!Object.isNull(tab.own))
        tab.own = this.empty();
    this.revision = null;
    this.changes++;
    this.isUnsaved = false;
    this.cancel();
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
    let changes = this.changes - 1;
    while (this.isUnsaved && changes !== this.changes) {
      changes = this.changes;
      await this.flush();
    }
    return !this.isUnsaved || this.full.isEmpty;
  }

  private read(): Promise<void> {
    this.reads++;
    return this.enqueue(async () => {
      try {
        if (this.isRead)
          await this.writeAsync();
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
    let stored: Draft | null;
    try {
      stored = await this.store.readDraft(this.conversationId);
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        throw new DraftUnreadableException(this.conversationId, error);
      throw error;
    }
    this.isRead = true;
    this.revision = stored?.revision ?? null;
    for (const tab of this.tabs) {
      tab.missing = stored?.missing ?? [];
      if (tab.view.isBusy())
        this.hold(tab);
    }
    if (!Object.isNull(stored))
      this.content = this.content.below(ComposerDraft.from(stored));
  }

  private async writeAsync(): Promise<void> {
    if (!this.isUnsaved)
      return;
    if (!this.isRead)
      await this.findAsync();
    if (!this.isRead || !this.isUnsaved)
      return;
    this.cancel();
    const changes = this.changes;
    const draft = this.full;
    const isSaved = draft.isEmpty ? await this.discardAsync() : await this.storeAsync(draft);
    if (isSaved && changes === this.changes)
      this.isUnsaved = false;
  }

  private async findAsync(): Promise<void> {
    try {
      await this.readAsync();
    }
    catch (error) {
      if (!(error instanceof DraftUnreadableException))
        throw error;
      if (this.store.isDeleted(this.conversationId))
        this.forget();
      return;
    }
    this.show(null);
  }

  private async discardAsync(): Promise<boolean> {
    if (!Object.isNull(this.revision) && !await this.store.discardDraft(this.conversationId, this.revision))
      return false;
    this.revision = null;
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
      this.yield();
      return false;
    }
    finally {
      for (const file of prepared)
        await this.store.discardAttachment(file);
    }
    if (Object.isNull(saved)) {
      if (this.store.isDeleted(this.conversationId))
        this.forget();
      return false;
    }
    this.revision = saved.revision;
    for (const [index, attachment] of draft.attachments.entries()) {
      const file = saved.attachments.at(index);
      if (!Object.isUndefined(file))
        attachment.markSaved(file);
    }
    return true;
  }

  private yield(): void {
    const shown = [...this.tabs].filter(t => Object.isNull(t.own));
    const idle = shown.filter(t => !t.view.isBusy());
    for (const tab of shown)
      if (idle.includes(tab))
        tab.own = this.empty();
      else
        this.hold(tab);
    this.content.dispose();
    this.content = this.empty();
    this.revision = null;
    this.isRead = false;
    this.changes++;
    this.isUnsaved = !this.full.isEmpty;
    if (this.tabs.size === 0)
      return;
    const ready = this.read();
    void ready.catch(() => undefined);
    for (const tab of idle) {
      tab.ready = ready;
      tab.view.reread();
    }
  }

  private hold(tab: DraftTab): void {
    if (!Object.isNull(tab.own))
      return;
    tab.own = this.content;
    this.content = this.empty();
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
    this.changes++;
    this.isUnsaved = this.isRead || !this.full.isEmpty;
    if (this.isReading)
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

  private empty(): ComposerDraft {
    return new ComposerDraft(this.conversationId, String.empty, []);
  }
}
