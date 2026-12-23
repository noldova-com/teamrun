/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import { Resources } from "../resources.js";
import type { DiskRoom } from "./disk-room.js";
import { MessageChangeCut } from "./message-change-cut.js";
import { StoredValues } from "./messages/stored-values.js";
import type { StepPace } from "./step-pace.js";
import { SteppedWork } from "./stepped-work.js";
import { UnflushedTransaction } from "./unflushed-transaction.js";

export class MessageCompaction extends SteppedWork {
  private readonly stored: StoredValues;
  private readonly room: DiskRoom;
  private readonly unreadable: Set<string> = new Set();

  public constructor(connection: SqlConnection, stored: StoredValues, room: DiskRoom, pace?: StepPace) {
    super(connection, pace);
    this.stored = stored;
    this.room = room;
  }

  public get unreadableCount(): number {
    return this.unreadable.size;
  }

  protected override async takeStepAsync(budget: number): Promise<boolean> {
    this.room.require();
    return await UnflushedTransaction.runAsync(this.connection, t => this.compactNextAsync(t, budget)) || await super.takeStepAsync(budget);
  }

  protected override async stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean> {
    if (await this.compactNextAsync(transaction, budget))
      return true;
    const [owed] = await transaction.queryAsync(new SqlQuery(Resources.selectOwedCompaction));
    if (!Object.isUndefined(owed))
      await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [Resources.compactWork, owed.readInteger(Resources.generationColumn)]));
    return false;
  }

  private async compactNextAsync(transaction: SqlTransaction, budget: number): Promise<boolean> {
    const [owed] = await transaction.queryAsync(new SqlQuery(Resources.selectOwedCompaction));
    if (Object.isUndefined(owed))
      return false;
    const position = owed.readInteger(Resources.positionColumn);
    const end = SteppedWork.endOf(await transaction.queryAsync(new SqlQuery(Resources.selectCompactionStepRows, [position, Resources.indexStepRows])), budget);
    if (Object.isNull(end))
      return false;
    let isCompacted = false;
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectCompactedMessages, [position, end]))) {
      const id = record.readString(Resources.idColumn);
      if (!MessageChangeCut.isReadable(record)) {
        this.unreadable.add(id);
        continue;
      }
      if (StoredValues.hasStored(record))
        continue;
      const compact = await this.stored.compactAsync(id, record.readString(Resources.jsonColumn), transaction);
      if (!Object.isNull(compact.storedLength)) {
        await transaction.executeAsync(new SqlQuery(Resources.compactMessage, [compact.json, compact.storedLength, id]));
        isCompacted = true;
      }
    }
    if (isCompacted)
      await transaction.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.vacuumWork]));
    await transaction.executeAsync(new SqlQuery(Resources.advanceCompaction, [end]));
    return true;
  }
}
