/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { TeammateIssue } from "../teammate-issue.js";
import { UnreadCommits } from "../unread-commits.js";

export class TeammateIssueList {
  public readonly issues: readonly TeammateIssue[];
  public readonly unreadCommits: readonly UnreadCommits[];

  public constructor(issues: readonly TeammateIssue[], unreadCommits: readonly UnreadCommits[] = []) {
    this.issues = [...issues];
    this.unreadCommits = [...unreadCommits];
  }

  public static fromJson(value: unknown, path?: string): TeammateIssueList {
    const reader = JsonReader.fromValue(value, path);
    return new TeammateIssueList(reader.readObjectArray(Resources.issuesField).map(t => TeammateIssue.fromReader(t)),
      reader.readObjectArray(Resources.unreadCommitsField).map(t => UnreadCommits.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.issuesField]: this.issues.map(t => t.toJson()),
      [Resources.unreadCommitsField]: this.unreadCommits.map(t => t.toJson())
    };
  }
}
