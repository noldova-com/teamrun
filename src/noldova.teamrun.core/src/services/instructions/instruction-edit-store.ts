/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { InstructionKey } from "@noldova/teamrun.protocol";

import { StoredInstructionEdit } from "../../models/stored-instruction-edit.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class InstructionEditStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async readAllAsync(transaction?: SqlTransaction): Promise<readonly StoredInstructionEdit[]> {
    const records = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectInstructionEdits));
    return records.map(t => InstructionEditStore.read(t)).filter((t): t is StoredInstructionEdit => !Object.isNull(t));
  }

  public async readTextsAsync(transaction?: SqlTransaction): Promise<ReadonlyMap<string, string>> {
    return new Map((await this.readAllAsync(transaction)).filter(t => !Resources.lockedInstructions.has(t.key)).map(t => [t.key, t.text]));
  }

  private static read(record: DataRecord): StoredInstructionEdit | null {
    const key = record.readString(Resources.keyColumn);
    const known = Object.values(InstructionKey).find(t => t === key);
    return Object.isUndefined(known) ? null
      : new StoredInstructionEdit(known, record.readString(Resources.textColumn), record.readString(Resources.baseTextColumn),
        record.readString(Resources.editedAtColumn));
  }
}
