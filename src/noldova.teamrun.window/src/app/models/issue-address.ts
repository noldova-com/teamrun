/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { HostItem, HostReference } from "@noldova/git.hosting.protocol";
import type { TeammateIssue } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { PullRequestBranch } from "./pull-request-branch";

export class IssueAddress {
  public readonly host: string;
  public readonly path: string;
  public readonly number: number;

  public constructor(host: string, path: string, number: number) {
    this.host = host;
    this.path = path;
    this.number = number;
  }

  public static parse(text: string): IssueAddress | null {
    const address = text.trim().replace(Resources.issueNamePattern, Resources.gitHubIssueAddress);
    const [, host, path, number] = Resources.issueAddressPattern.exec(address) ?? [];
    return Object.isUndefined(host) || Number(number) === 0 ? null : new IssueAddress(host, String(path), Number(number));
  }

  public static ofItem(item: HostItem): IssueAddress {
    const { place, owner, repository, number } = item.reference;
    return new IssueAddress(place ?? Resources.gitHubReferenceHost, Resources.formatIssueRepository(owner, repository), number);
  }

  public static numberOf(text: string): number | null {
    const [, number] = Resources.issueNumberPattern.exec(text.trim()) ?? [];
    return Object.isUndefined(number) || Number(number) === 0 ? null : Number(number);
  }

  public get url(): string {
    return Resources.formatIssueUrl(this.host, this.path, this.number);
  }

  public get name(): string {
    return Resources.formatIssueName(this.path, this.number);
  }

  public isOf(issue: TeammateIssue): boolean {
    return issue.number === this.number && issue.host.toLowerCase() === this.host.toLowerCase() && issue.path.toLowerCase() === this.path.toLowerCase();
  }

  public toReference(): HostReference {
    return new PullRequestBranch(this.host, this.path, String.empty).referenceOf(this.number);
  }
}
