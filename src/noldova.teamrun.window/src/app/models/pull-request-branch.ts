/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostReference } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";

export class PullRequestBranch {
  public readonly host: string;
  public readonly path: string;
  public readonly branch: string;
  public readonly number: number | null;

  public constructor(host: string, path: string, branch: string, number: number | null = null) {
    this.host = host;
    this.path = path;
    this.branch = branch;
    this.number = number;
  }

  public static recorded(host: string, path: string, branch: string, number: number): PullRequestBranch {
    const recorded = new PullRequestBranch(host, path, branch, number);
    return recorded.isInFork ? recorded : new PullRequestBranch(host, path, branch);
  }

  public get key(): string {
    const key = Resources.formatPullRequestBranchKey(this.repository, this.branch);
    return Object.isNull(this.number) ? key : Resources.formatNumberedBranchKey(key, this.number);
  }

  public get isBatched(): boolean {
    return this.isOnGitHub && (!this.isInFork || !Object.isNull(this.number));
  }

  public referenceOf(number: number): HostReference {
    const end = this.path.lastIndexOf("/");
    return new HostReference(GitHubNames.moduleId, this.path.slice(0, end), this.path.slice(end + 1), number, undefined,
      this.isOnGitHub ? null : this.host);
  }

  public isSameBranch(other: PullRequestBranch): boolean {
    return this.repository === other.repository && this.branch === other.branch;
  }

  public get repository(): string {
    return Resources.formatPullRequestRepositoryKey(this.host, this.path);
  }

  private get isOnGitHub(): boolean {
    return this.host.toLowerCase() === Resources.gitHubReferenceHost;
  }

  private get isInFork(): boolean {
    return this.branch.includes(Resources.forkBranchSeparator);
  }
}
