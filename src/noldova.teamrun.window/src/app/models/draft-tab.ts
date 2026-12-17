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
import type { ChatDraft } from "./chat-draft";
import type { ComposerDraft } from "./composer-draft";

export class DraftTab implements IComposerDraft {
  private readonly owner: ChatDraft;

  public readonly view: IDraftView;
  public shown: ComposerDraft;
  public own: ComposerDraft | null = null;
  public missing: readonly string[] | null = null;
  public ready: Promise<void> = Promise.resolve();
  public isSending: boolean = false;
  public isReleased: boolean = false;

  public constructor(owner: ChatDraft, view: IDraftView, shown: ComposerDraft) {
    this.owner = owner;
    this.view = view;
    this.shown = shown;
  }

  public get isReading(): boolean {
    return this.owner.isReading;
  }

  public edit(draft: ComposerDraft): void {
    this.owner.edit(this, draft);
  }

  public take(): ComposerDraft {
    return this.owner.take(this);
  }

  public takeMissing(): readonly string[] | null {
    const missing = this.missing;
    this.missing = null;
    return missing;
  }

  public startSending(): void {
    this.owner.startSending(this);
  }

  public endSending(isSent: boolean): void {
    this.owner.endSending(this, isSent);
  }

  public flush(): Promise<boolean> {
    return this.owner.flush();
  }

  public release(): void {
    this.owner.release(this);
  }
}
