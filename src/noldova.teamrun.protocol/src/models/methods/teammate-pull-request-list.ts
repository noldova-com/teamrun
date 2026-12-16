/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { PushedRepository } from "../pushed-repository.js";
import { TeammatePullRequest } from "../teammate-pull-request.js";

export class TeammatePullRequestList {
  public readonly pullRequests: readonly TeammatePullRequest[];
  public readonly repositories: readonly PushedRepository[];
  public readonly unreadFolders: readonly string[];

  public constructor(pullRequests: readonly TeammatePullRequest[], repositories: readonly PushedRepository[], unreadFolders: readonly string[]) {
    this.pullRequests = [...pullRequests];
    this.repositories = [...repositories];
    this.unreadFolders = [...unreadFolders];
  }

  public static fromJson(value: unknown, path?: string): TeammatePullRequestList {
    const reader = JsonReader.fromValue(value, path);
    return new TeammatePullRequestList(reader.readObjectArray(Resources.pullRequestsField).map(t => TeammatePullRequest.fromReader(t)),
      reader.readObjectArray(Resources.repositoriesField).map(t => PushedRepository.fromReader(t)), reader.readStringArray(Resources.unreadFoldersField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.pullRequestsField]: this.pullRequests.map(t => t.toJson()),
      [Resources.repositoriesField]: this.repositories.map(t => t.toJson()),
      [Resources.unreadFoldersField]: [...this.unreadFolders]
    };
  }
}
