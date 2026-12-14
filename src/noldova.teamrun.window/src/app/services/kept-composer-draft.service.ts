/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";
import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { IComposerDrafts } from "../interfaces/i-composer-drafts";
import { ComposerDraft } from "../models/composer-draft";
import { KeptDraft } from "../models/kept-draft";

@Injectable()
export class KeptComposerDraftService implements IComposerDrafts {
  public open(key: string): IComposerDraft {
    const text = KeptComposerDraftService.read().get(key) ?? String.empty;
    return new KeptDraft(new ComposerDraft(key, text, []), t => KeptComposerDraftService.keep(t));
  }

  private static keep(draft: ComposerDraft): void {
    const drafts = new Map(KeptComposerDraftService.read());
    if (!draft.isEmpty)
      drafts.set(draft.conversationId, draft.text);
    else if (!drafts.delete(draft.conversationId))
      return;
    KeptComposerDraftService.write(drafts);
  }

  private static read(): ReadonlyMap<string, string> {
    let value: unknown;
    try {
      value = JSON.parse(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey) ?? "{}");
    }
    catch {
      return new Map();
    }
    const drafts = new Map<string, string>();
    if (Object.isPlainObject(value))
      for (const [key, text] of Object.entries(value))
        if (Object.isString(text))
          drafts.set(key, text);
    return drafts;
  }

  private static write(drafts: ReadonlyMap<string, string>): void {
    try {
      globalThis.localStorage.setItem(Resources.keptComposerDraftsStorageKey, JSON.stringify(Object.fromEntries(drafts)));
    }
    catch {
      return;
    }
  }
}
