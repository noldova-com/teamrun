/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources";
import type { ComposerDraft } from "./composer-draft";

export class KeptDraftEntry {
  public readonly text: string;
  public readonly files: readonly string[];

  public constructor(text: string, files: readonly string[]) {
    this.text = text;
    this.files = [...files];
  }

  public static of(draft: ComposerDraft): KeptDraftEntry {
    return new KeptDraftEntry(draft.text, draft.attachments.map(t => t.name));
  }

  public static from(value: unknown): KeptDraftEntry | null {
    if (Object.isString(value))
      return new KeptDraftEntry(value, []);
    if (!Object.isPlainObject(value))
      return null;
    const fields = JsonReader.fromValue(value).toJson();
    const text = fields[Resources.keptDraftTextField];
    const files = fields[Resources.keptDraftFilesField];
    return Object.isString(text) && Array.isArray(files) ? new KeptDraftEntry(text, files.filter(t => Object.isString(t))) : null;
  }

  public toJson(): JsonValue {
    return this.files.length === 0 ? this.text : { [Resources.keptDraftTextField]: this.text, [Resources.keptDraftFilesField]: this.files };
  }
}
