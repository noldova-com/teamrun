/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandRun, NotificationAction, NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { NotificationHandle } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { type IProviderUpdateNotices, Resources as CoreResources } from "@noldova/teamrun.core";

import type { INotificationContext } from "../interfaces/i-notification-context.js";
import { Resources } from "../resources.js";

export class ProviderUpdateNotices implements IProviderUpdateNotices {
  private readonly context: INotificationContext;
  private readonly offers: Map<string, NotificationHandle> = new Map();

  public constructor(context: INotificationContext) {
    this.context = context;
  }

  public offer(kind: string, name: string, version: string): void {
    const update = new CommandRun(this.nameOf(Resources.updateProviderCommand), { [Resources.providerKindArgument]: kind,
      [Resources.providerVersionArgument]: version });
    const posted = this.post(Resources.providerUpdateAvailableNotice, kind, Resources.formatProviderUpdateAvailable(name, version), null, NotificationSeverity.Info,
      [new NotificationAction(Resources.updateProviderAction, update)]);
    if (!Object.isNull(posted))
      this.offers.set(kind, posted);
  }

  public withdraw(kind: string): void {
    this.offers.get(kind)?.dismiss();
    this.offers.delete(kind);
  }

  public updated(kind: string, name: string, version: string): void {
    this.post(Resources.providerUpdatedNotice, kind, Resources.formatProviderUpdated(name, version), null, NotificationSeverity.Success, []);
  }

  public failed(kind: string, name: string, version: string, reason: string): void {
    this.post(Resources.providerUpdateFailedNotice, kind, Resources.formatProviderNotUpdated(name, version), Resources.formatProviderNotUpdatedReason(reason),
      NotificationSeverity.Error, []);
  }

  private post(notice: string, kind: string, title: string, text: string | null, severity: NotificationSeverity, actions: readonly NotificationAction[])
    : NotificationHandle | null {
    const name = this.nameOf(notice);
    try {
      return this.context.postNotification(new NotificationPost(name, kind, title, text, severity,
        new CommandRun(this.nameOf(Resources.showProvidersCommand), null), actions, null));
    }
    catch (error) {
      this.context.log.write(Resources.formatNoticeNotPosted(name.toString(), CoreResources.formatFailureKind(error)));
      return null;
    }
  }

  private nameOf(name: string): QualifiedName {
    return QualifiedName.parse(Resources.formatQualifiedName(this.context.moduleId, name));
  }
}
