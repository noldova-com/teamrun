/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FailureCode } from "@noldova/desktop.protocol";
import { type IModuleLog, MethodFailureException } from "@noldova/desktop.runtime";
import { type ISharedMcpAccountConsent, type ISharedMcpAccounts, Resources as CoreResources, SharedMcpAccess } from "@noldova/teamrun.core";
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

  private static isOnGitHub(host: string): boolean {
    return host.toLowerCase() === Resources.gitHubHost;
  }

  private static isOutsideRepository(error: unknown): boolean {
    return error instanceof MethodFailureException && error.failure.code === FailureCode.NotFound;
  }

  public async accessAsync(account: SharedMcpAccount, workingDirectory: string | null, consent: ISharedMcpAccountConsent | null): Promise<SharedMcpAccess> {
    const access = this.find();
    if (Object.isNull(access))
      return SharedMcpAccess.refused(Resources.formatSharedMcpAccountInactive(account));
    const answer = await this.answerAsync(access, workingDirectory, consent, AbortSignal.timeout(Resources.sharedMcpRequestTimeout));
    return "token" in answer ? SharedMcpAccess.granted(answer.token, null) : SharedMcpAccess.refused(answer.reason);
  }

  private async answerAsync(access: IGitHubAccess, workingDirectory: string | null, consent: ISharedMcpAccountConsent | null, signal: AbortSignal)
    : Promise<IGitHubGrant | IGitHubRefusal> {
    const repositories = this.findRepositories();
    if (Object.isUndefined(access.accessForAsync) || Object.isNull(workingDirectory) || Object.isNull(repositories))
      return await access.accessAsync(signal);
    const repository = await this.repositoryOfAsync(repositories, workingDirectory, signal);
    if (Object.isNull(repository))
      return await access.accessAsync(signal);
    const grant = await access.accessForAsync(repository, signal);
    if (!("token" in grant))
      return grant;
    const first = await access.accessAsync(signal);
    if (!("token" in first) || first.login === grant.login)
      return grant;
    return !Object.isNull(consent) && await consent.allowsAsync(grant.login, Resources.formatGitHubOrigin(repository.host, repository.path)) ? grant : first;
  }

  private async repositoryOfAsync(repositories: IGitRepositories, folder: string, signal: AbortSignal): Promise<GitHubRepositoryQuery | null> {
    try {
      const remote = await repositories.readRemoteAsync(folder, Resources.originRemote, signal);
      return Object.isNull(remote) || Object.isNull(remote.host) || Object.isNull(remote.path) || !SharedMcpAccounts.isOnGitHub(remote.host)
        ? null
        : new GitHubRepositoryQuery(remote.host, remote.path, folder);
    }
    catch (error) {
      if (!SharedMcpAccounts.isOutsideRepository(error))
        this.log.write(Resources.formatSharedMcpRemoteUnreadable(CoreResources.formatFailureKind(error)));
      return null;
    }
  }
}
