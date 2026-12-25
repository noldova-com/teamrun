/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleDatabase } from "@noldova/desktop.runtime";
import type { DataSource } from "@noldova/context.data";
import { SqlProvider } from "@noldova/context.data.sql";
import { NodeTimer } from "@noldova/teamrun.core";

import { DiskWaits } from "./disk-waits.js";
import { HeldRuntime } from "./held-runtime.js";
import { ModuleDatabaseConnection } from "./module-database-connection.js";
import { SaveLog } from "./save-log.js";

export class ModuleDatabaseProvider extends SqlProvider {
  private readonly database: IModuleDatabase;
  private readonly waits: DiskWaits;
  private readonly log: SaveLog;
  private readonly held: HeldRuntime;

  public constructor(database: IModuleDatabase, waits: DiskWaits = new DiskWaits(new NodeTimer()), log: SaveLog = new SaveLog(),
    held: HeldRuntime = new HeldRuntime()) {
    super();

    this.database = database;
    this.waits = waits;
    this.log = log;
    this.held = held;
  }

  public override openConnection(dataSource: DataSource): ModuleDatabaseConnection {
    return new ModuleDatabaseConnection(dataSource, this.database, this.waits, this.log, this.held);
  }
}
