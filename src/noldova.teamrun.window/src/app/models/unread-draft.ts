/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ComposerAttachment } from "./composer-attachment";
import { ComposerDraft } from "./composer-draft";

export class UnreadDraft {
  public readonly conversationId: string;
  public readonly text: string;
  public readonly attachments: readonly ComposerAttachment[];

  public constructor(conversationId: string, text: string, attachments: readonly ComposerAttachment[]) {
    this.conversationId = conversationId;
    this.text = text;
    this.attachments = [...attachments];
  }

  public addedIn(text: string, attachments: readonly ComposerAttachment[]): ComposerDraft {
    const added = text.startsWith(this.text) ? text.slice(this.text.length) : this.text.startsWith(text) ? String.empty : text;
    return new ComposerDraft(this.conversationId, added, attachments.filter(t => !this.attachments.includes(t)));
  }
}
