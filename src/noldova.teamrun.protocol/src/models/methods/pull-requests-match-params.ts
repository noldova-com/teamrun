/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { PullRequestHead } from "../pull-request-head.js";

export class PullRequestsMatchParams {
  public readonly host: string;
  public readonly path: string;
  public readonly pullRequests: readonly PullRequestHead[];
  public readonly afterBranch: string | null;

  public constructor(host: string, path: string, pullRequests: readonly PullRequestHead[], afterBranch: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);

    this.host = host;
    this.path = path;
    this.pullRequests = [...pullRequests];
    this.afterBranch = afterBranch;
  }

  public static fromJson(value: unknown, path?: string): PullRequestsMatchParams {
    const reader = JsonReader.fromValue(value, path);
    return new PullRequestsMatchParams(reader.readNonBlankString(Resources.hostField), reader.readNonBlankString(Resources.pathField),
      reader.readObjectArray(Resources.pullRequestsField).map(t => PullRequestHead.fromReader(t)), reader.readNullableString(Resources.afterBranchField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      [Resources.pullRequestsField]: this.pullRequests.map(t => t.toJson()),
      [Resources.afterBranchField]: this.afterBranch
    };
  }
}
