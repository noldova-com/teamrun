/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IModuleLog } from "@noldova/desktop.runtime";
import { type ISharedMcpAccounts, Resources as CoreResources, SharedMcpAccess } from "@noldova/teamrun.core";
import type { SharedMcpAccount } from "@noldova/teamrun.protocol";

import type { IGitHubAccess } from "../interfaces/i-github-access.js";
import type { IGitHubGrant } from "../interfaces/i-github-grant.js";
import type { IGitHubRefusal } from "../interfaces/i-github-refusal.js";
import type { IGitRepositories } from "../interfaces/i-git-repositories.js";
import { GitHubRepositoryQuery } from "../models/github-repository-query.js";
import { Resources } from "../resources.js";

export class SharedMcpAccounts implements ISharedMcpAccounts {
  private readonly find: () => IGitHubAccess | null;
  private readonly findRepositories: () => IGitRepositories | null;
  private readonly log: IModuleLog;

  public constructor(find: () => IGitHubAccess | null, findRepositories: () => IGitRepositories | null, log: IModuleLog) {
    this.find = find;
    this.findRepositories = findRepositories;
    this.log = log;
  }

  public static isGitHubAccess(service: object): service is IGitHubAccess {
    return "accessAsync" in service && typeof service.accessAsync === "function";
  }

  public static isGitRepositories(service: object): service is IGitRepositories {
    return "readRemoteAsync" in service && typeof service.readRemoteAsync === "function";
  }

  public async accessAsync(account: SharedMcpAccount, workingDirectory: string | null): Promise<SharedMcpAccess> {
    const access = this.find();
    if (Object.isNull(access))
      return SharedMcpAccess.refused(Resources.formatSharedMcpAccountInactive(account));
    const answer = await this.answerAsync(access, workingDirectory, AbortSignal.timeout(Resources.sharedMcpRequestTimeout));
    return "token" in answer ? SharedMcpAccess.granted(answer.token, null) : SharedMcpAccess.refused(answer.reason);
  }

  // The account that reaches the working folder's origin, where the GitHub module can tell it and the folder has one; else the first account.
  private async answerAsync(access: IGitHubAccess, workingDirectory: string | null, signal: AbortSignal): Promise<IGitHubGrant | IGitHubRefusal> {
    if (Object.isUndefined(access.accessForAsync) || Object.isNull(workingDirectory))
      return await access.accessAsync(signal);
    const repository = await this.repositoryOfAsync(workingDirectory, signal);
    return Object.isNull(repository) ? await access.accessAsync(signal) : await access.accessForAsync(repository, signal);
  }

  // A failed read is logged and leaves the first account, since the turn can still use it.
  private async repositoryOfAsync(folder: string, signal: AbortSignal): Promise<GitHubRepositoryQuery | null> {
    const repositories = this.findRepositories();
    if (Object.isNull(repositories))
      return null;
    try {
      const remote = await repositories.readRemoteAsync(folder, Resources.originRemote, signal);
      return Object.isNull(remote) || Object.isNull(remote.host) || Object.isNull(remote.path)
        ? null
        : new GitHubRepositoryQuery(remote.host, remote.path, folder);
    }
    catch (error) {
      this.log.write(Resources.formatSharedMcpRemoteUnreadable(CoreResources.formatFailureKind(error)));
      return null;
    }
  }
}
