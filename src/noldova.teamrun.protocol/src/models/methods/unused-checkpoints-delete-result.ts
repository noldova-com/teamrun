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

export class UnusedCheckpointsDeleteResult {
  public readonly outcome: UnusedCheckpointsOutcome;

  public constructor(outcome: UnusedCheckpointsOutcome) {
    this.outcome = outcome;
  }

  public static fromJson(value: unknown, path?: string): UnusedCheckpointsDeleteResult {
    const reader = JsonReader.fromValue(value, path);
    return new UnusedCheckpointsDeleteResult(reader.readOneOf(Resources.outcomeField, Object.values(UnusedCheckpointsOutcome)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.outcomeField]: this.outcome
    };
  }
}
