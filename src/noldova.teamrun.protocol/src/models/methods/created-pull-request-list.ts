/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { CreatedPullRequest } from "../created-pull-request.js";

export class CreatedPullRequestList {
  public readonly pullRequests: readonly CreatedPullRequest[];

  public constructor(pullRequests: readonly CreatedPullRequest[]) {
    this.pullRequests = pullRequests;
  }

  public static fromJson(value: unknown, path?: string): CreatedPullRequestList {
    return new CreatedPullRequestList(JsonReader.fromValue(value, path).readObjectArray(Resources.pullRequestsField)
      .map(t => CreatedPullRequest.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.pullRequestsField]: this.pullRequests.map(t => t.toJson())
    };
  }
}
