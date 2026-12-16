/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { ComposerDraft } from "./composer-draft";

export class KeptDraft implements IComposerDraft {
  private readonly keep: (draft: ComposerDraft) => void;
  private content: ComposerDraft;

  public readonly ready: Promise<void> = Promise.resolve();
  public readonly isReading: boolean = false;

  public constructor(content: ComposerDraft, keep: (draft: ComposerDraft) => void) {
    this.content = content;
    this.keep = keep;
  }

  public edit(draft: ComposerDraft): void {
    this.content = draft;
    this.keep(draft);
  }

  public take(): ComposerDraft {
    return this.content;
  }

  public takeMissing(): null {
    return null;
  }

  public startSending(): void {
    return;
  }

  public endSending(isSent: boolean): void {
    if (!isSent)
      return;
    this.content.dispose();
    this.edit(this.content.emptied());
  }

  public flush(): Promise<boolean> {
    return Promise.resolve(true);
  }

  public release(): void {
    this.content.dispose();
  }
}
