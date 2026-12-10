/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ApprovalsService, type DatabaseContext } from "@noldova/teamrun.core";
import type { Approval } from "@noldova/teamrun.protocol";

export class FailingApprovals extends ApprovalsService {
  private readonly error: Error;

  public constructor(context: DatabaseContext, error: Error) {
    super(context);
    this.error = error;
  }

  public override insertAsync(_approval: Approval, _transaction?: SqlTransaction): Promise<void> {
    return Promise.reject(this.error);
  }
}
