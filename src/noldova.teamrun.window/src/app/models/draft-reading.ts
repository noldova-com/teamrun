/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComposerDraft } from "./composer-draft";

export class DraftReading {
  private readonly waiting: (() => void)[] = [];
  private typedDraft: ComposerDraft | null = null;

  public readonly ended: Promise<void> = new Promise<void>(resolve => void this.waiting.push(resolve));

  public get typed(): ComposerDraft | null {
    return this.typedDraft;
  }

  public keep(draft: ComposerDraft): void {
    this.typedDraft = draft.isEmpty ? null : draft;
  }

  public forget(): void {
    this.typedDraft = null;
  }

  public end(): void {
    for (const resolve of this.waiting)
      resolve();
  }
}
