/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMethodHandler, IModuleDailyBackup } from "@noldova/desktop.runtime";
import type { JsonValue } from "@noldova/context.json";
import { DailyBackup } from "@noldova/teamrun.protocol";

export class DailyBackupMethod implements IMethodHandler {
  private readonly backup: IModuleDailyBackup;

  public constructor(backup: IModuleDailyBackup) {
    this.backup = backup;
  }

  public async handleAsync(): Promise<JsonValue> {
    const status = await this.backup.readStatusAsync();
    return new DailyBackup(status.file, status.madeAt, status.size, status.problem).toJson();
  }
}
