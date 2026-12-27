/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, inject } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";

import { Resources } from "../../resources";
import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { IComposerDrafts } from "../interfaces/i-composer-drafts";
import type { IDraftView } from "../interfaces/i-draft-view";
import type { ComposerAttachment } from "../models/composer-attachment";
import { ComposerDraft } from "../models/composer-draft";
import { KeptDraft } from "../models/kept-draft";
import { KeptDraftEntry } from "../models/kept-draft-entry";

export class KeptComposerDraftService implements IComposerDrafts {
  public static readonly provider: FactoryProvider = {
    provide: KeptComposerDraftService,
    useFactory: (): KeptComposerDraftService => KeptComposerDraftService.of(inject(WindowPartTokens.context))
  };

  private static readonly services: WeakMap<IWindowPartContext, KeptComposerDraftService> = new WeakMap();

  private readonly attachments: Map<string, readonly ComposerAttachment[]> = new Map();
  private readonly opened: Set<KeptDraft> = new Set();
  private readonly takenOver: Set<string> = new Set();

  public static of(context: IWindowPartContext): KeptComposerDraftService {
    const found = KeptComposerDraftService.services.get(context);
    if (!Object.isUndefined(found))
      return found;
    const service = new KeptComposerDraftService();
    KeptComposerDraftService.services.set(context, service);
    return service;
  }

  public open(key: string, view: IDraftView): IComposerDraft {
    const content = this.contentOf(key);
    const missing = content.attachments.length > 0 ? [] : KeptComposerDraftService.read().get(key)?.files ?? [];
    const draft = new KeptDraft(content, t => this.keep(t), view, t => void this.opened.delete(t), missing);
    this.opened.add(draft);
    return draft;
  }

  public takeOver(organizationId: string, keys: ReadonlyMap<string, string>): void {
    if (this.takenOver.has(organizationId))
      return;
    this.takenOver.add(organizationId);
    const entries = new Map(KeptComposerDraftService.read());
    const old = [...entries].filter(([key]) => Resources.recipientsDraftKeyPattern.exec(key)?.[1] === organizationId);
    if (old.length === 0)
      return;
    for (const [key] of old)
      entries.delete(key);
    KeptComposerDraftService.write(entries);
    for (const [key, entry] of old) {
      const target = keys.get(key);
      if (!Object.isUndefined(target))
        this.add(new ComposerDraft(target, entry.text, []));
    }
  }

  private contentOf(key: string): ComposerDraft {
    return new ComposerDraft(key, KeptComposerDraftService.read().get(key)?.text ?? String.empty, this.attachments.get(key) ?? []);
  }

  private add(draft: ComposerDraft): void {
    const opened = [...this.opened].filter(t => t.take().conversationId === draft.conversationId);
    if (opened.length === 0)
      this.keep(this.contentOf(draft.conversationId).below(draft));
    for (const shown of opened)
      shown.add(draft);
  }

  private keep(draft: ComposerDraft): void {
    if (draft.attachments.length > 0)
      this.attachments.set(draft.conversationId, draft.attachments);
    else
      this.attachments.delete(draft.conversationId);
    const entries = new Map(KeptComposerDraftService.read());
    if (!draft.isEmpty)
      entries.set(draft.conversationId, KeptDraftEntry.of(draft));
    else if (!entries.delete(draft.conversationId))
      return;
    KeptComposerDraftService.write(entries);
  }

  private static read(): ReadonlyMap<string, KeptDraftEntry> {
    let value: unknown;
    try {
      value = JSON.parse(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey) ?? "{}");
    }
    catch {
      return new Map();
    }
    const entries = new Map<string, KeptDraftEntry>();
    if (Object.isPlainObject(value))
      for (const [key, stored] of Object.entries(value)) {
        const entry = KeptDraftEntry.from(stored);
        if (!Object.isNull(entry))
          entries.set(key, entry);
      }
    return entries;
  }

  private static write(entries: ReadonlyMap<string, KeptDraftEntry>): void {
    try {
      const stored = Object.fromEntries([...entries].map(([key, t]) => [key, t.toJson()]));
      globalThis.localStorage.setItem(Resources.keptComposerDraftsStorageKey, JSON.stringify(stored));
    }
    catch {
      return;
    }
  }
}
