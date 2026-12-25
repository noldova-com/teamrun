/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { UnusedCheckpointsOutcome } from "../../enums/unused-checkpoints-outcome.js";
import { Resources } from "../../resources.js";
import { FilesNotPutBack } from "../files-not-put-back.js";

export class UnusedCheckpointsDeleteResult {
  public readonly outcome: UnusedCheckpointsOutcome;
  public readonly notPutBack: readonly FilesNotPutBack[];
  public readonly leftFolders: readonly string[];

  public constructor(outcome: UnusedCheckpointsOutcome, notPutBack: readonly FilesNotPutBack[] = [], leftFolders: readonly string[] = []) {
    this.outcome = outcome;
    this.notPutBack = [...notPutBack];
    this.leftFolders = [...leftFolders];
  }

  public static fromJson(value: unknown, path?: string): UnusedCheckpointsDeleteResult {
    const reader = JsonReader.fromValue(value, path);
    return new UnusedCheckpointsDeleteResult(reader.readOneOf(Resources.outcomeField, Object.values(UnusedCheckpointsOutcome)),
      reader.readObjectArray(Resources.notPutBackField).map(t => FilesNotPutBack.fromReader(t)), reader.readStringArray(Resources.leftFoldersField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.outcomeField]: this.outcome,
      [Resources.notPutBackField]: this.notPutBack.map(t => t.toJson()),
      [Resources.leftFoldersField]: [...this.leftFolders]
    };
  }
}
