/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HostItem } from "@noldova/git.hosting.protocol";

import { SourceFailure } from "./source-failure";

export class OpenIssueList {
  public static readonly reading: OpenIssueList = new OpenIssueList([], [], true);
  public static readonly none: OpenIssueList = new OpenIssueList([], [], false);

  public readonly items: readonly HostItem[];
  public readonly unread: readonly SourceFailure[];
  public readonly isPending: boolean;

  public constructor(items: readonly HostItem[], unread: readonly SourceFailure[], isPending: boolean) {
    this.items = [...items];
    this.unread = SourceFailure.unique(unread);
    this.isPending = isPending;
  }

  public get failures(): readonly string[] {
    return [...new Set(this.unread.map(t => t.text))];
  }

  public withoutFailures(): OpenIssueList {
    return new OpenIssueList(this.items, [], this.isPending);
  }
}
