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

  public constructor(unmatchedBranches: readonly string[]) {
    this.unmatchedBranches = [...unmatchedBranches];
  }

  public static fromJson(value: unknown, path?: string): PullRequestsMatch {
    return new PullRequestsMatch(JsonReader.fromValue(value, path).readStringArray(Resources.unmatchedBranchesField));
  }

  public toJson(): JsonObject {
    return { [Resources.unmatchedBranchesField]: [...this.unmatchedBranches] };
  }
}
