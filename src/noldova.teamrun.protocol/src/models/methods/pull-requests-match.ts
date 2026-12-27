/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class PullRequestsMatch {
  public readonly unmatchedBranches: readonly string[];
  public readonly undecided: readonly string[];
  public readonly unreadTexts: readonly string[];

  public constructor(unmatchedBranches: readonly string[], undecided: readonly string[], unreadTexts: readonly string[] = []) {
    this.unmatchedBranches = [...unmatchedBranches];
    this.undecided = [...undecided];
    this.unreadTexts = [...unreadTexts];
  }

  public static fromJson(value: unknown, path?: string): PullRequestsMatch {
    const reader = JsonReader.fromValue(value, path);
    return new PullRequestsMatch(reader.readStringArray(Resources.unmatchedBranchesField), reader.readStringArray(Resources.undecidedField),
      reader.readStringArray(Resources.unreadTextsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.unmatchedBranchesField]: [...this.unmatchedBranches],
      [Resources.undecidedField]: [...this.undecided],
      [Resources.unreadTextsField]: [...this.unreadTexts]
    };
  }
}
