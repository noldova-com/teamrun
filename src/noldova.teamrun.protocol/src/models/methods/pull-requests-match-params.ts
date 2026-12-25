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

import { Resources } from "../../resources.js";
import { PullRequestCommits } from "../pull-request-commits.js";

export class PullRequestsMatchParams {
  public readonly host: string;
  public readonly path: string;
  public readonly pullRequests: readonly PullRequestCommits[];
  public readonly afterBranch: string | null;
  public readonly forkPath: string | null;

  public constructor(host: string, path: string, pullRequests: readonly PullRequestCommits[], afterBranch: string | null = null,
    forkPath: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    if (!Object.isNull(forkPath))
      ArgumentException.throwIfNullOrWhitespace(forkPath, Resources.forkPathField);

    this.host = host;
    this.path = path;
    this.pullRequests = [...pullRequests];
    this.afterBranch = afterBranch;
    this.forkPath = forkPath;
  }

  public get pushedPath(): string {
    return this.forkPath ?? this.path;
  }

  public static fromJson(value: unknown, path?: string): PullRequestsMatchParams {
    const reader = JsonReader.fromValue(value, path);
    return new PullRequestsMatchParams(reader.readNonBlankString(Resources.hostField), reader.readNonBlankString(Resources.pathField),
      reader.readObjectArray(Resources.pullRequestsField).map(t => PullRequestCommits.fromReader(t)), reader.readNullableString(Resources.afterBranchField),
      reader.readNullableString(Resources.forkPathField));
  }

  public pushedBranchOf(pullRequest: PullRequestCommits): string {
    const { branch } = pullRequest.head;
    return Object.isNull(this.forkPath) ? branch : branch.slice(branch.indexOf(Resources.forkBranchSeparator) + 1);
  }

  public toJson(): JsonObject {
    return {
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      [Resources.pullRequestsField]: this.pullRequests.map(t => t.toJson()),
      [Resources.afterBranchField]: this.afterBranch,
      [Resources.forkPathField]: this.forkPath
    };
  }
}
