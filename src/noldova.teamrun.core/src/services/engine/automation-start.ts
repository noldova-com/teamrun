/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import { ErrorCode, type Message } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { ISendTie } from "../../interfaces/i-send-tie.js";
import type { EndedSession } from "../../models/ended-session.js";
import { Resources } from "../../resources.js";

export class AutomationStart implements ISendTie {
  private readonly endSessionAsync: ((transaction: SqlTransaction) => Promise<EndedSession>) | null;
  private readonly keepAsync: (reply: Message, transaction: SqlTransaction) => Promise<void>;
  private readonly tellEnded: (ended: EndedSession) => void;
  private ended: EndedSession | null = null;

  public constructor(endSessionAsync: ((transaction: SqlTransaction) => Promise<EndedSession>) | null,
    keepAsync: (reply: Message, transaction: SqlTransaction) => Promise<void>, tellEnded: (ended: EndedSession) => void) {
    this.endSessionAsync = endSessionAsync;
    this.keepAsync = keepAsync;
    this.tellEnded = tellEnded;
  }

  public async beforeAsync(transaction: SqlTransaction): Promise<void> {
    if (!Object.isNull(this.endSessionAsync))
      this.ended = await this.endSessionAsync(transaction);
  }

  public async afterAsync([reply]: readonly Message[], transaction: SqlTransaction): Promise<void> {
    if (Object.isUndefined(reply))
      throw new ServiceException(ErrorCode.Conflict, Resources.automationNoReply, []);
    await this.keepAsync(reply, transaction);
  }

  public saved(): void {
    if (!Object.isNull(this.ended))
      this.tellEnded(this.ended);
  }
}
