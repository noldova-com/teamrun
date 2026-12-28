/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { NotificationHandle } from "@noldova/desktop.runtime";
import "@noldova/context.core";

export class FullNotice {
  public readonly title: string;
  public readonly text: string | null;
  public readonly backAt: string | null;
  public readonly chatIds: Set<string>;
  public handle: NotificationHandle | null;

  public constructor(title: string, text: string | null, backAt: string | null, chatIds: readonly string[], handle: NotificationHandle | null = null) {
    this.title = title;
    this.text = text;
    this.backAt = backAt;
    this.chatIds = new Set(chatIds);
    this.handle = handle;
  }

  public isTold(at: string): boolean {
    return !Object.isNull(this.backAt) && Date.parse(at) < Date.parse(this.backAt);
  }
}
