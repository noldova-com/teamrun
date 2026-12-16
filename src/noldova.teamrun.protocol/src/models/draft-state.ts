/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { Draft } from "./draft.js";
import { DraftWrite } from "./draft-write.js";

export class DraftState {
  public readonly revision: number;
  public readonly draft: Draft | null;
  public readonly lastWrite: DraftWrite | null;

  public constructor(revision: number, draft: Draft | null, lastWrite: DraftWrite | null) {
    if (!Number.isSafeInteger(revision) || revision < 0)
      throw new ArgumentException(Resources.draftBaseRevisionInvalid, Resources.revisionField);

    this.revision = revision;
    this.draft = draft;
    this.lastWrite = lastWrite;
  }

  public static fromJson(value: unknown, path?: string): DraftState {
    const reader = JsonReader.fromValue(value, path);
    const draft = reader.readNullableObject(Resources.draftField);
    const lastWrite = reader.readNullableObject(Resources.lastWriteField);
    return new DraftState(reader.readInteger(Resources.revisionField), Object.isNull(draft) ? null : Draft.fromReader(draft),
      Object.isNull(lastWrite) ? null : DraftWrite.fromReader(lastWrite));
  }

  public toJson(): JsonObject {
    return {
      [Resources.revisionField]: this.revision,
      [Resources.draftField]: this.draft?.toJson() ?? null,
      [Resources.lastWriteField]: this.lastWrite?.toJson() ?? null
    };
  }
}
