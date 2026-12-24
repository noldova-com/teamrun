/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class RestorableBackup {
  private readonly context: IWindowPartContext;

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public async existsAsync(): Promise<boolean> {
    return !Object.isNull(await this.findAsync());
  }

  public async askAsync(): Promise<boolean> {
    const madeAt = await this.findAsync();
    if (Object.isNull(madeAt))
      return false;
    await this.context.runCommandAsync(Resources.restoreDatabaseCommand,
      { [Resources.restoredModuleArgument]: Resources.moduleId, [Resources.backupMadeAtArgument]: madeAt });
    return true;
  }

  private async findAsync(): Promise<string | null> {
    const madeAt = await this.context.requestAsync(Resources.formatQualifiedName(MethodName.RestorableBackupRead), null);
    return Object.isString(madeAt) ? madeAt : null;
  }
}
