/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMethodHandler, IModuleDailyBackup, RequestContext } from "@noldova/desktop.runtime";
import type { JsonValue } from "@noldova/context.json";
import { DailyBackupLetGoParams } from "@noldova/teamrun.protocol";

export class DailyBackupLetGoMethod implements IMethodHandler {
  private readonly backup: IModuleDailyBackup;

  public constructor(backup: IModuleDailyBackup) {
    this.backup = backup;
  }

  public async handleAsync(request: RequestContext): Promise<JsonValue> {
    return await this.backup.letGoAsync(DailyBackupLetGoParams.fromJson(request.payload).backupIds);
  }
}
