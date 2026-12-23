/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IWindowPartContext, SettingNoteAction } from "@noldova/desktop.window";
import { DailyBackup, EventName, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TimeFormatService } from "./time-format.service";

export class DailyBackupNote {
  private static readonly notes: WeakMap<IWindowPartContext, DailyBackupNote> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly times: TimeFormatService = new TimeFormatService();
  private readonly releases: readonly (() => void)[];
  private backup: DailyBackup | null = null;
  private reading: number = 0;

  private constructor(context: IWindowPartContext) {
    this.context = context;
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.DailyBackupChanged), () => this.read()),
      context.onSettingChanged(Resources.dateTimeFormatSetting, () => this.show())
    ];
    this.read();
  }

  public static register(context: IWindowPartContext): void {
    DailyBackupNote.notes.set(context, new DailyBackupNote(context));
  }

  public static reload(context: IWindowPartContext): void {
    DailyBackupNote.notes.get(context)?.read();
  }

  public static release(context: IWindowPartContext): void {
    DailyBackupNote.notes.get(context)?.stop();
    DailyBackupNote.notes.delete(context);
  }

  public static hasKept(context: IWindowPartContext): boolean {
    return (DailyBackupNote.notes.get(context)?.backup?.kept.length ?? 0) > 0;
  }

  public static canLetGo(context: IWindowPartContext): boolean {
    return DailyBackupNote.notes.get(context)?.backup?.kept.some(t => !Object.isNull(t.id)) === true;
  }

  private stop(): void {
    this.reading++;
    for (const release of this.releases)
      release();
  }

  private read(): void {
    const reading = ++this.reading;
    void this.context.requestAsync(Resources.formatQualifiedName(MethodName.DailyBackupRead), null).then(t => {
      if (reading !== this.reading)
        return;
      this.backup = DailyBackup.fromJson(t);
      this.show();
    }).catch(() => undefined);
  }

  private show(): void {
    if (!Object.isNull(this.backup))
      this.context.setSettingNote(Resources.dailyBackupSetting, this.textOf(this.backup), DailyBackupNote.actionOf(this.backup));
  }

  private textOf(backup: DailyBackup): string {
    const none = backup.kept.length === 0 ? Resources.noDailyBackup : null;
    const last = Object.isNull(backup.madeAt) || Object.isNull(backup.size) ? none
      : Resources.formatDailyBackup(this.times.dateTime(backup.madeAt), Resources.formatFileSize(backup.size));
    const kept = backup.kept.length === 0 ? null
      : Resources.formatKeptBackups(backup.kept.length, Resources.formatFileSize(backup.kept.reduce((sum, t) => sum + t.size, 0)),
        !Object.isNull(backup.stoppedSince));
    return [backup.problem, kept, last].filter(t => !Object.isNull(t)).join(Resources.backupNoteSeparator);
  }

  private static actionOf(backup: DailyBackup): SettingNoteAction | null {
    const count = backup.kept.filter(t => !Object.isNull(t.id)).length;
    if (count > 0)
      return new SettingNoteAction(count === 1 ? Resources.letBackupGoLabel : Resources.letBackupsGoLabel, Resources.letBackupsGoCommand);
    return backup.kept.length === 0 ? null : new SettingNoteAction(Resources.showInFolderLabel, Resources.showKeptBackupCommand);
  }
}
