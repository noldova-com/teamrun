/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import type { DraftState } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ComposerDraft } from "./composer-draft";

export class KeptMessage {
  public readonly text: string;
  public readonly revision: number;
  public readonly writeId: string | null;

  public constructor(text: string, revision: number, writeId: string | null) {
    this.text = text;
    this.revision = revision;
    this.writeId = writeId;
  }

  public static parse(value: string): KeptMessage {
    const reader = JsonReader.parse(value);
    return new KeptMessage(reader.readString(Resources.keptDraftTextField), reader.readInteger(Resources.keptMessageRevisionField),
      reader.readNullableString(Resources.keptMessageWriteField));
  }

  public on(draft: ComposerDraft, state: DraftState): ComposerDraft {
    if (String.isNullOrWhitespace(this.text))
      return draft;
    const replaced = new ComposerDraft(draft.conversationId, this.text, draft.attachments);
    if (this.isFrom(state) && draft.text === (state.draft?.text ?? String.empty))
      return replaced;
    if (KeptMessage.holds(draft.text, this.text))
      return draft;
    return KeptMessage.holds(this.text, draft.text) ? replaced : new ComposerDraft(draft.conversationId, this.text, []).below(draft);
  }

  public toString(): string {
    return JSON.stringify({
      [Resources.keptDraftTextField]: this.text,
      [Resources.keptMessageRevisionField]: this.revision,
      [Resources.keptMessageWriteField]: this.writeId
    });
  }

  private isFrom(state: DraftState): boolean {
    return state.revision === this.revision
      || !Object.isNull(this.writeId) && state.lastWrite?.id === this.writeId && state.lastWrite.revision === state.revision;
  }

  private static holds(whole: string, part: string): boolean {
    const lines = (text: string): string => `${Resources.lineSeparator}${text.trim()}${Resources.lineSeparator}`;
    return lines(whole).includes(lines(part));
  }
}
