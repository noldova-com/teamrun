/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";
import type { IssueAddress } from "./issue-address";

export class GivenIssueNote {
  public readonly groupKey: string;
  public readonly address: IssueAddress;

  public constructor(groupKey: string, address: IssueAddress) {
    this.groupKey = groupKey;
    this.address = address;
  }

  public get repository(): string {
    return Resources.formatPullRequestRepositoryKey(this.address.host, this.address.path).toLowerCase();
  }
}
