/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { UnusedCheckpointsFinishOutcome } from "../../enums/unused-checkpoints-finish-outcome.js";
import { Resources } from "../../resources.js";
import { FilesNotPutBack } from "../files-not-put-back.js";

export class UnusedCheckpointsFinishResult {
  public readonly outcome: UnusedCheckpointsFinishOutcome;
  public readonly paths: readonly string[];
  public readonly notPutBack: readonly FilesNotPutBack[];

  public constructor(outcome: UnusedCheckpointsFinishOutcome, paths: readonly string[] = [], notPutBack: readonly FilesNotPutBack[] = []) {
    this.outcome = outcome;
    this.paths = [...paths];
    this.notPutBack = [...notPutBack];
  }

  public static fromJson(value: unknown, path?: string): UnusedCheckpointsFinishResult {
    const reader = JsonReader.fromValue(value, path);
    return new UnusedCheckpointsFinishResult(reader.readOneOf(Resources.outcomeField, Object.values(UnusedCheckpointsFinishOutcome)),
      reader.readStringArray(Resources.pathsField), reader.readObjectArray(Resources.notPutBackField).map(t => FilesNotPutBack.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.outcomeField]: this.outcome,
      [Resources.pathsField]: [...this.paths],
      [Resources.notPutBackField]: this.notPutBack.map(t => t.toJson())
    };
  }
}
