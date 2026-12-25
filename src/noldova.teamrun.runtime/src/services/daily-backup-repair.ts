/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";

import type { IDailyBackupRepair } from "@noldova/desktop.runtime";
import { BackupContents, type DatabaseContext, HeldDatabases, type IEventSink, MissingValues } from "@noldova/teamrun.core";
import { Event, EventName } from "@noldova/teamrun.protocol";

export class DailyBackupRepair implements IDailyBackupRepair {
  public readonly script: string = MissingValues.script;
  private readonly database: DatabaseContext;
  private readonly events: IEventSink;

  public constructor(database: DatabaseContext, events: IEventSink) {
    this.database = database;
    this.events = events;
  }

  public async repairAsync(backup: string, missing: string, signal: AbortSignal): Promise<void> {
    const held = new HeldDatabases(() => [backup]);
    try {
      await this.readAsync(backup, missing, signal);
    }
    finally {
      held[Symbol.dispose]();
    }
  }

  private async readAsync(backup: string, missing: string, signal: AbortSignal): Promise<void> {
    const older = new DatabaseSync(backup, { readOnly: true });
    try {
      if (await this.database.bringBackValuesAsync(missing, new BackupContents(older), signal) > 0)
        this.events.publish(new Event(EventName.StateResyncRequested, null));
    }
    finally {
      older.close();
    }
  }
}
