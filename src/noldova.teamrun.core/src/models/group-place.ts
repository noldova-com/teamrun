/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReplyWork } from "./reply-work.js";

export class GroupPlace {
  public readonly work: ReplyWork[];
  public readonly before: ReplyWork | null;

  public constructor(work: ReplyWork[], before: ReplyWork | null) {
    this.work = work;
    this.before = before;
  }
}
