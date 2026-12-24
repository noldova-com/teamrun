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
    if (asked.length === 0 || !await this.context.confirmAsync(new Confirmation(Resources.formatLetBackupsGoTitle(asked.length),
      this.describe(asked.map(t => t.madeAt)), Resources.formatLetBackupsGoLabel(asked.length), true)))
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

  private describe(times: readonly string[]): string {
    const days = new Set(times.map(t => new Date(t).toDateString()));
    if (days.size < times.length)
      return Resources.formatLetBackupsGoText(times.map(t => this.times.dateTime(t)), Resources.wholeDatesSeparator);
    if (new Set(times.map(t => new Date(t).getFullYear())).size > 1)
      return Resources.formatLetBackupsGoText(times.map(t => this.times.date(t)), Resources.wholeDatesSeparator);
    return Resources.formatLetBackupsGoText([...times.slice(0, -1).map(t => this.times.shortDate(t)), ...times.slice(-1).map(t => this.times.date(t))],
      Resources.shortDatesSeparator);
  }

  private async readAsync(): Promise<DailyBackup> {
    return DailyBackup.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.DailyBackupRead), null));
  }
}
