/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WaitingNote } from "./waiting-note";

export class RequestOutOfSight {
  public readonly approvalId: string;
  public readonly note: WaitingNote;
  public readonly others: number;

  public constructor(approvalId: string, note: WaitingNote, others: number) {
    this.approvalId = approvalId;
    this.note = note;
    this.others = others;
  }
}
