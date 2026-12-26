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

export class TeammateIssueList {
  public readonly issues: readonly TeammateIssue[];

  public constructor(issues: readonly TeammateIssue[]) {
    this.issues = [...issues];
  }

  public static fromJson(value: unknown, path?: string): TeammateIssueList {
    return new TeammateIssueList(JsonReader.fromValue(value, path).readObjectArray(Resources.issuesField).map(t => TeammateIssue.fromReader(t)));
  }

  public toJson(): JsonObject {
    return { [Resources.issuesField]: this.issues.map(t => t.toJson()) };
  }
}
