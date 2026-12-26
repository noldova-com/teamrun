/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { TeammateIssue } from "@noldova/teamrun.protocol";

import type { IssueMention } from "../../models/issue-mention.js";
import { IssueWork } from "../../models/issue-work.js";

export class TeammateIssues {
  public static listOf(mentions: readonly IssueMention[], works: readonly IssueWork[], settled: ReadonlyMap<string, string>): readonly TeammateIssue[] {
    const named = Map.groupBy(mentions, t => TeammateIssues.keyOf(t.teammateId, t.name.number));
    const owners = new Map<string, IssueWork>();
    const latest = new Map<string, string>();
    for (const work of works) {
      const own = (named.get(TeammateIssues.keyOf(work.teammateId, work.number)) ?? []).filter(t => t.name.isIn(work.host, work.path));
      if (own.length === 0)
        continue;
      const namedAt = own.reduce((last, t) => TeammateIssues.laterOf(last, t.namedAt), String.empty);
      const owner = owners.get(work.key);
      if (Object.isUndefined(owner) || namedAt > owner.namedAt)
        owners.set(work.key, new IssueWork(work.teammateId, work.host, work.path, work.number, namedAt));
      latest.set(work.key, TeammateIssues.laterOf(latest.get(work.key) ?? String.empty, TeammateIssues.laterOf(namedAt, work.namedAt)));
    }
    return [...owners].map(([key, t]) => new TeammateIssue(t.teammateId, t.host, t.path, t.number, t.namedAt, String(latest.get(key))))
      .filter(t => t.newestAt > (settled.get(IssueWork.keyOf(t.host, t.path, t.number)) ?? String.empty))
      .toSorted((a, b) => TeammateIssues.compare(b.namedAt, a.namedAt) || b.number - a.number);
  }

  private static keyOf(teammateId: string, number: number): string {
    return `${teammateId}#${number}`;
  }

  private static laterOf(a: string, b: string): string {
    return a > b ? a : b;
  }

  private static compare(a: string, b: string): number {
    return a === b ? 0 : a > b ? 1 : -1;
  }
}
