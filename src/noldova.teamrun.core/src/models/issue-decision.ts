/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IssueAddress } from "./issue-address.js";
import { IssueWork } from "./issue-work.js";

export class IssueDecision {
  public readonly address: IssueAddress;
  public readonly teammateId: string | null;
  public readonly decidedAt: string;

  public constructor(address: IssueAddress, teammateId: string | null, decidedAt: string) {
    this.address = address;
    this.teammateId = teammateId;
    this.decidedAt = decidedAt;
  }

  public get key(): string {
    return IssueWork.keyOf(this.address.host, this.address.path, this.address.number);
  }

  public isHeld(settled: ReadonlyMap<string, string>): boolean {
    return this.decidedAt > (settled.get(this.key) ?? String.empty);
  }
}
