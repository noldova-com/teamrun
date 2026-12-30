/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TeammateLastReply } from "@noldova/teamrun.protocol";

import type { IIdentified } from "../interfaces/i-identified";

export class SignedOutAccount implements IIdentified {
  public readonly id: string;
  public readonly label: string;
  public readonly replies: readonly TeammateLastReply[];
  public readonly last: TeammateLastReply;

  public constructor(id: string, label: string, last: TeammateLastReply, replies: readonly TeammateLastReply[]) {
    this.id = id;
    this.label = label;
    this.last = last;
    this.replies = replies;
  }

  public get teammateIds(): readonly string[] {
    return this.replies.map(t => t.teammateId);
  }
}
