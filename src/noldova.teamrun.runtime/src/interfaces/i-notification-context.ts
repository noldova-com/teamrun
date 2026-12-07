/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { NotificationPost } from "@noldova/desktop.protocol";
import type { IModuleLog, NotificationHandle } from "@noldova/desktop.runtime";

export interface INotificationContext {
  readonly moduleId: string;
  readonly log: IModuleLog;

  postNotification(post: NotificationPost): NotificationHandle;
}
