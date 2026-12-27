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

  public constructor() {
    const entries = KeptComposerDraftService.read();
    const current = new Map([...entries].filter(([key]) => !Resources.recipientsDraftKeyPattern.test(key)));
    if (current.size < entries.size)
      KeptComposerDraftService.write(current);
  }

  public static of(context: IWindowPartContext): KeptComposerDraftService {
    const found = KeptComposerDraftService.services.get(context);
    if (!Object.isUndefined(found))
      return found;
    const service = new KeptComposerDraftService();
    KeptComposerDraftService.services.set(context, service);
    return service;
  }

  public open(key: string): IComposerDraft {
    const entry = KeptComposerDraftService.read().get(key);
    const attachments = this.attachments.get(key) ?? [];
    const missing = Object.isUndefined(entry) || attachments.length > 0 ? [] : entry.files;
    return new KeptDraft(new ComposerDraft(key, entry?.text ?? String.empty, attachments), t => this.keep(t), missing);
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
