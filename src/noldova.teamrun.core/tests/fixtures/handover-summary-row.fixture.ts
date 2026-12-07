/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { Resources } from "@noldova/teamrun.core";

export class HandoverSummaryRow {
  private readonly chatId: string;
  private readonly teammateId: string;
  private readonly through: number;
  private readonly text: string;

  public constructor(chatId: string, teammateId: string, through: number, text: string) {
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.through = through;
    this.text = text;
  }

  public async saveAsync(connection: SqlConnection): Promise<void> {
    await connection.executeAsync(new SqlQuery(Resources.upsertHandoverSummary, [this.chatId, this.teammateId, this.through, this.text, "fake"]));
  }
}
