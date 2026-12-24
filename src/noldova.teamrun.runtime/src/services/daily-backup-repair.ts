/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";

import type { IDailyBackupRepair } from "@noldova/desktop.runtime";
import { BackupContents, type DatabaseContext, MissingValues } from "@noldova/teamrun.core";

export class DailyBackupRepair implements IDailyBackupRepair {
  public readonly script: string = MissingValues.script;
  private readonly database: DatabaseContext;

  public constructor(database: DatabaseContext) {
    this.database = database;
  }

  public async repairAsync(backup: string, missing: string, signal: AbortSignal): Promise<void> {
    const older = new DatabaseSync(backup, { readOnly: true });
    try {
      await this.database.bringBackValuesAsync(missing, new BackupContents(older), signal);
    }
    finally {
      older.close();
    }
  }
}
