/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Approval, ApprovalContentReadParams, ChatIdParams, ContentRange } from "@noldova/teamrun.protocol";

export interface IApprovalsService {
  listPendingAllAsync(transaction?: SqlTransaction, afterId?: string | null): Promise<readonly Approval[]>;
  listUnsentAnswersAsync(transaction?: SqlTransaction): Promise<readonly Approval[]>;
  listAsync(params: ChatIdParams, afterId?: string | null, messageId?: string | null): Promise<readonly Approval[]>;
  findAsync(approvalId: string, transaction?: SqlTransaction): Promise<Approval | null>;
  readContentAsync(params: ApprovalContentReadParams): Promise<readonly ContentRange[]>;
  listPendingAsync(messageId: string, transaction?: SqlTransaction): Promise<readonly Approval[]>;
  insertAsync(approval: Approval, transaction?: SqlTransaction): Promise<void>;
  updateAsync(approval: Approval, transaction?: SqlTransaction): Promise<void>;
  updatePendingAsync(approval: Approval): Promise<boolean>;
}
