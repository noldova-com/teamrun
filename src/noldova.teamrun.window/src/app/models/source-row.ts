/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { LineClaim } from "./line-claim";
import type { SourceMember } from "./source-member";

export class SourceRow {
  public constructor(public readonly message: Message, public readonly member: SourceMember | null, public readonly isTurnHidden: boolean,
    public readonly answers: Message | null, public readonly sentCount: number, public readonly claim: LineClaim | null) {
  }

  public get hasOwnWake(): boolean {
    return this.answers === this.message;
  }

  public get isPassed(): boolean {
    return this.isTurnHidden || !Object.isNull(this.answers) && !this.hasOwnWake;
  }

  public get isFoldable(): boolean {
    return !Object.isNull(this.member) && !this.member.hasNote;
  }
}
