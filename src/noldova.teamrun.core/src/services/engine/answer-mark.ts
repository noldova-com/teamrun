/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Approval } from "@noldova/teamrun.protocol";

import type { IApprovalsService } from "../../interfaces/i-approvals.service.js";
import type { ISendMark } from "../../interfaces/i-send-mark.js";

export class AnswerMark implements ISendMark {
  private readonly approvals: IApprovalsService;
  private readonly unsent: Approval;

  public readonly sent: Approval;

  public constructor(approvals: IApprovalsService, unsent: Approval, sent: Approval) {
    this.approvals = approvals;
    this.unsent = unsent;
    this.sent = sent;
  }

  public storeAsync(transaction: SqlTransaction): Promise<void> {
    return this.approvals.updateAsync(this.sent, transaction);
  }

  public takeBackAsync(transaction: SqlTransaction): Promise<void> {
    return this.approvals.updateAsync(this.unsent, transaction);
  }
}
