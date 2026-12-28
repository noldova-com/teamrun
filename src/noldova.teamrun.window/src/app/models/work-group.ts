/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

import type { ChatPullRequest } from "./chat-pull-request";
import type { NumberedPullRequest } from "./numbered-pull-request";
import { OpenIssueList } from "./open-issue-list";
import type { SourceFailure } from "./source-failure";

export class WorkGroup {
  public readonly key: string;
  public readonly name: string;
  public readonly teammate: Teammate | null;
  public readonly isChat: boolean;
  public readonly items: readonly ChatPullRequest[];
  public readonly asked: readonly ChatPullRequest[];
  public readonly numbered: readonly NumberedPullRequest[];
  public readonly unread: readonly SourceFailure[];
  public readonly isPending: boolean;
  public readonly issues: OpenIssueList;

  public constructor(key: string, name: string, teammate: Teammate | null, isChat: boolean, items: readonly ChatPullRequest[],
    asked: readonly ChatPullRequest[], numbered: readonly NumberedPullRequest[], unread: readonly SourceFailure[], isPending: boolean,
    issues: OpenIssueList = OpenIssueList.none) {
    this.key = key;
    this.name = name;
    this.teammate = teammate;
    this.isChat = isChat;
    this.items = [...items];
    this.asked = [...asked];
    this.numbered = [...numbered];
    this.unread = [...unread];
    this.isPending = isPending;
    this.issues = issues;
  }

  public get isEmpty(): boolean {
    return this.total === 0 && this.asked.length === 0 && this.issues.items.length === 0 && this.unread.length === 0;
  }

  public get total(): number {
    return this.items.length + this.numbered.length;
  }

  public get issueCount(): number {
    return this.issues.isPending ? 0 : this.issues.items.length;
  }

  public get failing(): number {
    return this.items.filter(t => t.isFailing).length;
  }
}
