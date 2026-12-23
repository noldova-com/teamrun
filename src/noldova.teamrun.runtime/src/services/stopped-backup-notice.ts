/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandRun, NotificationAction, NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { DailyBackupStatus, IModuleDailyBackup, NotificationHandle } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Resources as CoreResources, type StoppedBackupStore } from "@noldova/teamrun.core";

import type { INotificationContext } from "../interfaces/i-notification-context.js";
import { Resources } from "../resources.js";
import type { WrittenTimes } from "./written-times.js";

export class StoppedBackupNotice implements Disposable {
  private readonly context: INotificationContext;
  private readonly backup: IModuleDailyBackup;
  private readonly store: StoppedBackupStore;
  private readonly times: WrittenTimes;
  private readonly release: () => void;
  private posted: NotificationHandle | null = null;
  private refreshing: Promise<void> = Promise.resolve();

  public constructor(context: INotificationContext, backup: IModuleDailyBackup, store: StoppedBackupStore, times: WrittenTimes) {
    this.context = context;
    this.backup = backup;
    this.store = store;
    this.times = times;
    this.release = backup.onChanged(() => void this.refreshAsync());
  }

  public refreshAsync(): Promise<void> {
    this.refreshing = this.refreshing.then(() => this.tellAsync());
    return this.refreshing;
  }

  public [Symbol.dispose](): void {
    this.release();
  }

  private async tellAsync(): Promise<void> {
    try {
      const status = await this.backup.readStatusAsync();
      if (Object.isNull(status.stoppedSince)) {
        this.posted?.dismiss();
        this.posted = null;
      }
      else if (status.stoppedSince !== await this.store.readAsync()) {
        this.posted = this.post(status, status.stoppedSince);
        await this.store.saveAsync(status.stoppedSince);
      }
    }
    catch (error) {
      this.context.log.write(Resources.formatNoticeNotPosted(this.nameOf(Resources.backupsStoppedNotice), CoreResources.formatFailureKind(error)));
    }
  }

  private post(status: DailyBackupStatus, stoppedSince: string): NotificationHandle {
    const canLetGo = status.held.some(t => !Object.isNull(t.id));
    const show = new CommandRun(QualifiedName.parse(this.nameOf(Resources.showKeptBackupCommand)), null);
    const letGo = new CommandRun(QualifiedName.parse(this.nameOf(Resources.letBackupsGoCommand)), null);
    return this.context.postNotification(new NotificationPost(QualifiedName.parse(this.nameOf(Resources.backupsStoppedNotice)), Resources.backupsStoppedNotice,
      Resources.backupsStoppedTitle, Resources.formatBackupsStopped(this.times.dateTimeOf(stoppedSince), status.held.length, canLetGo),
      NotificationSeverity.Warning, null, [
        ...canLetGo ? [new NotificationAction(Resources.letBackupsGoAction, letGo)] : [],
        new NotificationAction(Resources.showKeptBackupAction, show)
      ], null));
  }

  private nameOf(name: string): string {
    return Resources.formatQualifiedName(this.context.moduleId, name);
  }
}
