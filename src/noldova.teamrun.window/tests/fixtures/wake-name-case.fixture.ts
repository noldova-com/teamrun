/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WakeReply } from "../../src/app/models/wake-reply";

export class WakeNameCase {
  public readonly kind: string;
  public readonly replies: readonly WakeReply[];
  public readonly sender: string | null;
  public readonly name: string;

  public constructor(kind: string, replies: readonly WakeReply[], sender: string | null, name: string) {
    this.kind = kind;
    this.replies = replies;
    this.sender = sender;
    this.name = name;
  }
}
