/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IComposerDraft } from "../../src/app/interfaces/i-composer-draft";
import type { IComposerDrafts } from "../../src/app/interfaces/i-composer-drafts";
import type { IDraftView } from "../../src/app/interfaces/i-draft-view";
import type { ComposerAttachment } from "../../src/app/models/composer-attachment";
import { ComposerDraft } from "../../src/app/models/composer-draft";

export class DraftBox implements IDraftView {
  private readonly conversationId: string;

  public readonly draft: IComposerDraft;
  public readonly opened: Promise<void>;
  public text: string = String.empty;
  public attachments: readonly ComposerAttachment[] = [];
  public missing: readonly string[] | null = null;
  public isHeld: boolean = false;
  public edited: string | null = null;

  public constructor(drafts: IComposerDrafts, conversationId: string = "c1") {
    this.conversationId = conversationId;
    this.draft = drafts.open(conversationId, this);
    this.opened = this.draft.ready.then(() => this.show());
  }

  public static async openAsync(drafts: IComposerDrafts, conversationId: string = "c1"): Promise<DraftBox> {
    const box = new DraftBox(drafts, conversationId);
    await box.opened;
    return box;
  }

  public type(text: string, attachments: readonly ComposerAttachment[] = this.attachments): void {
    this.text = text;
    this.attachments = attachments;
    this.draft.edit(new ComposerDraft(this.conversationId, text, attachments));
  }

  public leaveEdit(): void {
    if (Object.isNull(this.edited))
      return;
    const edited = this.edited;
    this.edited = null;
    this.type(this.text.length === 0 ? edited : `${this.text}\n\n${edited}`);
  }

  public show(): void {
    if (this.isHeld)
      return;
    const content = this.draft.take();
    this.text = content.text;
    this.attachments = content.attachments;
    this.missing = this.draft.takeMissing() ?? this.missing;
  }
}
