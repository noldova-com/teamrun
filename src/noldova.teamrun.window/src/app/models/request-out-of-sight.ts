/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Approval } from "@noldova/teamrun.protocol";

import type { WaitingNote } from "./waiting-note";

export class RequestOutOfSight {
  public readonly approval: Approval;
  public readonly note: WaitingNote;

  public constructor(approval: Approval, note: WaitingNote) {
    this.approval = approval;
    this.note = note;
  }

  public get id(): string {
    return this.approval.id;
  }
}
