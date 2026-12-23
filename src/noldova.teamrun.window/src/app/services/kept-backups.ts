/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Confirmation, type IWindowPartContext } from "@noldova/desktop.window";
import { DailyBackup, DailyBackupLetGoParams, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { BackupStillKeptException } from "../exceptions/backup-still-kept.exception";
import { TimeFormatService } from "./time-format.service";

export class KeptBackups {
  private readonly context: IWindowPartContext;
  private readonly times: TimeFormatService = new TimeFormatService();

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public async letGoAsync(): Promise<void> {
    const asked = (await this.readAsync()).kept.filter(t => !Object.isNull(t.id));
    const names = asked.map(t => this.times.dateTime(t.madeAt));
    if (asked.length === 0 || !await this.context.confirmAsync(new Confirmation(Resources.formatLetBackupsGoTitle(names.length),
      Resources.formatLetBackupsGoText(names), Resources.formatLetBackupsGoLabel(names.length), true)))
      return;
    const ids = asked.map(t => t.id).filter(t => !Object.isNull(t));
    if (await this.context.requestAsync(Resources.formatQualifiedName(MethodName.DailyBackupLetGo), new DailyBackupLetGoParams(ids).toJson()) !== true)
      throw new BackupStillKeptException();
  }

  public async showAsync(): Promise<void> {
    const { kept } = await this.readAsync();
    const shown = kept.find(t => Object.isNull(t.id)) ?? kept[0];
    if (!Object.isUndefined(shown))
      await this.context.showInFolderAsync(shown.file);
  }

  private async readAsync(): Promise<DailyBackup> {
    return DailyBackup.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.DailyBackupRead), null));
  }
}
