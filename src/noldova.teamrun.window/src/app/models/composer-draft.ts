/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type AttachmentInput, type Draft, DraftSaveParams, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ComposerAttachment } from "./composer-attachment";
import { SavedAttachment } from "./saved-attachment";

export class ComposerDraft {
  public readonly conversationId: string;
  public readonly text: string;
  public readonly attachments: readonly ComposerAttachment[];

  public constructor(conversationId: string, text: string, attachments: readonly ComposerAttachment[]) {
    this.conversationId = conversationId;
    this.text = text;
    this.attachments = [...attachments];
  }

  public static of(draft: Draft): ComposerDraft {
    return new ComposerDraft(draft.chatId, draft.text, draft.attachments.map(t => new SavedAttachment(t)));
  }

  public get isEmpty(): boolean {
    return String.isNullOrWhitespace(this.text) && this.attachments.length === 0;
  }

  public get fitting(): ComposerDraft {
    return new ComposerDraft(this.conversationId, this.text, this.attachments.slice(0, ProtocolResources.maximumAttachments));
  }

  public get leftOut(): readonly ComposerAttachment[] {
    return this.attachments.slice(ProtocolResources.maximumAttachments);
  }

  public after(earlier: ComposerDraft): ComposerDraft {
    const text = String.isNullOrWhitespace(earlier.text) ? this.text
      : String.isNullOrWhitespace(this.text) ? earlier.text : earlier.text + Resources.draftJoin + this.text;
    return new ComposerDraft(this.conversationId, text, [...earlier.attachments, ...this.attachments]);
  }

  public async toParams(input: (attachment: ComposerAttachment) => Promise<AttachmentInput>, revision: number): Promise<DraftSaveParams> {
    const inputs: AttachmentInput[] = [];
    for (const attachment of this.attachments)
      inputs.push(await input(attachment));
    return new DraftSaveParams(this.conversationId, this.text, inputs, revision);
  }
}
