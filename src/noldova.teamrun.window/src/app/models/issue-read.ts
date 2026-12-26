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
  private owner: string;
  private namedAt: string;
  private readNamedAt: string | null = null;
  private dueAt: number = 0;

  public readonly reference: HostReference;
  public readonly host: string;
  public readonly path: string;
  public item: HostItem | null = null;
  public failure: string | null = null;
  public isKnown: boolean = false;
  public isSettled: boolean = false;

  public constructor(issue: TeammateIssue) {
    this.owner = issue.teammateId;
    this.host = issue.host;
    this.path = issue.path;
    this.namedAt = issue.namedAt;
    this.branch = new PullRequestBranch(issue.host, issue.path, String.empty);
    this.reference = this.branch.referenceOf(issue.number);
  }

  public static keyOf(issue: TeammateIssue): string {
    return Resources.formatNumberedBranchKey(Resources.formatPullRequestRepositoryKey(issue.host, issue.path), issue.number);
  }

  public get teammateId(): string {
    return this.owner;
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
    return !Object.isNull(this.item) && !this.isOpenIssue && !this.isSettled;
  }

  public nameAgain(issue: TeammateIssue): void {
    this.owner = issue.teammateId;
    this.namedAt = issue.namedAt;
  }

  public dueIn(now: number): number {
    if (this.namedAt !== this.readNamedAt)
      return 0;
    return this.isSettled ? Infinity : Math.max(0, this.dueAt - now);
  }

  public start(): void {
    this.readNamedAt = this.namedAt;
    this.isSettled = false;
  }

  public answer(item: HostItem | null, dueAt: number): void {
    this.item = item;
    this.failure = null;
    this.isKnown = true;
    this.dueAt = dueAt;
  }

  public fail(failure: string, dueAt: number): void {
    this.failure = failure;
    this.dueAt = dueAt;
  }
}
