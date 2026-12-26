/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { IssueName } from "../../models/issue-name.js";
import { Resources } from "../../resources.js";

export class IssueNameReader {
  public static namesIn(text: string): readonly IssueName[] {
    const names = new Map<string, IssueName>();
    for (const [, host, repository, number] of text.matchAll(Resources.issueAddressPattern))
      IssueNameReader.add(names, String(host), String(repository), String(number));
    for (const match of text.matchAll(Resources.issueNumberPattern)) {
      const before = text.slice(Math.max(0, match.index - Resources.issueRepositoryLength), match.index);
      const [, repository] = Resources.issueRepositoryPattern.exec(before) ?? [];
      if (!Object.isUndefined(repository))
        IssueNameReader.add(names, String.empty, repository, String(match[1]));
    }
    return [...names.values()];
  }

  public static numbersIn(branch: string): readonly number[] {
    return [...new Set([...branch.matchAll(Resources.branchIssuePattern)].map(t => Number(t[1])))].filter(t => t > 0);
  }

  public static numbersOf(text: string, host: string, path: string): readonly number[] {
    return [...new Set(IssueNameReader.namesIn(text).filter(t => t.isIn(host, path)).map(t => t.number))];
  }

  private static add(names: Map<string, IssueName>, host: string, repository: string, number: string): void {
    const name = new IssueName(host, repository, Number(number));
    if (name.number > 0)
      names.set(`${name.host}/${name.repository}#${name.number}`, name);
  }
}
