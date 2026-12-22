/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { GitHubNames } from "@noldova/git.github.protocol";
import { HostReference } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";

export class PullRequestBranch {
  public readonly host: string;
  public readonly path: string;
  public readonly branch: string;

  public constructor(host: string, path: string, branch: string) {
    this.host = host;
    this.path = path;
    this.branch = branch;
  }

  public get key(): string {
    return Resources.formatPullRequestBranchKey(this.repository, this.branch);
  }

  public get isBatched(): boolean {
    return this.host.toLowerCase() === Resources.gitHubReferenceHost;
  }

  public referenceOf(number: number): HostReference {
    const end = this.path.lastIndexOf("/");
    return new HostReference(GitHubNames.moduleId, this.path.slice(0, end), this.path.slice(end + 1), number, undefined,
      this.isBatched ? null : this.host);
  }

  public get repository(): string {
    return Resources.formatPullRequestRepositoryKey(this.host, this.path);
  }
}
