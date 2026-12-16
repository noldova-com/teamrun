/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SuggestedAnswerDraftCase {
  public readonly kind: string;
  public readonly draft: string;
  public readonly gap: string;

  public constructor(kind: string, draft: string, gap: string) {
    this.kind = kind;
    this.draft = draft;
    this.gap = gap;
  }
}
