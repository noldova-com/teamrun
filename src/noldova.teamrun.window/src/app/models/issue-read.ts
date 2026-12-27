/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type HostItem, type HostReference, ReferenceKind, ReferenceState } from "@noldova/git.hosting.protocol";
import type { TeammateIssue } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { PullRequestBranch } from "./pull-request-branch";

export class IssueRead {
  private readonly branch: PullRequestBranch;
  private named: TeammateIssue;
  private readFor: string | null = null;
  private answeredFor: string | null = null;
  private dueAt: number = 0;

  public readonly reference: HostReference;
  public readonly path: string;
  public item: HostItem | null = null;
  public failure: string | null = null;
  public isKnown: boolean = false;
  public isSettled: boolean = false;

  private constructor(issue: TeammateIssue) {
    this.named = issue;
    this.path = issue.path;
    this.branch = new PullRequestBranch(issue.host, issue.path, String.empty);
    this.reference = this.branch.referenceOf(issue.number);
  }

  public static of(issue: TeammateIssue): IssueRead | null {
    try {
      return new IssueRead(issue);
    }
    catch {
      return null;
    }
  }

  public static keyOf(issue: TeammateIssue): string {
    return IssueRead.nameOf(issue.host, issue.path, issue.number);
  }

  public static nameOf(host: string, path: string, number: number): string {
    return Resources.formatNumberedBranchKey(Resources.formatPullRequestRepositoryKey(host, path), number);
  }

  public get teammateId(): string {
    return this.named.teammateId;
  }

  public get issue(): TeammateIssue {
    return this.named;
  }

  public get isBatched(): boolean {
    return this.branch.isBatched;
  }

  public get repository(): string {
    return this.branch.repository;
  }

  public get isOpenIssue(): boolean {
    return this.item?.kind === ReferenceKind.Issue && this.item.state === ReferenceState.Open;
  }

  public get isOver(): boolean {
    return !Object.isNull(this.item) && !this.isOpenIssue && !this.isSettled && this.answeredFor === this.named.newestAt;
  }

  public startOver(): IssueRead {
    return new IssueRead(this.named);
  }

  public nameAgain(issue: TeammateIssue): void {
    this.named = issue;
  }

  public dueIn(now: number): number {
    if (this.named.newestAt !== this.readFor)
      return 0;
    return this.isSettled ? Infinity : Math.max(0, this.dueAt - now);
  }

  public start(): void {
    this.readFor = this.named.newestAt;
    this.answeredFor = null;
    this.isSettled = false;
  }

  public answer(item: HostItem | null, dueAt: number): void {
    this.item = item;
    this.answeredFor = this.readFor;
    this.failure = null;
    this.isKnown = true;
    this.dueAt = dueAt;
  }

  public fail(failure: string, dueAt: number): void {
    this.failure = failure;
    this.dueAt = dueAt;
  }
}
