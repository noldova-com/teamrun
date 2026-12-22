/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ChatScratchCleanResult {
  public readonly moved: readonly string[];
  public readonly refused: readonly string[];

  public constructor(moved: readonly string[], refused: readonly string[]) {
    this.moved = [...moved];
    this.refused = [...refused];
  }

  public static fromJson(value: unknown, path?: string): ChatScratchCleanResult {
    const reader = JsonReader.fromValue(value, path);
    return new ChatScratchCleanResult(reader.readStringArray(Resources.movedField), reader.readStringArray(Resources.refusedField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.movedField]: [...this.moved],
      [Resources.refusedField]: [...this.refused]
    };
  }
}
