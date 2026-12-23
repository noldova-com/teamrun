/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { NotificationHandle } from "@noldova/desktop.runtime";
import { Resources as CoreResources } from "@noldova/teamrun.core";

import type { IDiskWaitNotice } from "../interfaces/i-disk-wait-notice.js";
import type { INotificationContext } from "../interfaces/i-notification-context.js";
import { Resources } from "../resources.js";

export class DiskWaitNotice implements IDiskWaitNotice {
  private readonly context: INotificationContext;
  private posted: NotificationHandle | null = null;

  public constructor(context: INotificationContext) {
    this.context = context;
  }

  public show(mayStillSend: boolean): void {
    const kind = Resources.formatQualifiedName(this.context.moduleId, Resources.diskWaitNotice);
    try {
      this.posted = this.context.postNotification(new NotificationPost(QualifiedName.parse(kind), Resources.diskWaitNotice, Resources.diskWaitTitle,
        mayStillSend ? Resources.diskWaitReturnText : Resources.diskWaitText, NotificationSeverity.Warning, null, [], null));
    }
    catch (error) {
      this.context.log.write(Resources.formatNoticeNotPosted(kind, CoreResources.formatFailureKind(error)));
    }
  }

  public hide(): void {
    this.posted?.dismiss();
    this.posted = null;
  }
}
