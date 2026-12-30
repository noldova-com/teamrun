/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { KeptText } from "@noldova/desktop.protocol";
import { AnsweredFlag, type DraftState } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ComposerDraft } from "./composer-draft";

export class KeptMessage {
  private readonly key: string;
  private readonly revision: number;
  private readonly writeId: string | null;
  private readonly held: readonly string[];

  public readonly conversationId: string;
  public readonly text: string;
  public readonly answeredFlags: readonly AnsweredFlag[];

  public constructor(key: string, conversationId: string, text: string, revision: number, writeId: string | null, held: readonly string[],
    answeredFlags: readonly AnsweredFlag[] = []) {
    this.key = key;
    this.conversationId = conversationId;
    this.text = text;
    this.revision = revision;
    this.writeId = writeId;
    this.held = held;
    this.answeredFlags = answeredFlags;
  }

  public get keys(): readonly string[] {
    return [this.key, ...this.held];
  }

  public static from(kept: KeptText): KeptMessage {
    const reader = JsonReader.parse(kept.text);
    return new KeptMessage(kept.key, reader.readString(Resources.keptMessageChatField), reader.readString(Resources.keptDraftTextField),
      reader.readInteger(Resources.keptMessageRevisionField), reader.readNullableString(Resources.keptMessageWriteField),
      reader.readStringArray(Resources.keptMessageHeldField),
      reader.hasField(Resources.keptMessageFlagsField) ? reader.readObjectArray(Resources.keptMessageFlagsField).map(t => AnsweredFlag.fromReader(t)) : []);
  }

  public static withoutHeld(kept: readonly KeptMessage[]): readonly KeptMessage[] {
    const held = new Set(kept.flatMap(t => t.held));
    return kept.filter(t => !held.has(t.key));
  }

  public static allOn(kept: readonly KeptMessage[], draft: ComposerDraft, state: DraftState): ComposerDraft {
    return [...kept.filter(t => t.isFrom(state)), ...kept.filter(t => !t.isFrom(state))].reduce((joined, t) => t.on(joined, state), draft);
  }

  public on(draft: ComposerDraft, state: DraftState): ComposerDraft {
    if (String.isNullOrWhitespace(this.text))
      return draft;
    const replaced = new ComposerDraft(draft.conversationId, this.text, draft.attachments, this.answeredFlags);
    if (this.isFrom(state) && draft.text === (state.draft?.text ?? String.empty))
      return replaced;
    if (KeptMessage.holds(draft.text, this.text))
      return draft.answering(this.answeredFlags);
    return KeptMessage.holds(this.text, draft.text) ? replaced.answering(draft.answeredFlags)
      : new ComposerDraft(draft.conversationId, this.text, [], this.answeredFlags).below(draft);
  }

  public toKept(name: string, hasFiles: boolean): KeptText {
    return new KeptText(this.key, name, JSON.stringify({
      [Resources.keptMessageChatField]: this.conversationId,
      [Resources.keptDraftTextField]: this.text,
      [Resources.keptMessageRevisionField]: this.revision,
      [Resources.keptMessageWriteField]: this.writeId,
      [Resources.keptMessageHeldField]: [...this.held],
      [Resources.keptMessageFlagsField]: this.answeredFlags.map(t => t.toJson())
    }), hasFiles);
  }

  private isFrom(state: DraftState): boolean {
    if (state.revision === this.revision)
      return true;
    return !Object.isNull(this.writeId)
      && (state.draft?.writeId === this.writeId || state.lastWrite?.id === this.writeId && state.lastWrite.revision === state.revision);
  }

  private static holds(whole: string, part: string): boolean {
    const lines = (text: string): string => `${Resources.lineSeparator}${text.trim()}${Resources.lineSeparator}`;
    return lines(whole).includes(lines(part));
  }
}
