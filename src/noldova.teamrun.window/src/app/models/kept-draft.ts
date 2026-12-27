/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { IDraftView } from "../interfaces/i-draft-view";
import type { IKeptDrafts } from "../interfaces/i-kept-drafts";
import type { ComposerDraft } from "./composer-draft";

export class KeptDraft implements IComposerDraft {
  private readonly drafts: IKeptDrafts;
  private readonly view: IDraftView;
  private content: ComposerDraft;
  private missing: readonly string[];

  public readonly ready: Promise<void> = Promise.resolve();
  public readonly isReading: boolean = false;

  public constructor(content: ComposerDraft, drafts: IKeptDrafts, view: IDraftView, missing: readonly string[] = []) {
    this.content = content;
    this.drafts = drafts;
    this.view = view;
    this.missing = [...missing];
  }

  public edit(draft: ComposerDraft): void {
    this.content = draft;
    this.drafts.keep(this);
  }

  public show(draft: ComposerDraft): void {
    if (this.content.isSame(draft))
      return;
    this.content = draft;
    this.view.show();
  }

  public take(): ComposerDraft {
    return this.content;
  }

  public takeMissing(): readonly string[] | null {
    const missing = this.missing;
    if (missing.length === 0)
      return null;
    this.missing = [];
    this.drafts.keep(this);
    return missing;
  }

  public startSending(): void {
    this.drafts.startSending(this);
  }

  public endSending(isSent: boolean): void {
    this.drafts.endSending(this, isSent);
  }

  public flush(): Promise<boolean> {
    return Promise.resolve(true);
  }

  public release(): void {
    this.drafts.release(this);
    this.content.dispose();
  }
}
