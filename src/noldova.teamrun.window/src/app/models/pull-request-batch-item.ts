/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { HostingNames, type HostPullRequestBatchEntry, PullRequestReadFailure, RepositoryBranch } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { PullRequestDeniedException } from "../exceptions/pull-request-denied.exception";
import { ChatPullRequest } from "./chat-pull-request";
import type { PullRequestBranch } from "./pull-request-branch";

export class PullRequestBatchItem {
  public readonly branch: PullRequestBranch;
  public readonly number: number | null;

  private readonly resolve: (pullRequest: ChatPullRequest | null) => void;
  private readonly reject: (error: unknown) => void;

  public constructor(branch: PullRequestBranch, number: number | null, resolve: (pullRequest: ChatPullRequest | null) => void,
    reject: (error: unknown) => void) {
    this.branch = branch;
    this.number = number;
    this.resolve = resolve;
    this.reject = reject;
  }

  public get repositoryBranch(): RepositoryBranch {
    return new RepositoryBranch(this.branch.host, this.branch.path, this.branch.branch);
  }

  public settle(entry: HostPullRequestBatchEntry | undefined): void {
    try {
      this.resolve(this.pullRequestOf(entry));
    }
    catch (error) {
      this.fail(error);
    }
  }

  public fail(error: unknown): void {
    this.reject(error);
  }

  private pullRequestOf(entry: HostPullRequestBatchEntry | undefined): ChatPullRequest | null {
    if (Object.isUndefined(entry))
      throw new RuntimeRequestException(FailureCode.Unavailable, Resources.gitHubUnavailable);
    if (!Object.isNull(entry.answer))
      return ChatPullRequest.of(entry.answer);
    if (entry.failure === PullRequestReadFailure.SignedOut)
      throw new PullRequestDeniedException(Resources.gitHubSignedOut);
    if (entry.failure === PullRequestReadFailure.NotFound) {
      if (Object.isNull(this.number))
        throw new PullRequestDeniedException(Resources.gitHubRepositoryUnseen);
      return null;
    }
    throw Object.isNull(entry.rateLimitedUntil) ? new RuntimeRequestException(FailureCode.Unavailable, Resources.gitHubUnavailable)
      : new RuntimeRequestException(FailureCode.Unavailable, Resources.gitHubRateLimited, { [HostingNames.rateLimitedUntilDetail]: entry.rateLimitedUntil });
  }
}
