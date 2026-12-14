/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type AttachmentInput, type Draft, DraftSaveParams } from "@noldova/teamrun.protocol";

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

  public get isEmpty(): boolean {
    return String.isNullOrWhitespace(this.text) && this.attachments.length === 0;
  }

  private static join(stored: string, typed: string): string {
    if (String.isNullOrWhitespace(typed))
      return stored;
    return String.isNullOrWhitespace(stored) ? typed : `${stored.trimEnd()}${Resources.paragraphSeparator}${typed}`;
  }

  public static from(stored: Draft): ComposerDraft {
    return new ComposerDraft(stored.chatId, stored.text, stored.attachments.map(t => new SavedAttachment(t)));
  }

  public below(above: ComposerDraft): ComposerDraft {
    return new ComposerDraft(this.conversationId, ComposerDraft.join(above.text, this.text), [...above.attachments, ...this.attachments]);
  }

  public emptied(): ComposerDraft {
    return new ComposerDraft(this.conversationId, String.empty, []);
  }

  public dispose(): void {
    for (const attachment of this.attachments)
      attachment.dispose();
  }

  public async toParams(input: (attachment: ComposerAttachment) => Promise<AttachmentInput>, revision: number): Promise<DraftSaveParams> {
    const inputs: AttachmentInput[] = [];
    for (const attachment of this.attachments)
      inputs.push(await input(attachment));
    return new DraftSaveParams(this.conversationId, this.text, inputs, revision);
  }
}
