/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";

import type { IDailyBackupRepair } from "@noldova/desktop.runtime";
import { type DatabaseContext, MissingValuesRepair } from "@noldova/teamrun.core";

import { BackupContents } from "./backup-contents.js";

export class DailyBackupRepair implements IDailyBackupRepair {
  public readonly script: string = MissingValuesRepair.script;
  private readonly database: DatabaseContext;

  public constructor(database: DatabaseContext) {
    this.database = database;
  }

  public async repairAsync(backup: string, missing: string, signal: AbortSignal): Promise<boolean> {
    const older = new DatabaseSync(backup, { readOnly: true });
    try {
      return await this.database.bringBackValuesAsync(missing, new BackupContents(older), signal);
    }
    finally {
      older.close();
    }
  }
}
