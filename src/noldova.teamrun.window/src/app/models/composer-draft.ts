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
import { AttachmentLimitException } from "../exceptions/attachment-limit.exception";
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

  public merged(before: ComposerDraft, after: ComposerDraft): ComposerDraft {
    const old = before.text.split(Resources.lineSeparator);
    const now = after.text.split(Resources.lineSeparator);
    const shared = Math.min(old.length, now.length);
    let start = 0;
    while (start < shared && old[start] === now[start])
      start++;
    let end = 0;
    while (end < shared - start && old.at(-1 - end) === now.at(-1 - end))
      end++;
    const removed = old.slice(start, old.length - end);
    const added = now.slice(start, now.length - end);
    const attachments = [...this.attachments.filter(t => !before.attachments.includes(t) || after.attachments.includes(t)),
      ...after.attachments.filter(t => !before.attachments.includes(t) && !this.attachments.includes(t))];
    return new ComposerDraft(this.conversationId, this.replaced(removed, added), attachments);
  }

  public isSame(other: ComposerDraft): boolean {
    return (this.isEmpty && other.isEmpty)
      || (this.text === other.text && this.attachments.length === other.attachments.length && this.attachments.every((t, i) => t === other.attachments[i]));
  }

  private replaced(removed: readonly string[], added: readonly string[]): string {
    const lines = this.text.split(Resources.lineSeparator);
    let index = removed.every(t => String.isNullOrWhitespace(t)) ? -1 : lines.length - removed.length;
    while (index >= 0 && removed.some((t, i) => t.trimEnd() !== lines[index + i]?.trimEnd()))
      index--;
    if (index < 0)
      return ComposerDraft.join(this.text, added.join(Resources.lineSeparator).replace(Resources.leadingLineSeparators, String.empty));
    lines.splice(index, removed.length, ...added);
    const text = lines.join(Resources.lineSeparator);
    return added.every(t => String.isNullOrWhitespace(t)) ? text.trimEnd() : text;
  }

  public emptied(): ComposerDraft {
    return new ComposerDraft(this.conversationId, String.empty, []);
  }

  public dispose(): void {
    for (const attachment of this.attachments)
      attachment.dispose();
  }

  public async toParams(input: (attachment: ComposerAttachment) => Promise<AttachmentInput>, revision: number): Promise<DraftSaveParams> {
    if (this.attachments.length > ProtocolResources.maximumAttachments)
      throw new AttachmentLimitException();
    const inputs: AttachmentInput[] = [];
    for (const attachment of this.attachments)
      inputs.push(await input(attachment));
    return new DraftSaveParams(this.conversationId, this.text, inputs, revision);
  }
}
