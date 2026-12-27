/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { IssueWork } from "./issue-work.js";

export class IssueDecision {
  public readonly work: IssueWork;
  public readonly isGiven: boolean;

  public constructor(work: IssueWork, isGiven: boolean) {
    this.work = work;
    this.isGiven = isGiven;
  }
}
