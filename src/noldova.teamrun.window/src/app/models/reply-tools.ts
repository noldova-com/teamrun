/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";
import type { Message } from "@noldova/teamrun.protocol";

import type { ReplyStats } from "./reply-stats";

export class ReplyTools {
  public constructor(public readonly isCopyable: Signal<boolean>, public readonly copyText: Signal<string | null>,
    public readonly copySource: Signal<(() => Promise<string | null>) | null>, public readonly stats: Signal<ReplyStats | null>, public readonly label: Signal<string | null>,
    public readonly members: Signal<readonly Message[]>) {
  }
}
