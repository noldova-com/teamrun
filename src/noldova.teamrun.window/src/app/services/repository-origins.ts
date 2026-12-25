/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostRepositoryOrigin, RepositoryQuery } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { PullRequestBranch } from "../models/pull-request-branch";
import { RepositoryOriginRead } from "../models/repository-origin-read";

export class RepositoryOrigins {
  private readonly context: IWindowPartContext;
  private readonly now: () => number;
  private readonly reads: Map<string, RepositoryOriginRead> = new Map();

  public constructor(context: IWindowPartContext, now: () => number = () => Date.now()) {
    this.context = context;
    this.now = now;
  }

  public async originalOfAsync(branch: PullRequestBranch): Promise<PullRequestBranch | null> {
    const { path, originalPath } = await this.readAsync(branch);
    return Object.isNull(path) || Object.isNull(originalPath) ? null
      : new PullRequestBranch(branch.host, originalPath, `${Resources.formatForkBranchPrefix(path)}${branch.branch}`);
  }

  public forget(branch: PullRequestBranch): void {
    this.reads.delete(branch.repository);
  }

  public clear(): void {
    this.reads.clear();
  }

  private readAsync(branch: PullRequestBranch): Promise<HostRepositoryOrigin> {
    const known = this.reads.get(branch.repository);
    if (!Object.isUndefined(known) && known.isKept(this.now()))
      return known.answer;
    const read = new RepositoryOriginRead(this.askAsync(branch), this.now() + Resources.pullRequestBranchReadInterval);
    this.reads.set(branch.repository, read);
    return read.answer;
  }

  private async askAsync(branch: PullRequestBranch): Promise<HostRepositoryOrigin> {
    return HostRepositoryOrigin.fromJson(await this.context.requestAsync(GitHubNames.readRepositoryOriginMethod,
      new RepositoryQuery(branch.host, branch.path).toJson()));
  }
}
