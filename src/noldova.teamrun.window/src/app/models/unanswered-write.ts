/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComposerDraft } from "./composer-draft";

export class UnansweredWrite {
  public readonly id: string;
  public readonly draft: ComposerDraft;

  public constructor(id: string, draft: ComposerDraft) {
    this.id = id;
    this.draft = draft;
  }
}
