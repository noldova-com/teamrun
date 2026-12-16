/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { WorkKind } from "@noldova/desktop.protocol";
import { Resources } from "@noldova/teamrun.runtime";

export class RecordedWork {
  public readonly description: string;
  public readonly kind: WorkKind | null;

  public constructor(description: string, kind: WorkKind | null) {
    this.description = description;
    this.kind = kind;
  }

  public get isReply(): boolean {
    return this.description === Resources.replyWork || this.description.endsWith(Resources.formatReplyWork(String.empty));
  }
}
