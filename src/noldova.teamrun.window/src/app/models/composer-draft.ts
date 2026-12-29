/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type AnsweredFlag, type AttachmentInput, type Draft, DraftSaveParams, type DraftWriteId,
  Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { AttachmentLimitException } from "../exceptions/attachment-limit.exception";
import type { ComposerAttachment } from "./composer-attachment";
import { SavedAttachment } from "./saved-attachment";

export class ComposerDraft {
  public readonly conversationId: string;
  public readonly text: string;
  public readonly attachments: readonly ComposerAttachment[];
  public readonly answeredFlags: readonly AnsweredFlag[];

  public constructor(conversationId: string, text: string, attachments: readonly ComposerAttachment[], answeredFlags: readonly AnsweredFlag[] = []) {
    this.conversationId = conversationId;
    this.text = text;
    this.attachments = [...attachments];
    this.answeredFlags = answeredFlags.filter((t, i) => !ComposerDraft.answers(answeredFlags.slice(0, i), t));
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
    return new ComposerDraft(stored.chatId, stored.text, stored.attachments.map(t => new SavedAttachment(t)), stored.answeredFlags);
  }

  public answering(flags: readonly AnsweredFlag[]): ComposerDraft {
    return new ComposerDraft(this.conversationId, this.text, this.attachments, [...this.answeredFlags, ...flags]);
  }

  public below(above: ComposerDraft): ComposerDraft {
    return new ComposerDraft(this.conversationId, ComposerDraft.join(above.text, this.text), [...above.attachments, ...this.attachments],
      [...above.answeredFlags, ...this.answeredFlags]);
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
    const attachments = [...this.attachments.filter(t => !ComposerDraft.holds(before.attachments, t) || ComposerDraft.holds(after.attachments, t))
      .map(t => after.attachments.find(u => ComposerDraft.isOne(t, u)) ?? t),
      ...after.attachments.filter(t => !ComposerDraft.holds(before.attachments, t) && !ComposerDraft.holds(this.attachments, t))];
    const text = this.text === before.text ? after.text : this.replaced(old, start, end, now.slice(start, now.length - end));
    const flags = [...this.answeredFlags.filter(t => !ComposerDraft.answers(before.answeredFlags, t) || ComposerDraft.answers(after.answeredFlags, t)),
      ...after.answeredFlags.filter(t => !ComposerDraft.answers(before.answeredFlags, t))];
    return new ComposerDraft(this.conversationId, text, attachments, flags);
  }

  public isSame(other: ComposerDraft): boolean {
    return (this.isEmpty && other.isEmpty)
      || (this.text === other.text && this.answersSame(other)
        && this.attachments.length === other.attachments.length && this.attachments.every((t, i) => other.attachments.slice(i, i + 1).some(u => ComposerDraft.isOne(t, u))));
  }

  private answersSame(other: ComposerDraft): boolean {
    return this.answeredFlags.length === other.answeredFlags.length && this.answeredFlags.every(t => ComposerDraft.answers(other.answeredFlags, t));
  }

  private static answers(flags: readonly AnsweredFlag[], flag: AnsweredFlag): boolean {
    return flags.some(t => t.id === flag.id);
  }

  private replaced(old: readonly string[], start: number, end: number, added: readonly string[]): string {
    const lines = this.text.split(Resources.lineSeparator);
    const removed = old.slice(start, old.length - end);
    const above = old.slice(Math.max(0, start - 1), start);
    const below = old.slice(old.length - end, old.length - end + 1);
    const tries = [[...above, ...removed, ...below], [...removed, ...below], [...above, ...removed], removed];
    for (const [attempt, pattern] of tries.entries()) {
      const place = ComposerDraft.placeOf(lines, pattern);
      if (place < 0 || ComposerDraft.placeOf(old, pattern) < 0)
        continue;
      lines.splice(place + above.length * (1 - attempt % 2), removed.length, ...added);
      const text = lines.join(Resources.lineSeparator);
      return added.every(t => String.isNullOrWhitespace(t)) ? text.replace(Resources.leadingLineSeparators, String.empty).trimEnd() : text;
    }
    return ComposerDraft.join(this.text, added.join(Resources.lineSeparator).replace(Resources.leadingLineSeparators, String.empty));
  }

  public emptied(): ComposerDraft {
    return new ComposerDraft(this.conversationId, String.empty, []);
  }

  public dispose(): void {
    for (const attachment of this.attachments)
      attachment.dispose();
  }

  public async toParams(input: (attachment: ComposerAttachment) => Promise<AttachmentInput>, revision: number, write: DraftWriteId): Promise<DraftSaveParams> {
    if (this.attachments.length > ProtocolResources.maximumAttachments)
      throw new AttachmentLimitException();
    const inputs: AttachmentInput[] = [];
    for (const attachment of this.attachments)
      inputs.push(await input(attachment));
    return new DraftSaveParams(this.conversationId, this.text, inputs, revision, write, this.answeredFlags);
  }

  private static placeOf(lines: readonly string[], pattern: readonly string[]): number {
    const wanted = pattern.map(t => t.trimEnd()).join(Resources.lineSeparator);
    if (String.isNullOrWhitespace(wanted))
      return -1;
    let place = -1;
    let count = 0;
    for (let index = 0; index + pattern.length <= lines.length; index++)
      if (lines.slice(index, index + pattern.length).map(t => t.trimEnd()).join(Resources.lineSeparator) === wanted) {
        place = index;
        count++;
      }
    return count === 1 ? place : -1;
  }

  private static holds(attachments: readonly ComposerAttachment[], attachment: ComposerAttachment): boolean {
    return attachments.some(t => ComposerDraft.isOne(t, attachment));
  }

  private static isOne(one: ComposerAttachment, other: ComposerAttachment): boolean {
    return one === other || !Object.isNull(one.savedPath) && one.savedPath === other.savedPath;
  }
}
