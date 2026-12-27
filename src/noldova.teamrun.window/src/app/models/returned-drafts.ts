/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComposerDraft } from "./composer-draft";

export class ReturnedDrafts {
  private readonly rest: ComposerDraft;
  private readonly drafts: ReadonlyMap<number, ComposerDraft>;

  public readonly content: ComposerDraft;

  public constructor(rest: ComposerDraft, drafts: ReadonlyMap<number, ComposerDraft> = new Map()) {
    this.rest = rest;
    this.drafts = drafts;
    this.content = [...drafts].sort(([a], [b]) => b - a).reduce((below, [, draft]) => below.below(draft), rest);
  }

  public with(order: number, draft: ComposerDraft): ReturnedDrafts {
    return new ReturnedDrafts(this.rest, new Map(this.drafts).set(order, draft));
  }
}
